import { NextRequest, NextResponse } from "next/server";
import { getDb, logActivity, nextCode } from "@/db";
import { requireSession } from "@/lib/auth";
import { admissionSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = getDb();
    const status = req.nextUrl.searchParams.get("status") || "";
    const search = (req.nextUrl.searchParams.get("search") || "").trim();

    const conditions: string[] = [];
    const params: (string | number)[] = [];
    if (status && ["Admitted", "Discharged"].includes(status)) {
      conditions.push("adm.status = ?");
      params.push(status);
    }
    if (search) {
      const like = `%${search}%`;
      conditions.push(
        "(p.full_name LIKE ? OR p.patient_code LIKE ? OR adm.admission_code LIKE ? OR b.bed_number LIKE ? OR adm.diagnosis LIKE ?)"
      );
      params.push(like, like, like, like, like);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const admissions = db
      .prepare(
        `SELECT adm.*,
          p.full_name as patient_name, p.patient_code, p.phone as patient_phone,
          p.gender as patient_gender, p.blood_group as patient_blood_group,
          d.name as doctor_name, dep.name as department_name,
          w.name as ward_name, r.room_number, b.bed_number, b.daily_rate as bed_daily_rate
         FROM admissions adm
         JOIN patients p ON p.id = adm.patient_id
         JOIN doctors d ON d.id = adm.doctor_id
         JOIN departments dep ON dep.id = adm.department_id
         JOIN wards w ON w.id = adm.ward_id
         JOIN rooms r ON r.id = adm.room_id
         JOIN beds b ON b.id = adm.bed_id
         ${where}
         ORDER BY CASE WHEN adm.status = 'Admitted' THEN 0 ELSE 1 END, adm.admission_date DESC, adm.id DESC`
      )
      .all(...params);

    return NextResponse.json({ admissions });
  } catch (err) {
    console.error("Admissions GET error:", err);
    return NextResponse.json({ error: "Failed to load admissions" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireSession(["admin", "doctor", "receptionist"]);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = await req.json();
    const parsed = admissionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid admission payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const db = getDb();

    db.exec("BEGIN TRANSACTION");
    try {
      const patient = db
        .prepare("SELECT id, full_name FROM patients WHERE id = ?")
        .get(data.patient_id) as { id: number; full_name: string } | undefined;
      if (!patient) {
        db.exec("ROLLBACK");
        return NextResponse.json({ error: "Patient not found" }, { status: 404 });
      }

      const activeAdm = db
        .prepare("SELECT admission_code FROM admissions WHERE patient_id = ? AND status = 'Admitted'")
        .get(data.patient_id) as { admission_code: string } | undefined;
      if (activeAdm) {
        db.exec("ROLLBACK");
        return NextResponse.json(
          { error: `${patient.full_name} is already admitted (${activeAdm.admission_code}). Transfer bed or discharge first.` },
          { status: 409 }
        );
      }

      const bed = db
        .prepare("SELECT id, room_id, ward_id, bed_number, status FROM beds WHERE id = ?")
        .get(data.bed_id) as
        | { id: number; room_id: number; ward_id: number; bed_number: string; status: string }
        | undefined;
      if (!bed) {
        db.exec("ROLLBACK");
        return NextResponse.json({ error: "Selected bed not found" }, { status: 404 });
      }
      if (bed.status !== "Available") {
        db.exec("ROLLBACK");
        return NextResponse.json(
          { error: `Bed ${bed.bed_number} is currently ${bed.status}. Select an available bed.` },
          { status: 409 }
        );
      }

      const code = nextCode("admissions", "admission_code", "ADM", 2001);
      const res = db
        .prepare(
          `INSERT INTO admissions (
            admission_code, patient_id, doctor_id, department_id, ward_id, room_id, bed_id,
            admission_date, expected_discharge_date, admission_type, diagnosis, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Admitted')`
        )
        .run(
          code,
          data.patient_id,
          data.doctor_id,
          data.department_id,
          bed.ward_id,
          bed.room_id,
          bed.id,
          data.admission_date,
          data.expected_discharge_date || null,
          data.admission_type,
          data.diagnosis
        );

      const admId = Number(res.lastInsertRowid);
      db.prepare(
        "UPDATE beds SET status = 'Occupied', current_admission_id = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(admId, bed.id);

      db.exec("COMMIT");

      const created = db
        .prepare(
          `SELECT adm.*, p.full_name as patient_name, p.patient_code, d.name as doctor_name,
                  dep.name as department_name, w.name as ward_name, r.room_number, b.bed_number
           FROM admissions adm
           JOIN patients p ON p.id = adm.patient_id
           JOIN doctors d ON d.id = adm.doctor_id
           JOIN departments dep ON dep.id = adm.department_id
           JOIN wards w ON w.id = adm.ward_id
           JOIN rooms r ON r.id = adm.room_id
           JOIN beds b ON b.id = adm.bed_id
           WHERE adm.id = ?`
        )
        .get(admId);

      logActivity(
        "admission",
        code,
        "ADMIT",
        `Admitted ${patient.full_name} to bed ${bed.bed_number}`,
        auth.user.name
      );

      return NextResponse.json({ admission: created }, { status: 201 });
    } catch (inner) {
      db.exec("ROLLBACK");
      throw inner;
    }
  } catch (err) {
    console.error("Admission POST error:", err);
    return NextResponse.json({ error: "Failed to admit patient" }, { status: 500 });
  }
}
