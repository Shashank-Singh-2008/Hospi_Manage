import { NextRequest, NextResponse } from "next/server";
import { getDb, logActivity } from "@/db";
import { requireSession } from "@/lib/auth";
import { appointmentUpdateSchema } from "@/lib/validation";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["admin", "doctor", "receptionist"]);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  const apptId = Number(id);
  if (!Number.isInteger(apptId) || apptId <= 0) {
    return NextResponse.json({ error: "Invalid appointment ID" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = appointmentUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update payload" },
        { status: 400 }
      );
    }

    const db = getDb();
    const current = db.prepare("SELECT * FROM appointments WHERE id = ?").get(apptId) as
      | {
          id: number;
          appointment_code: string;
          patient_id: number;
          doctor_id: number;
          department_id: number;
          appointment_date: string;
          slot_time: string;
          appointment_type: string;
          reason: string;
          status: string;
          notes: string | null;
        }
      | undefined;

    if (!current) {
      return NextResponse.json({ error: "Appointment not found" }, { status: 404 });
    }

    const nextDate = parsed.data.appointment_date ?? current.appointment_date;
    const nextSlot = parsed.data.slot_time ?? current.slot_time;
    const nextDoctor = parsed.data.doctor_id ?? current.doctor_id;
    const nextDept = parsed.data.department_id ?? current.department_id;
    const nextType = parsed.data.appointment_type ?? current.appointment_type;
    const nextReason = parsed.data.reason ?? current.reason;
    const nextStatus = parsed.data.status ?? current.status;
    const nextNotes = parsed.data.notes !== undefined ? parsed.data.notes : current.notes;

    // Check double-booking if active status
    if (!["Cancelled", "No-show"].includes(nextStatus)) {
      const conflict = db
        .prepare(
          `SELECT appointment_code FROM appointments
           WHERE id != ? AND doctor_id = ? AND appointment_date = ? AND slot_time = ?
             AND status NOT IN ('Cancelled', 'No-show')`
        )
        .get(apptId, nextDoctor, nextDate, nextSlot) as { appointment_code: string } | undefined;
      if (conflict) {
        return NextResponse.json(
          { error: `Time slot ${nextSlot} on ${nextDate} is already reserved (${conflict.appointment_code}).` },
          { status: 409 }
        );
      }
    }

    db.prepare(
      `UPDATE appointments SET
        doctor_id = ?, department_id = ?, appointment_date = ?, slot_time = ?,
        appointment_type = ?, reason = ?, status = ?, notes = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(nextDoctor, nextDept, nextDate, nextSlot, nextType, nextReason, nextStatus, nextNotes, apptId);

    const updated = db
      .prepare(
        `SELECT a.*, p.full_name as patient_name, p.patient_code, d.name as doctor_name, dep.name as department_name
         FROM appointments a
         JOIN patients p ON p.id = a.patient_id
         JOIN doctors d ON d.id = a.doctor_id
         JOIN departments dep ON dep.id = a.department_id
         WHERE a.id = ?`
      )
      .get(apptId);

    logActivity(
      "appointment",
      current.appointment_code,
      "UPDATE",
      `Updated ${current.appointment_code} → ${nextStatus} (${nextDate} ${nextSlot})`,
      auth.user.name
    );

    return NextResponse.json({ appointment: updated });
  } catch (err) {
    console.error("Appointment PATCH error:", err);
    return NextResponse.json({ error: "Failed to update appointment" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["admin", "receptionist"]);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  const apptId = Number(id);
  const db = getDb();
  const existing = db
    .prepare("SELECT appointment_code FROM appointments WHERE id = ?")
    .get(apptId) as { appointment_code: string } | undefined;
  if (!existing) {
    return NextResponse.json({ error: "Appointment not found" }, { status: 404 });
  }
  db.prepare("DELETE FROM appointments WHERE id = ?").run(apptId);
  logActivity("appointment", existing.appointment_code, "DELETE", `Deleted appointment ${existing.appointment_code}`, auth.user.name);
  return NextResponse.json({ ok: true });
}
