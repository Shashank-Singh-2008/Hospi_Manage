import { NextRequest, NextResponse } from "next/server";
import { getDb, logActivity, withTransaction } from "@/db";
import { requireSession } from "@/lib/auth";
import { todayISO } from "@/lib/utils";
import { dischargeSchema, transferBedSchema } from "@/lib/validation";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["admin", "doctor", "receptionist"]);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  const admId = Number(id);
  if (!Number.isInteger(admId) || admId <= 0) {
    return NextResponse.json({ error: "Invalid admission ID" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const action = body?.action;
    const db = await getDb();

    const adm = await db.get<{
      id: number;
      admission_code: string;
      bed_id: number;
      status: string;
      patient_name: string;
      current_bed_number: string;
    }>(
      `SELECT a.*, p.full_name as patient_name, b.bed_number as current_bed_number
       FROM admissions a
       JOIN patients p ON p.id = a.patient_id
       JOIN beds b ON b.id = a.bed_id
       WHERE a.id = ?`,
      [admId]
    );

    if (!adm) {
      return NextResponse.json({ error: "Admission not found" }, { status: 404 });
    }
    if (adm.status !== "Admitted") {
      return NextResponse.json({ error: "Patient is already discharged" }, { status: 409 });
    }

    if (action === "transfer") {
      const parsed = transferBedSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid transfer" }, { status: 400 });
      }

      const outcome = await withTransaction(async (tx) => {
        const newBed = await tx.get<{ id: number; room_id: number; ward_id: number; bed_number: string; status: string }>(
          "SELECT id, room_id, ward_id, bed_number, status FROM beds WHERE id = ?",
          [parsed.data.new_bed_id]
        );
        if (!newBed) return { error: "Destination bed not found", status: 404 as const };
        if (newBed.status !== "Available") {
          return { error: `Bed ${newBed.bed_number} is currently ${newBed.status}`, status: 409 as const };
        }

        await tx.run(
          "UPDATE beds SET status = 'Available', current_admission_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          [adm.bed_id]
        );
        await tx.run(
          "UPDATE beds SET status = 'Occupied', current_admission_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          [admId, newBed.id]
        );
        await tx.run(
          "UPDATE admissions SET ward_id = ?, room_id = ?, bed_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          [newBed.ward_id, newBed.room_id, newBed.id, admId]
        );
        return { ok: true as const, newBedNumber: newBed.bed_number };
      });

      if ("error" in outcome) {
        return NextResponse.json({ error: outcome.error }, { status: outcome.status });
      }

      await logActivity(
        "admission",
        adm.admission_code,
        "TRANSFER",
        `Transferred ${adm.patient_name} from ${adm.current_bed_number} to ${outcome.newBedNumber}`,
        auth.user.name
      );
      return NextResponse.json(outcome);
    }

    if (action === "discharge") {
      const parsed = dischargeSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid discharge data" }, { status: 400 });
      }
      const dischargeDate = parsed.data.actual_discharge_date || todayISO();

      await withTransaction(async (tx) => {
        await tx.run(
          `UPDATE admissions SET
            status = 'Discharged', actual_discharge_date = ?, discharge_notes = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [dischargeDate, parsed.data.discharge_notes || null, admId]
        );
        await tx.run(
          "UPDATE beds SET status = 'Available', current_admission_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
          [adm.bed_id]
        );
      });

      await logActivity(
        "admission",
        adm.admission_code,
        "DISCHARGE",
        `Discharged ${adm.patient_name}; freed bed ${adm.current_bed_number}`,
        auth.user.name
      );
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported admission action" }, { status: 400 });
  } catch (err) {
    console.error("Admission PATCH error:", err);
    return NextResponse.json({ error: "Failed to update admission" }, { status: 500 });
  }
}
