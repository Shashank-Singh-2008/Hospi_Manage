import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { requireSession } from "@/lib/auth";
import { addDaysISO, formatDateShort, todayISO } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = getDb();
    const sp = req.nextUrl.searchParams;
    const type = sp.get("type") || "patients";
    const today = todayISO();
    const from = sp.get("from") || addDaysISO(today, -59);
    const to = sp.get("to") || today;
    const deptId = Number(sp.get("department_id") || 0);
    const doctorId = Number(sp.get("doctor_id") || 0);

    if (type === "patients") {
      const rows = db
        .prepare(
          `SELECT id, patient_code, full_name, dob, gender, blood_group, phone, registration_date
           FROM patients
           WHERE registration_date >= ? AND registration_date <= ?
           ORDER BY registration_date DESC, id DESC`
        )
        .all(from, to) as {
        id: number;
        patient_code: string;
        full_name: string;
        dob: string;
        gender: string;
        blood_group: string;
        phone: string;
        registration_date: string;
      }[];

      const byDate = new Map<string, number>();
      const byGender = new Map<string, number>();
      const byBlood = new Map<string, number>();
      for (const r of rows) {
        byDate.set(r.registration_date, (byDate.get(r.registration_date) || 0) + 1);
        byGender.set(r.gender, (byGender.get(r.gender) || 0) + 1);
        byBlood.set(r.blood_group, (byBlood.get(r.blood_group) || 0) + 1);
      }

      const series = Array.from(byDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([d, count]) => ({ label: formatDateShort(d), date: d, count }));

      const breakdown = Array.from(byGender.entries()).map(([name, value]) => ({ name, value }));
      const bloodBreakdown = Array.from(byBlood.entries()).map(([name, value]) => ({ name, value }));

      return NextResponse.json({
        type,
        summary: {
          totalRegistered: rows.length,
          male: byGender.get("Male") || 0,
          female: byGender.get("Female") || 0,
          other: byGender.get("Other") || 0,
        },
        series,
        breakdown,
        bloodBreakdown,
        rows,
      });
    }

    if (type === "appointments") {
      const cond = ["a.appointment_date >= ?", "a.appointment_date <= ?"];
      const params: (string | number)[] = [from, to];
      if (deptId > 0) {
        cond.push("a.department_id = ?");
        params.push(deptId);
      }
      if (doctorId > 0) {
        cond.push("a.doctor_id = ?");
        params.push(doctorId);
      }

      const rows = db
        .prepare(
          `SELECT a.appointment_code, a.appointment_date, a.slot_time, a.appointment_type,
                  a.reason, a.status, p.full_name as patient_name, p.patient_code,
                  d.name as doctor_name, dep.name as department_name
           FROM appointments a
           JOIN patients p ON p.id = a.patient_id
           JOIN doctors d ON d.id = a.doctor_id
           JOIN departments dep ON dep.id = a.department_id
           WHERE ${cond.join(" AND ")}
           ORDER BY a.appointment_date DESC, a.slot_time ASC`
        )
        .all(...params) as { status: string; department_name: string; appointment_date: string }[];

      const byStatus = new Map<string, number>();
      const byDept = new Map<string, number>();
      for (const r of rows) {
        byStatus.set(r.status, (byStatus.get(r.status) || 0) + 1);
        byDept.set(r.department_name, (byDept.get(r.department_name) || 0) + 1);
      }

      return NextResponse.json({
        type,
        summary: {
          total: rows.length,
          completed: byStatus.get("Completed") || 0,
          upcoming: (byStatus.get("Scheduled") || 0) + (byStatus.get("Confirmed") || 0),
          cancelled: (byStatus.get("Cancelled") || 0) + (byStatus.get("No-show") || 0),
        },
        series: Array.from(byDept.entries()).map(([label, count]) => ({ label, count })),
        breakdown: Array.from(byStatus.entries()).map(([name, value]) => ({ name, value })),
        rows,
      });
    }

    if (type === "admissions") {
      const cond = ["adm.admission_date >= ?", "adm.admission_date <= ?"];
      const params: (string | number)[] = [from, to];
      if (deptId > 0) {
        cond.push("adm.department_id = ?");
        params.push(deptId);
      }
      if (doctorId > 0) {
        cond.push("adm.doctor_id = ?");
        params.push(doctorId);
      }

      const rows = db
        .prepare(
          `SELECT adm.admission_code, adm.admission_date, adm.expected_discharge_date,
                  adm.actual_discharge_date, adm.admission_type, adm.diagnosis, adm.status,
                  p.full_name as patient_name, p.patient_code,
                  d.name as doctor_name, dep.name as department_name,
                  w.name as ward_name, b.bed_number
           FROM admissions adm
           JOIN patients p ON p.id = adm.patient_id
           JOIN doctors d ON d.id = adm.doctor_id
           JOIN departments dep ON dep.id = adm.department_id
           JOIN wards w ON w.id = adm.ward_id
           JOIN beds b ON b.id = adm.bed_id
           WHERE ${cond.join(" AND ")}
           ORDER BY adm.admission_date DESC, adm.id DESC`
        )
        .all(...params) as { status: string; ward_name: string; admission_type: string }[];

      const byWard = new Map<string, number>();
      const byType = new Map<string, number>();
      let admitted = 0;
      let discharged = 0;
      for (const r of rows) {
        if (r.status === "Admitted") admitted++;
        else discharged++;
        byWard.set(r.ward_name, (byWard.get(r.ward_name) || 0) + 1);
        byType.set(r.admission_type, (byType.get(r.admission_type) || 0) + 1);
      }

      return NextResponse.json({
        type,
        summary: { total: rows.length, admitted, discharged },
        series: Array.from(byWard.entries()).map(([label, count]) => ({ label, count })),
        breakdown: Array.from(byType.entries()).map(([name, value]) => ({ name, value })),
        rows,
      });
    }

    if (type === "beds") {
      const wards = db
        .prepare(
          `SELECT w.id, w.name, w.code, w.floor, w.daily_rate,
            COUNT(b.id) as total_beds,
            SUM(CASE WHEN b.status = 'Occupied' THEN 1 ELSE 0 END) as occupied_beds,
            SUM(CASE WHEN b.status = 'Available' THEN 1 ELSE 0 END) as available_beds,
            SUM(CASE WHEN b.status = 'Maintenance' THEN 1 ELSE 0 END) as maintenance_beds
           FROM wards w
           LEFT JOIN beds b ON b.ward_id = w.id
           GROUP BY w.id
           ORDER BY w.id ASC`
        )
        .all() as {
        name: string;
        total_beds: number;
        occupied_beds: number;
        available_beds: number;
        maintenance_beds: number;
      }[];

      const totals = wards.reduce(
        (acc, w) => ({
          total: acc.total + Number(w.total_beds),
          occupied: acc.occupied + Number(w.occupied_beds),
          available: acc.available + Number(w.available_beds),
          maintenance: acc.maintenance + Number(w.maintenance_beds),
        }),
        { total: 0, occupied: 0, available: 0, maintenance: 0 }
      );

      const occupancyPct = totals.total > 0 ? Math.round((totals.occupied / totals.total) * 100) : 0;

      const beds = db
        .prepare(
          `SELECT b.bed_number, b.bed_type, b.daily_rate, b.status, w.name as ward_name,
                  r.room_number, p.full_name as patient_name
           FROM beds b
           JOIN wards w ON w.id = b.ward_id
           JOIN rooms r ON r.id = b.room_id
           LEFT JOIN admissions adm ON adm.id = b.current_admission_id AND adm.status = 'Admitted'
           LEFT JOIN patients p ON p.id = adm.patient_id
           ORDER BY w.id ASC, r.room_number ASC, b.bed_number ASC`
        )
        .all();

      return NextResponse.json({
        type,
        summary: { ...totals, occupancyPct },
        series: wards.map((w) => ({
          label: w.name,
          occupied: Number(w.occupied_beds),
          available: Number(w.available_beds),
          maintenance: Number(w.maintenance_beds),
        })),
        breakdown: [
          { name: "Occupied", value: totals.occupied },
          { name: "Available", value: totals.available },
          { name: "Maintenance", value: totals.maintenance },
        ],
        rows: beds,
      });
    }

    // Revenue & Billing report
    const rows = db
      .prepare(
        `SELECT b.invoice_number, b.bill_date, p.full_name as patient_name, p.patient_code,
                b.consultation_charges, b.room_charges, b.medication_charges, b.lab_charges,
                b.other_charges, b.discount, b.tax_amount, b.total_amount, b.amount_paid,
                b.balance_amount, b.status
         FROM bills b
         JOIN patients p ON p.id = b.patient_id
         WHERE b.bill_date >= ? AND b.bill_date <= ?
         ORDER BY b.bill_date DESC, b.id DESC`
      )
      .all(from, to) as {
      bill_date: string;
      total_amount: number;
      amount_paid: number;
      balance_amount: number;
      consultation_charges: number;
      room_charges: number;
      medication_charges: number;
      lab_charges: number;
      other_charges: number;
    }[];

    const payMethods = db
      .prepare(
        `SELECT payment_method as name, SUM(amount) as value
         FROM payments
         WHERE payment_date >= ? AND payment_date <= ?
         GROUP BY payment_method`
      )
      .all(from, to) as { name: string; value: number }[];

    const byDate = new Map<string, { billed: number; collected: number }>();
    let totalBilled = 0;
    let totalCollected = 0;
    let totalBalance = 0;
    for (const r of rows) {
      totalBilled += Number(r.total_amount);
      totalCollected += Number(r.amount_paid);
      totalBalance += Number(r.balance_amount);
      const cur = byDate.get(r.bill_date) || { billed: 0, collected: 0 };
      cur.billed += Number(r.total_amount);
      cur.collected += Number(r.amount_paid);
      byDate.set(r.bill_date, cur);
    }

    const series = Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([d, v]) => ({ label: formatDateShort(d), date: d, billed: v.billed, collected: v.collected }));

    return NextResponse.json({
      type: "revenue",
      summary: {
        invoiceCount: rows.length,
        totalBilled,
        totalCollected,
        totalBalance,
        collectionRate: totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0,
      },
      series,
      breakdown: payMethods,
      rows,
    });
  } catch (err) {
    console.error("Reports GET error:", err);
    return NextResponse.json({ error: "Failed to build report" }, { status: 500 });
  }
}
