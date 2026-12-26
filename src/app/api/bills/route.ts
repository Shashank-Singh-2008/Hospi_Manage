import { NextRequest, NextResponse } from "next/server";
import { getDb, logActivity, nextCode, withTransaction } from "@/db";
import { requireSession } from "@/lib/auth";
import { addDaysISO, todayISO } from "@/lib/utils";
import { billSchema } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = await getDb();
    const sp = req.nextUrl.searchParams;
    const search = (sp.get("search") || "").trim();
    const status = (sp.get("status") || "").trim();

    const conditions: string[] = [];
    const params: (string | number)[] = [];
    if (search) {
      const like = `%${search}%`;
      conditions.push("(b.invoice_number LIKE ? OR p.full_name LIKE ? OR p.patient_code LIKE ?)");
      params.push(like, like, like);
    }
    if (status && ["Paid", "Unpaid", "Partially Paid"].includes(status)) {
      conditions.push("b.status = ?");
      params.push(status);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const bills = await db.all(
      `SELECT b.*,
        p.full_name as patient_name, p.patient_code, p.phone as patient_phone,
        p.address as patient_address, p.email as patient_email,
        adm.admission_code
       FROM bills b
       JOIN patients p ON p.id = b.patient_id
       LEFT JOIN admissions adm ON adm.id = b.admission_id
       ${where}
       ORDER BY b.bill_date DESC, b.id DESC`,
      params
    );

    const summary = await db.get(
      `SELECT
        COALESCE(SUM(total_amount), 0) as total_billed,
        COALESCE(SUM(amount_paid), 0) as total_collected,
        COALESCE(SUM(balance_amount), 0) as total_outstanding,
        SUM(CASE WHEN status = 'Paid' THEN 1 ELSE 0 END) as paid_count,
        SUM(CASE WHEN status = 'Partially Paid' THEN 1 ELSE 0 END) as partial_count,
        SUM(CASE WHEN status = 'Unpaid' THEN 1 ELSE 0 END) as unpaid_count
       FROM bills`
    );

    return NextResponse.json({ bills, summary });
  } catch (err) {
    console.error("Bills GET error:", err);
    return NextResponse.json({ error: "Failed to load bills" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireSession(["admin", "billing", "receptionist"]);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const body = await req.json();
    const parsed = billSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid billing payload" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const db = await getDb();

    const patient = await db.get<{ id: number; full_name: string }>(
      "SELECT id, full_name FROM patients WHERE id = ?",
      [data.patient_id]
    );
    if (!patient) {
      return NextResponse.json({ error: "Patient not found" }, { status: 404 });
    }

    if (data.admission_id) {
      const adm = await db.get<{ id: number; patient_id: number }>(
        "SELECT id, patient_id FROM admissions WHERE id = ?",
        [data.admission_id]
      );
      if (!adm) {
        return NextResponse.json({ error: "Linked admission not found" }, { status: 404 });
      }
      if (Number(adm.patient_id) !== data.patient_id) {
        return NextResponse.json(
          { error: "Selected admission does not belong to the selected patient" },
          { status: 400 }
        );
      }
    }

    const subtotal =
      data.consultation_charges +
      data.room_charges +
      data.medication_charges +
      data.lab_charges +
      data.other_charges;

    if (subtotal <= 0) {
      return NextResponse.json(
        { error: "Enter at least one charge greater than ₹0" },
        { status: 400 }
      );
    }

    const discount = Math.min(data.discount, subtotal);
    const taxable = Math.max(0, subtotal - discount);
    const taxAmount = Math.round(((taxable * data.tax_rate) / 100) * 100) / 100;
    const totalAmount = Math.round((taxable + taxAmount) * 100) / 100;

    const initialPayAmt = Math.min(totalAmount, data.initial_payment?.amount || 0);
    const balanceAmount = Math.max(0, Math.round((totalAmount - initialPayAmt) * 100) / 100);
    const status = balanceAmount <= 0 ? "Paid" : initialPayAmt > 0 ? "Partially Paid" : "Unpaid";

    const billDate = data.bill_date || todayISO();
    const dueDate = data.due_date || addDaysISO(billDate, 7);
    const year = billDate.slice(0, 4);

    const { bill, invoiceNumber } = await withTransaction(async (tx) => {
      const invNo = await nextCode("bills", "invoice_number", `INV-${year}`, 1001, tx);
      const billId = await tx.insert(
        `INSERT INTO bills (
          invoice_number, patient_id, admission_id, bill_date, due_date,
          consultation_charges, room_charges, medication_charges, lab_charges, other_charges,
          subtotal, discount, tax_rate, tax_amount, total_amount, amount_paid, balance_amount,
          status, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invNo,
          data.patient_id,
          data.admission_id || null,
          billDate,
          dueDate,
          data.consultation_charges,
          data.room_charges,
          data.medication_charges,
          data.lab_charges,
          data.other_charges,
          subtotal,
          discount,
          data.tax_rate,
          taxAmount,
          totalAmount,
          initialPayAmt,
          balanceAmount,
          status,
          data.notes || null,
          auth.user.name,
        ]
      );

      if (data.items && data.items.length > 0) {
        for (const it of data.items) {
          await tx.insert(
            "INSERT INTO bill_items (bill_id, category, description, quantity, unit_price, amount) VALUES (?, ?, ?, ?, ?, ?)",
            [billId, it.category, it.description, it.quantity, it.unit_price, it.quantity * it.unit_price]
          );
        }
      } else {
        const categories: [string, string, number][] = [
          ["Consultation", "Doctor consultation charges", data.consultation_charges],
          ["Room", "Room / bed accommodation charges", data.room_charges],
          ["Medication", "Pharmacy & medication charges", data.medication_charges],
          ["Laboratory", "Diagnostic & laboratory charges", data.lab_charges],
          ["Other", "Other hospital service charges", data.other_charges],
        ];
        for (const [cat, desc, amt] of categories) {
          if (amt > 0) {
            await tx.insert(
              "INSERT INTO bill_items (bill_id, category, description, quantity, unit_price, amount) VALUES (?, ?, ?, ?, ?, ?)",
              [billId, cat, desc, 1, amt, amt]
            );
          }
        }
      }

      if (initialPayAmt > 0 && data.initial_payment) {
        const payCode = await nextCode("payments", "payment_code", "PAY", 1001, tx);
        await tx.insert(
          `INSERT INTO payments (
            payment_code, bill_id, amount, payment_method, payment_date, reference_number, notes, recorded_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            payCode,
            billId,
            initialPayAmt,
            data.initial_payment.payment_method,
            billDate,
            data.initial_payment.reference_number || null,
            "Initial payment recorded at invoice generation",
            auth.user.name,
          ]
        );
      }

      const created = await tx.get(
        `SELECT b.*, p.full_name as patient_name, p.patient_code
         FROM bills b JOIN patients p ON p.id = b.patient_id WHERE b.id = ?`,
        [billId]
      );
      return { bill: created, invoiceNumber: invNo };
    });

    await logActivity(
      "bill",
      invoiceNumber,
      "CREATE",
      `Generated invoice ${invoiceNumber} for ${patient.full_name} (₹${totalAmount.toLocaleString("en-IN")})`,
      auth.user.name
    );

    return NextResponse.json({ bill }, { status: 201 });
  } catch (err) {
    console.error("Bills POST error:", err);
    return NextResponse.json({ error: "Failed to generate bill" }, { status: 500 });
  }
}
