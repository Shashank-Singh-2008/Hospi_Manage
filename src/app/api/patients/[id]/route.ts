import { NextRequest, NextResponse } from "next/server";
import { getDb, logActivity } from "@/db";
import { requireSession } from "@/lib/auth";
import { patientSchema } from "@/lib/validation";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  const patientId = Number(id);
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ error: "Invalid patient ID" }, { status: 400 });
  }

  try {
    const db = await getDb();
    const patient = await db.get("SELECT * FROM patients WHERE id = ?", [patientId]);
    if (!patient) {
      return NextResponse.json({ error: "Patient not found" }, { status: 404 });
    }

    const appointments = await db.all(
      `SELECT a.*, d.name as doctor_name, dep.name as department_name
       FROM appointments a
       JOIN doctors d ON d.id = a.doctor_id
       JOIN departments dep ON dep.id = a.department_id
       WHERE a.patient_id = ?
       ORDER BY a.appointment_date DESC, a.slot_time DESC`,
      [patientId]
    );

    const admissions = await db.all(
      `SELECT adm.*, d.name as doctor_name, w.name as ward_name, b.bed_number
       FROM admissions adm
       JOIN doctors d ON d.id = adm.doctor_id
       JOIN wards w ON w.id = adm.ward_id
       JOIN beds b ON b.id = adm.bed_id
       WHERE adm.patient_id = ?
       ORDER BY adm.admission_date DESC, adm.id DESC`,
      [patientId]
    );

    const bills = await db.all(
      "SELECT * FROM bills WHERE patient_id = ? ORDER BY bill_date DESC, id DESC",
      [patientId]
    );

    return NextResponse.json({ patient, appointments, admissions, bills });
  } catch (err) {
    console.error("Patient detail GET error:", err);
    return NextResponse.json({ error: "Failed to load patient details" }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["admin", "doctor", "receptionist"]);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  const patientId = Number(id);
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ error: "Invalid patient ID" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = patientSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid patient details" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const existing = await db.get<{ id: number; patient_code: string }>(
      "SELECT id, patient_code FROM patients WHERE id = ?",
      [patientId]
    );
    if (!existing) {
      return NextResponse.json({ error: "Patient not found" }, { status: 404 });
    }

    const data = parsed.data;
    const normalizedPhone = data.phone.replace(/\s|-/g, "");
    const dup = await db.get<{ patient_code: string; full_name: string }>(
      "SELECT patient_code, full_name FROM patients WHERE id != ? AND lower(full_name) = lower(?) AND replace(replace(phone,' ',''),'-','') = ?",
      [patientId, data.full_name, normalizedPhone]
    );

    if (dup) {
      return NextResponse.json(
        {
          error: `Another patient record already exists for ${dup.full_name} with this phone number (${dup.patient_code}).`,
        },
        { status: 409 }
      );
    }

    await db.run(
      `UPDATE patients SET
        full_name = ?, dob = ?, gender = ?, blood_group = ?, phone = ?, email = ?,
        address = ?, emergency_contact_name = ?, emergency_contact_phone = ?,
        notes = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        data.full_name,
        data.dob,
        data.gender,
        data.blood_group,
        data.phone,
        data.email || null,
        data.address,
        data.emergency_contact_name,
        data.emergency_contact_phone,
        data.notes || null,
        patientId,
      ]
    );

    const updated = await db.get("SELECT * FROM patients WHERE id = ?", [patientId]);
    await logActivity(
      "patient",
      existing.patient_code,
      "UPDATE",
      `Updated patient profile for ${data.full_name}`,
      auth.user.name
    );

    return NextResponse.json({ patient: updated });
  } catch (err) {
    console.error("Patient PUT error:", err);
    return NextResponse.json({ error: "Failed to update patient" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["admin"]);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  const patientId = Number(id);
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return NextResponse.json({ error: "Invalid patient ID" }, { status: 400 });
  }

  try {
    const db = await getDb();
    const existing = await db.get<{ id: number; patient_code: string; full_name: string }>(
      "SELECT id, patient_code, full_name FROM patients WHERE id = ?",
      [patientId]
    );
    if (!existing) {
      return NextResponse.json({ error: "Patient not found" }, { status: 404 });
    }

    const activeAdm = await db.get(
      "SELECT id FROM admissions WHERE patient_id = ? AND status = 'Admitted'",
      [patientId]
    );
    if (activeAdm) {
      return NextResponse.json(
        { error: "Cannot delete a currently admitted patient. Discharge the patient first." },
        { status: 409 }
      );
    }

    await db.run("DELETE FROM patients WHERE id = ?", [patientId]);
    await logActivity(
      "patient",
      existing.patient_code,
      "DELETE",
      `Deleted patient record ${existing.full_name} (${existing.patient_code})`,
      auth.user.name
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Patient DELETE error:", err);
    return NextResponse.json({ error: "Failed to delete patient" }, { status: 500 });
  }
}
