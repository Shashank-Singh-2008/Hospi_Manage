import { NextRequest, NextResponse } from "next/server";
import { getDb, logActivity, nextCode } from "@/db";
import { requireSession } from "@/lib/auth";
import { appointmentSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = getDb();
    const sp = req.nextUrl.searchParams;

    // Special mode: check occupied slots for a doctor & date
    if (sp.get("checkSlots") === "1") {
      const doctorId = Number(sp.get("doctor_id"));
      const date = sp.get("date") || "";
      if (!doctorId || !date) {
        return NextResponse.json({ bookedSlots: [] });
      }
      const rows = db
        .prepare(
          `SELECT slot_time FROM appointments
           WHERE doctor_id = ? AND appointment_date = ? AND status NOT IN ('Cancelled', 'No-show')`
        )
        .all(doctorId, date) as { slot_time: string }[];
      return NextResponse.json({ bookedSlots: rows.map((r) => r.slot_time) });
    }

    const search = (sp.get("search") || "").trim();
    const status = (sp.get("status") || "").trim();
    const deptId = Number(sp.get("department_id") || 0);
    const doctorId = Number(sp.get("doctor_id") || 0);
    const date = (sp.get("date") || "").trim();
    const month = (sp.get("month") || "").trim(); // YYYY-MM

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (search) {
      const like = `%${search}%`;
      conditions.push(
        "(p.full_name LIKE ? OR p.patient_code LIKE ? OR a.appointment_code LIKE ? OR d.name LIKE ? OR a.reason LIKE ?)"
      );
      params.push(like, like, like, like, like);
    }
    if (status) {
      conditions.push("a.status = ?");
      params.push(status);
    }
    if (deptId > 0) {
      conditions.push("a.department_id = ?");
      params.push(deptId);
    }
    if (doctorId > 0) {
      conditions.push("a.doctor_id = ?");
      params.push(doctorId);
    }
    if (date) {
      conditions.push("a.appointment_date = ?");
      params.push(date);
    } else if (month && /^\d{4}-\d{2}$/.test(month)) {
      conditions.push("a.appointment_date LIKE ?");
      params.push(`${month}%`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const appointments = db
      .prepare(
        `SELECT a.*,
          p.full_name as patient_name, p.patient_code, p.phone as patient_phone,
          d.name as doctor_name, d.specialization as doctor_specialization,
          dep.name as department_name
         FROM appointments a
         JOIN patients p ON p.id = a.patient_id
         JOIN doctors d ON d.id = a.doctor_id
         JOIN departments dep ON dep.id = a.department_id
         ${where}
         ORDER BY a.appointment_date DESC, a.slot_time ASC`
      )
      .all(...params);

    return NextResponse.json({ appointments });
  } catch (err) {
    console.error("Appointments GET error:", err);
    return NextResponse.json({ error: "Failed to load appointments" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireSession(["admin", "doctor", "receptionist"]);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = await req.json();
    const parsed = appointmentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid appointment details" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const db = getDb();

    // Validate patient & doctor exist and belong to department
    const patient = db
      .prepare("SELECT id, full_name FROM patients WHERE id = ?")
      .get(data.patient_id) as { id: number; full_name: string } | undefined;
    if (!patient) {
      return NextResponse.json({ error: "Selected patient not found" }, { status: 404 });
    }
    const doctor = db
      .prepare("SELECT id, name, department_id, status FROM doctors WHERE id = ?")
      .get(data.doctor_id) as
      | { id: number; name: string; department_id: number; status: string }
      | undefined;
    if (!doctor) {
      return NextResponse.json({ error: "Selected doctor not found" }, { status: 404 });
    }
    if (doctor.status === "On Leave") {
      return NextResponse.json(
        { error: `${doctor.name} is currently on leave. Please select another doctor.` },
        { status: 409 }
      );
    }

    // Prevent double-booking on doctor + date + slot
    const conflict = db
      .prepare(
        `SELECT appointment_code FROM appointments
         WHERE doctor_id = ? AND appointment_date = ? AND slot_time = ?
           AND status NOT IN ('Cancelled', 'No-show')`
      )
      .get(data.doctor_id, data.appointment_date, data.slot_time) as
      | { appointment_code: string }
      | undefined;
    if (conflict) {
      return NextResponse.json(
        {
          error: `Slot ${data.slot_time} on ${data.appointment_date} is already booked for ${doctor.name} (${conflict.appointment_code}).`,
        },
        { status: 409 }
      );
    }

    // Prevent same patient having conflicting appointment at exact same date + slot
    const patConflict = db
      .prepare(
        `SELECT appointment_code FROM appointments
         WHERE patient_id = ? AND appointment_date = ? AND slot_time = ?
           AND status NOT IN ('Cancelled', 'No-show')`
      )
      .get(data.patient_id, data.appointment_date, data.slot_time) as
      | { appointment_code: string }
      | undefined;
    if (patConflict) {
      return NextResponse.json(
        {
          error: `${patient.full_name} already has an appointment at ${data.slot_time} on ${data.appointment_date} (${patConflict.appointment_code}).`,
        },
        { status: 409 }
      );
    }

    const code = nextCode("appointments", "appointment_code", "APT", 1001);
    const res = db
      .prepare(
        `INSERT INTO appointments (
          appointment_code, patient_id, doctor_id, department_id, appointment_date, slot_time,
          appointment_type, reason, status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        data.patient_id,
        data.doctor_id,
        doctor.department_id,
        data.appointment_date,
        data.slot_time,
        data.appointment_type,
        data.reason,
        data.status || "Scheduled",
        data.notes || null
      );

    const created = db
      .prepare(
        `SELECT a.*, p.full_name as patient_name, p.patient_code, d.name as doctor_name, dep.name as department_name
         FROM appointments a
         JOIN patients p ON p.id = a.patient_id
         JOIN doctors d ON d.id = a.doctor_id
         JOIN departments dep ON dep.id = a.department_id
         WHERE a.id = ?`
      )
      .get(res.lastInsertRowid);

    logActivity(
      "appointment",
      code,
      "CREATE",
      `Booked ${code} for ${patient.full_name} with ${doctor.name} (${data.appointment_date} ${data.slot_time})`,
      auth.user.name
    );

    return NextResponse.json({ appointment: created }, { status: 201 });
  } catch (err) {
    console.error("Appointments POST error:", err);
    return NextResponse.json({ error: "Failed to book appointment" }, { status: 500 });
  }
}
