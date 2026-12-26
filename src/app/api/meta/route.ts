import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { requireSession } from "@/lib/auth";

export async function GET() {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = await getDb();
    const departments = await db.all(
      `SELECT dep.*, COUNT(d.id) as doctor_count
       FROM departments dep
       LEFT JOIN doctors d ON d.department_id = dep.id
       WHERE dep.active = 1
       GROUP BY dep.id
       ORDER BY dep.name ASC`
    );

    const doctors = await db.all(
      `SELECT d.*, dep.name as department_name
       FROM doctors d
       JOIN departments dep ON dep.id = d.department_id
       ORDER BY d.name ASC`
    );

    const wards = await db.all(
      `SELECT w.*,
        COUNT(b.id) as total_beds,
        SUM(CASE WHEN b.status = 'Occupied' THEN 1 ELSE 0 END) as occupied_beds,
        SUM(CASE WHEN b.status = 'Available' THEN 1 ELSE 0 END) as available_beds,
        SUM(CASE WHEN b.status = 'Maintenance' THEN 1 ELSE 0 END) as maintenance_beds
       FROM wards w
       LEFT JOIN beds b ON b.ward_id = w.id
       GROUP BY w.id
       ORDER BY w.id ASC`
    );

    const settingsRows = await db.all<{ key: string; value: string }>(
      "SELECT key, value FROM hospital_settings"
    );
    const settings: Record<string, string> = {};
    for (const r of settingsRows) settings[r.key] = r.value;

    return NextResponse.json({ departments, doctors, wards, settings });
  } catch (err) {
    console.error("Meta GET error:", err);
    return NextResponse.json({ error: "Failed to load metadata" }, { status: 500 });
  }
}
