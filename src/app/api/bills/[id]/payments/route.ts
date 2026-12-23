import { NextRequest, NextResponse } from "next/server";
import { getDb, logActivity, nextCode } from "@/db";
import { requireSession } from "@/lib/auth";
import { formatINR, todayISO } from "@/lib/utils";
import { paymentSchema } from "@/lib/validation";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(["admin", "billing", "receptionist"]);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await context.params;
  const billId = Number(id);
  if (!Number.isInteger(billId) || billId <= 0) {
    return NextResponse.json({ error: "Invalid invoice ID" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = paymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payment details" },
        { status: 400 }
      );
    }

    const db = getDb();
    db.exec("BEGIN TRANSACTION");
    try {
      const bill = db
        .prepare("SELECT id, invoice_number, total_amount, amount_paid, balance_amount, status FROM bills WHERE id = ?")
        .get(billId) as
        | {
            id: number;
            invoice_number: string;
            total_amount: number;
            amount_paid: number;
            balance_amount: number;
            status: string;
          }
        | undefined;

      if (!bill) {
        db.exec("ROLLBACK");
        return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
      }
      if (bill.balance_amount <= 0) {
        db.exec("ROLLBACK");
        return NextResponse.json({ error: "This invoice is already fully paid" }, { status: 409 });
      }
      if (parsed.data.amount > bill.balance_amount + 0.01) {
        db.exec("ROLLBACK");
        return NextResponse.json(
          { error: `Payment exceeds remaining balance (${formatINR(bill.balance_amount)})` },
          { status: 400 }
        );
      }

      const payCode = nextCode("payments", "payment_code", "PAY", 1001);
      const payDate = parsed.data.payment_date || todayISO();

      db.prepare(
        `INSERT INTO payments (
          payment_code, bill_id, amount, payment_method, payment_date, reference_number, notes, recorded_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        payCode,
        billId,
        parsed.data.amount,
        parsed.data.payment_method,
        payDate,
        parsed.data.reference_number || null,
        parsed.data.notes || null,
        auth.user.name
      );

      const newPaid = Math.round((bill.amount_paid + parsed.data.amount) * 100) / 100;
      const newBalance = Math.max(0, Math.round((bill.total_amount - newPaid) * 100) / 100);
      const newStatus = newBalance <= 0.01 ? "Paid" : "Partially Paid";

      db.prepare(
        `UPDATE bills SET amount_paid = ?, balance_amount = ?, status = ?, updated_at = datetime('now') WHERE id = ?`
      ).run(newPaid, newBalance, newStatus, billId);

      db.exec("COMMIT");

      logActivity(
        "payment",
        bill.invoice_number,
        "PAYMENT",
        `Recorded ${formatINR(parsed.data.amount)} (${parsed.data.payment_method}) for ${bill.invoice_number}`,
        auth.user.name
      );

      return NextResponse.json({ ok: true, paymentCode: payCode, status: newStatus, balance: newBalance });
    } catch (inner) {
      db.exec("ROLLBACK");
      throw inner;
    }
  } catch (err) {
    console.error("Payment POST error:", err);
    return NextResponse.json({ error: "Failed to record payment" }, { status: 500 });
  }
}
