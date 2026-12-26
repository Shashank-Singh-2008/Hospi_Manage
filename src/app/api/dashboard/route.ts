import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { requireSession } from "@/lib/auth";
import { addDaysISO, formatDateShort, todayISO } from "@/lib/utils";
import type { ActivityLog, Appointment, Patient, Ward } from "@/types/hms";

export async function GET(req: NextRequest) {
  const auth = await requireSession();
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = await getDb();
    const rangeParam = req.nextUrl.searchParams.get("range") || "14d";
    const rangeDays = rangeParam === "7d" ? 7 : rangeParam === "30d" ? 30 : rangeParam === "90d" ? 90 : 14;
    const today = todayISO();
    const monthStart = `${today.slice(0, 7)}-01`;

    const totalPatients = Number((await db.get<{ c: number }>("SELECT COUNT(*) as c FROM patients"))?.c || 0);
    const totalDoctors = Number((await db.get<{ c: number }>("SELECT COUNT(*) as c FROM doctors"))?.c || 0);
    const activeDoctors = Number(
      (await db.get<{ c: number }>("SELECT COUNT(*) as c FROM doctors WHERE status = 'Active'"))?.c || 0
    );

    const todayApptAgg = await db.get<{ total: number; pending: number | null }>(
      `SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status IN ('Scheduled','Confirmed') THEN 1 ELSE 0 END) as pending
       FROM appointments WHERE appointment_date = ?`,
      [today]
    );

    const admittedPatients = Number(
      (await db.get<{ c: number }>("SELECT COUNT(*) as c FROM admissions WHERE status = 'Admitted'"))?.c || 0
    );

    const bedAgg = await db.get<{
      total: number;
      occupied: number | null;
      available: number | null;
      maintenance: number | null;
    }>(
      `SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'Occupied' THEN 1 ELSE 0 END) as occupied,
        SUM(CASE WHEN status = 'Available' THEN 1 ELSE 0 END) as available,
        SUM(CASE WHEN status = 'Maintenance' THEN 1 ELSE 0 END) as maintenance
       FROM beds`
    );

    const pendingAgg = await db.get<{ amount: number; cnt: number }>(
      `SELECT
        COALESCE(SUM(balance_amount), 0) as amount,
        COUNT(*) as cnt
       FROM bills WHERE status IN ('Unpaid', 'Partially Paid')`
    );

    const todayRev = Number(
      (await db.get<{ s: number }>("SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE payment_date = ?", [today]))?.s || 0
    );

    const monthRev = Number(
      (await db.get<{ s: number }>("SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE payment_date >= ?", [monthStart]))?.s || 0
    );

    const todayAppointmentsList = await db.all<Appointment>(
      `SELECT a.*, p.full_name as patient_name, p.patient_code, d.name as doctor_name, dep.name as department_name
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       JOIN doctors d ON d.id = a.doctor_id
       JOIN departments dep ON dep.id = a.department_id
       WHERE a.appointment_date = ?
       ORDER BY a.slot_time ASC`,
      [today]
    );

    const recentPatients = await db.all<Patient>(
      "SELECT * FROM patients ORDER BY registration_date DESC, id DESC LIMIT 6"
    );

    const wards = await db.all<Ward>(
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

    const startDate = addDaysISO(today, -(rangeDays - 1));
    const payRows = await db.all<{ d: string; total: number }>(
      `SELECT payment_date as d, SUM(amount) as total
       FROM payments WHERE payment_date >= ? AND payment_date <= ?
       GROUP BY payment_date`,
      [startDate, today]
    );
    const billRows = await db.all<{ d: string; total: number }>(
      `SELECT bill_date as d, SUM(total_amount) as total
       FROM bills WHERE bill_date >= ? AND bill_date <= ?
       GROUP BY bill_date`,
      [startDate, today]
    );

    const payMap = new Map(payRows.map((r) => [r.d, Number(r.total)]));
    const billMap = new Map(billRows.map((r) => [r.d, Number(r.total)]));

    const revenueSeries: { date: string; label: string; revenue: number; billed: number }[] = [];
    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = addDaysISO(today, -i);
      revenueSeries.push({
        date: d,
        label: formatDateShort(d),
        revenue: payMap.get(d) || 0,
        billed: billMap.get(d) || 0,
      });
    }

    const recentActivity = await db.all<ActivityLog>(
      "SELECT * FROM activity_logs ORDER BY id DESC LIMIT 8"
    );

    return NextResponse.json({
      stats: {
        totalPatients,
        totalDoctors,
        activeDoctors,
        todayAppointments: Number(todayApptAgg?.total || 0),
        pendingTodayAppointments: Number(todayApptAgg?.pending || 0),
        admittedPatients,
        totalBeds: Number(bedAgg?.total || 0),
        occupiedBeds: Number(bedAgg?.occupied || 0),
        availableBeds: Number(bedAgg?.available || 0),
        maintenanceBeds: Number(bedAgg?.maintenance || 0),
        pendingPaymentsAmount: Number(pendingAgg?.amount || 0),
        pendingBillsCount: Number(pendingAgg?.cnt || 0),
        todayRevenue: todayRev,
        monthRevenue: monthRev,
      },
      todayAppointmentsList,
      recentPatients,
      wards,
      revenueSeries,
      recentActivity,
    });
  } catch (err) {
    console.error("Dashboard GET error:", err);
    return NextResponse.json({ error: "Failed to load dashboard metrics" }, { status: 500 });
  }
}
