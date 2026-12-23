import { NextRequest, NextResponse } from "next/server";
import { getDb, logActivity } from "@/db";
import { requireSession } from "@/lib/auth";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  const billId = Number(id);
  if (!Number.isInteger(billId) || billId <= 0) {
    return NextResponse.json({ error: "Invalid invoice ID" }, { status: 400 });
  }

  try {
    const db = getDb();
    const bill = db
      .prepare(
        `SELECT b.*,
          p.full_name as patient_name, p.patient_code, p.phone as patient_phone,
          p.address as patient_address, p.email as patient_email,
          adm.admission_code
         FROM bills b
         JOIN patients p ON p.id = b.patient_id
         LEFT JOIN admissions adm ON adm.id = b.admission_id
         WHERE b.id = ?`
      )
      .get(billId);

    if (!bill) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    const items = db.prepare("SELECT * FROM bill_items WHERE bill_id = ? ORDER BY id ASC").all(billId);
    const payments = db
      .prepare("SELECT * FROM payments WHERE bill_id = ? ORDER BY payment_date DESC, id DESC")
      .all(billId);

    return NextResponse.json({ bill: { ...(bill as object), items, payments } });
  } catch (err) {
    console.error("Bill detail GET error:", err);
    return NextResponse.json({ error: "Failed to load invoice" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["admin"]);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  const billId = Number(id);
  const db = getDb();
  const bill = db
    .prepare("SELECT id, invoice_number, amount_paid FROM bills WHERE id = ?")
    .get(billId) as { id: number; invoice_number: string; amount_paid: number } | undefined;

  if (!bill) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  if (bill.amount_paid > 0) {
    return NextResponse.json(
      { error: "Cannot delete an invoice that has recorded payments." },
      { status: 409 }
    );
  }
  db.prepare("DELETE FROM bills WHERE id = ?").run(billId);
  logActivity("bill", bill.invoice_number, "DELETE", `Deleted unpaid invoice ${bill.invoice_number}`, auth.user.name);
  return NextResponse.json({ ok: true });
}
