import { NextRequest, NextResponse } from "next/server";
import { logActivity, nextCode, withTransaction } from "@/db";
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

    const outcome = await withTransaction(async (tx) => {
      const bill = await tx.get<{
        id: number;
        invoice_number: string;
        total_amount: number;
        amount_paid: number;
        balance_amount: number;
        status: string;
      }>(
        "SELECT id, invoice_number, total_amount, amount_paid, balance_amount, status FROM bills WHERE id = ?",
        [billId]
      );

      if (!bill) return { ok: false as const, error: "Invoice not found", httpStatus: 404 as const };
      if (Number(bill.balance_amount) <= 0) {
        return { ok: false as const, error: "This invoice is already fully paid", httpStatus: 409 as const };
      }
      if (parsed.data.amount > Number(bill.balance_amount) + 0.01) {
        return {
          ok: false as const,
          error: `Payment exceeds remaining balance (${formatINR(bill.balance_amount)})`,
          httpStatus: 400 as const,
        };
      }

      const payCode = await nextCode("payments", "payment_code", "PAY", 1001, tx);
      const payDate = parsed.data.payment_date || todayISO();

      await tx.insert(
        `INSERT INTO payments (
          payment_code, bill_id, amount, payment_method, payment_date, reference_number, notes, recorded_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          payCode,
          billId,
          parsed.data.amount,
          parsed.data.payment_method,
          payDate,
          parsed.data.reference_number || null,
          parsed.data.notes || null,
          auth.user.name,
        ]
      );

      const newPaid = Math.round((Number(bill.amount_paid) + parsed.data.amount) * 100) / 100;
      const newBalance = Math.max(0, Math.round((Number(bill.total_amount) - newPaid) * 100) / 100);
      const newStatus = newBalance <= 0.01 ? "Paid" : "Partially Paid";

      await tx.run(
        "UPDATE bills SET amount_paid = ?, balance_amount = ?, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [newPaid, newBalance, newStatus, billId]
      );

      return {
        ok: true as const,
        invoiceNumber: bill.invoice_number,
        paymentCode: payCode,
        status: newStatus,
        balance: newBalance,
      };
    });

    if (!outcome.ok) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.httpStatus });
    }

    await logActivity(
      "payment",
      outcome.invoiceNumber,
      "PAYMENT",
      `Recorded ${formatINR(parsed.data.amount)} (${parsed.data.payment_method}) for ${outcome.invoiceNumber}`,
      auth.user.name
    );

    return NextResponse.json({
      ok: true,
      paymentCode: outcome.paymentCode,
      status: outcome.status,
      balance: outcome.balance,
    });
  } catch (err) {
    console.error("Payment POST error:", err);
    return NextResponse.json({ error: "Failed to record payment" }, { status: 500 });
  }
}
