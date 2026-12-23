import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, logActivity } from "@/db";
import { requireSession } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = getDb();
    const wardId = Number(req.nextUrl.searchParams.get("ward_id") || 0);
    const status = req.nextUrl.searchParams.get("status") || "";

    const conditions: string[] = [];
    const params: (string | number)[] = [];
    if (wardId > 0) {
      conditions.push("b.ward_id = ?");
      params.push(wardId);
    }
    if (status && ["Available", "Occupied", "Maintenance"].includes(status)) {
      conditions.push("b.status = ?");
      params.push(status);
    }
    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const beds = db
      .prepare(
        `SELECT b.*,
          w.name as ward_name, w.code as ward_code,
          r.room_number, r.room_type,
          adm.patient_id, adm.admission_code, adm.admission_date, adm.diagnosis,
          p.full_name as patient_name, p.patient_code,
          d.name as doctor_name
         FROM beds b
         JOIN wards w ON w.id = b.ward_id
         JOIN rooms r ON r.id = b.room_id
         LEFT JOIN admissions adm ON adm.id = b.current_admission_id AND adm.status = 'Admitted'
         LEFT JOIN patients p ON p.id = adm.patient_id
         LEFT JOIN doctors d ON d.id = adm.doctor_id
         ${where}
         ORDER BY b.ward_id ASC, r.room_number ASC, b.bed_number ASC`
      )
      .all(...params);

    return NextResponse.json({ beds });
  } catch (err) {
    console.error("Beds GET error:", err);
    return NextResponse.json({ error: "Failed to load beds" }, { status: 500 });
  }
}

const patchSchema = z.object({
  bed_id: z.coerce.number().int().positive(),
  status: z.enum(["Available", "Maintenance"]),
});

export async function PATCH(req: NextRequest) {
  const auth = await requireSession(["admin", "receptionist", "doctor"]);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid bed update request" }, { status: 400 });
    }

    const db = getDb();
    const bed = db
      .prepare("SELECT id, bed_number, status FROM beds WHERE id = ?")
      .get(parsed.data.bed_id) as { id: number; bed_number: string; status: string } | undefined;

    if (!bed) {
      return NextResponse.json({ error: "Bed not found" }, { status: 404 });
    }
    if (bed.status === "Occupied") {
      return NextResponse.json(
        { error: "Cannot change status of an occupied bed. Discharge or transfer the patient first." },
        { status: 409 }
      );
    }

    db.prepare("UPDATE beds SET status = ?, updated_at = datetime('now') WHERE id = ?").run(
      parsed.data.status,
      bed.id
    );
    logActivity(
      "bed",
      bed.bed_number,
      "STATUS",
      `Set bed ${bed.bed_number} status to ${parsed.data.status}`,
      auth.user.name
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Bed PATCH error:", err);
    return NextResponse.json({ error: "Failed to update bed status" }, { status: 500 });
  }
}
