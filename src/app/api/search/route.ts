import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { requireSession } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ patients: [], appointments: [], bills: [], admissions: [] });
  }

  try {
    const db = getDb();
    const like = `%${q}%`;

    const patients = db
      .prepare(
        `SELECT id, patient_code, full_name, phone, gender, blood_group
         FROM patients
         WHERE full_name LIKE ? OR patient_code LIKE ? OR phone LIKE ? OR COALESCE(email, '') LIKE ?
         ORDER BY id DESC LIMIT 5`
      )
      .all(like, like, like, like);

    const appointments = db
      .prepare(
        `SELECT a.id, a.appointment_code, a.appointment_date, a.slot_time, a.status,
                p.full_name as patient_name, d.name as doctor_name
         FROM appointments a
         JOIN patients p ON p.id = a.patient_id
         JOIN doctors d ON d.id = a.doctor_id
         WHERE a.appointment_code LIKE ? OR p.full_name LIKE ? OR d.name LIKE ? OR a.reason LIKE ?
         ORDER BY a.appointment_date DESC LIMIT 4`
      )
      .all(like, like, like, like);

    const bills = db
      .prepare(
        `SELECT b.id, b.invoice_number, b.total_amount, b.balance_amount, b.status, p.full_name as patient_name
         FROM bills b
         JOIN patients p ON p.id = b.patient_id
         WHERE b.invoice_number LIKE ? OR p.full_name LIKE ?
         ORDER BY b.id DESC LIMIT 4`
      )
      .all(like, like);

    const admissions = db
      .prepare(
        `SELECT adm.id, adm.admission_code, adm.status, p.full_name as patient_name, b.bed_number
         FROM admissions adm
         JOIN patients p ON p.id = adm.patient_id
         JOIN beds b ON b.id = adm.bed_id
         WHERE adm.admission_code LIKE ? OR p.full_name LIKE ? OR b.bed_number LIKE ?
         ORDER BY adm.id DESC LIMIT 4`
      )
      .all(like, like, like);

    return NextResponse.json({ patients, appointments, bills, admissions });
  } catch (err) {
    console.error("Global search error:", err);
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
}
