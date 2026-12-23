import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { requireSession } from "@/lib/auth";
import { addDaysISO, formatINR, todayISO } from "@/lib/utils";

interface NotificationItem {
  id: string;
  type: "warning" | "info" | "danger";
  title: string;
  detail: string;
  href: string;
}

export async function GET() {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = getDb();
    const today = todayISO();
    const tomorrow = addDaysISO(today, 1);
    const items: NotificationItem[] = [];

    const unpaid = db
      .prepare(
        `SELECT b.invoice_number, b.balance_amount, p.full_name
         FROM bills b JOIN patients p ON p.id = b.patient_id
         WHERE b.status = 'Unpaid' ORDER BY b.bill_date ASC LIMIT 3`
      )
      .all() as { invoice_number: string; balance_amount: number; full_name: string }[];
    for (const u of unpaid) {
      items.push({
        id: `unpaid-${u.invoice_number}`,
        type: "danger",
        title: `Unpaid invoice ${u.invoice_number}`,
        detail: `${u.full_name} — ${formatINR(u.balance_amount)} outstanding`,
        href: "/billing",
      });
    }

    const dueDischarges = db
      .prepare(
        `SELECT a.admission_code, p.full_name, b.bed_number, a.expected_discharge_date
         FROM admissions a
         JOIN patients p ON p.id = a.patient_id
         JOIN beds b ON b.id = a.bed_id
         WHERE a.status = 'Admitted' AND a.expected_discharge_date <= ?
         ORDER BY a.expected_discharge_date ASC LIMIT 3`
      )
      .all(tomorrow) as {
      admission_code: string;
      full_name: string;
      bed_number: string;
      expected_discharge_date: string;
    }[];
    for (const d of dueDischarges) {
      items.push({
        id: `dis-${d.admission_code}`,
        type: "info",
        title: `Planned discharge — ${d.bed_number}`,
        detail: `${d.full_name} expected ${d.expected_discharge_date === today ? "today" : d.expected_discharge_date}`,
        href: "/admissions",
      });
    }

    const maintBeds = db
      .prepare("SELECT bed_number, ward_id FROM beds WHERE status = 'Maintenance' LIMIT 3")
      .all() as { bed_number: string }[];
    if (maintBeds.length > 0) {
      items.push({
        id: "maint-beds",
        type: "warning",
        title: `${maintBeds.length} bed${maintBeds.length > 1 ? "s" : ""} under maintenance`,
        detail: maintBeds.map((m) => m.bed_number).join(", "),
        href: "/admissions",
      });
    }

    const upcomingAppts = (
      db
        .prepare(
          "SELECT COUNT(*) as c FROM appointments WHERE appointment_date = ? AND status IN ('Scheduled','Confirmed')"
        )
        .get(today) as { c: number }
    ).c;
    if (upcomingAppts > 0) {
      items.push({
        id: "today-appts",
        type: "info",
        title: `${upcomingAppts} appointments remaining today`,
        detail: "Review schedule & check-in statuses",
        href: "/appointments",
      });
    }

    return NextResponse.json({ notifications: items, count: items.length });
  } catch (err) {
    console.error("Notifications error:", err);
    return NextResponse.json({ notifications: [], count: 0 });
  }
}
