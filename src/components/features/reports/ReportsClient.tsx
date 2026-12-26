"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import type { Department, Doctor } from "@/types/hms";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Input,
  PageHeader,
  Select,
  statusTone,
} from "@/components/ui";
import { addDaysISO, downloadCSV, formatDate, formatINR, todayISO } from "@/lib/utils";

const REPORT_TABS = [
  { key: "patients", label: "Patient Registration" },
  { key: "appointments", label: "Appointments" },
  { key: "admissions", label: "Admissions & Discharges" },
  { key: "beds", label: "Bed Occupancy" },
  { key: "revenue", label: "Revenue & Billing" },
] as const;

type ReportKey = (typeof REPORT_TABS)[number]["key"];

const PIE_COLORS = ["#3B8A67", "#5A9E84", "#D49B38", "#C24E48", "#4A7FA8", "#8B9890"];

function sliceColor(name: string, index: number): string {
  switch (name) {
    case "Occupied":
    case "Cancelled":
    case "No-show":
    case "Unpaid":
      return "#9E3530";
    case "Available":
    case "Completed":
    case "Paid":
      return "#2D6A4F";
    case "Maintenance":
    case "Partially Paid":
    case "Observation":
      return "#C48C2E";
    default:
      return PIE_COLORS[index % PIE_COLORS.length];
  }
}

interface ReportResponse {
  type: ReportKey;
  summary: Record<string, number>;
  series: Record<string, string | number>[];
  breakdown: { name: string; value: number }[];
  rows: Record<string, string | number | null>[];
}

export function ReportsClient() {
  const [reportType, setReportType] = useState<ReportKey>("revenue");
  const [from, setFrom] = useState(() => addDaysISO(todayISO(), -59));
  const [to, setTo] = useState(() => todayISO());
  const [deptId, setDeptId] = useState("");
  const [doctorId, setDoctorId] = useState("");

  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [report, setReport] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/meta")
      .then((r) => r.json())
      .then((d) => {
        setDepartments(d.departments || []);
        setDoctors(d.doctors || []);
      });
  }, []);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ type: reportType, from, to });
      if (deptId) params.set("department_id", deptId);
      if (doctorId) params.set("doctor_id", doctorId);
      const res = await fetch(`/api/reports?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load report");
      setReport(await res.json());
    } catch {
      setError("Could not load report data. Please retry.");
    } finally {
      setLoading(false);
    }
  }, [reportType, from, to, deptId, doctorId]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const showDeptDoctorFilters = reportType === "appointments" || reportType === "admissions";

  const exportCSV = () => {
    if (!report || !report.rows.length) return;
    const keys = Object.keys(report.rows[0]);
    downloadCSV(
      `carewell-${reportType}-report-${from}-to-${to}.csv`,
      keys,
      report.rows.map((r) => keys.map((k) => r[k]))
    );
  };

  const kpis = report?.summary || {};

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports & Analytics"
        description="Operational reporting generated live from stored hospital records."
        actions={
          <div className="no-print flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={exportCSV}
              disabled={!report?.rows?.length}
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </Button>
            <Button variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5" /> Print Report
            </Button>
          </div>
        }
      />

      {/* Tabs */}
      {error && (
        <div className="px-4 py-2.5 rounded-[6px] border border-[#E8C5C2] bg-[#F8E8E7] text-[#8A2C27] text-[12.5px]">
          {error}
        </div>
      )}
      <div className="no-print flex flex-wrap gap-1 border-b border-[#E1E4DE] pb-2">
        {REPORT_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setReportType(t.key)}
            className={`px-3 h-8 rounded-[5px] text-[12.5px] font-medium transition-colors cursor-pointer ${
              reportType === t.key
                ? "bg-[#2D6A4F] text-white"
                : "text-[#525B55] hover:bg-[#EAECE7] hover:text-[#181D1A]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      {reportType !== "beds" && (
        <Card className="no-print p-3.5 flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor="rep-from" className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#707973]">
              From Date
            </label>
            <Input
              id="rep-from"
              name="from_date"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="h-8 w-40 text-[12.5px]"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="rep-to" className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#707973]">
              To Date
            </label>
            <Input
              id="rep-to"
              name="to_date"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="h-8 w-40 text-[12.5px]"
            />
          </div>
          {showDeptDoctorFilters && (
            <>
              <div className="flex flex-col gap-1">
                <label htmlFor="rep-dept" className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#707973]">
                  Department
                </label>
                <Select
                  id="rep-dept"
                  name="department_id"
                  value={deptId}
                  onChange={(e) => {
                    setDeptId(e.target.value);
                    setDoctorId("");
                  }}
                  className="h-8 w-auto min-w-[172px] text-[12.5px]"
                >
                  <option value="">All Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={String(d.id)}>
                      {d.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="rep-doc" className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#707973]">
                  Doctor
                </label>
                <Select
                  id="rep-doc"
                  name="doctor_id"
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value)}
                  className="h-8 w-auto min-w-[180px] text-[12.5px]"
                >
                  <option value="">All Doctors</option>
                  {doctors
                    .filter((d) => !deptId || String(d.department_id) === deptId)
                    .map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.name}
                      </option>
                    ))}
                </Select>
              </div>
            </>
          )}
        </Card>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {reportType === "patients" && (
          <>
            <Stat label="Total Registered" value={String(kpis.totalRegistered ?? 0)} />
            <Stat label="Male" value={String(kpis.male ?? 0)} />
            <Stat label="Female" value={String(kpis.female ?? 0)} />
            <Stat label="Other" value={String(kpis.other ?? 0)} />
          </>
        )}
        {reportType === "appointments" && (
          <>
            <Stat label="Total Appointments" value={String(kpis.total ?? 0)} />
            <Stat label="Completed" value={String(kpis.completed ?? 0)} accent="good" />
            <Stat label="Upcoming" value={String(kpis.upcoming ?? 0)} />
            <Stat label="Cancelled / No-show" value={String(kpis.cancelled ?? 0)} accent="warn" />
          </>
        )}
        {reportType === "admissions" && (
          <>
            <Stat label="Total Admissions" value={String(kpis.total ?? 0)} />
            <Stat label="Currently Admitted" value={String(kpis.admitted ?? 0)} />
            <Stat label="Discharged" value={String(kpis.discharged ?? 0)} accent="good" />
          </>
        )}
        {reportType === "beds" && (
          <>
            <Stat label="Total Beds" value={String(kpis.total ?? 0)} />
            <Stat label="Occupied" value={String(kpis.occupied ?? 0)} accent="bad" />
            <Stat label="Available" value={String(kpis.available ?? 0)} accent="good" />
            <Stat label="Occupancy Rate" value={`${kpis.occupancyPct ?? 0}%`} />
          </>
        )}
        {reportType === "revenue" && (
          <>
            <Stat label="Invoices" value={String(kpis.invoiceCount ?? 0)} />
            <Stat label="Total Billed" value={formatINR(kpis.totalBilled)} />
            <Stat label="Total Collected" value={formatINR(kpis.totalCollected)} accent="good" />
            <Stat
              label={`Outstanding (${kpis.collectionRate ?? 0}% collected)`}
              value={formatINR(kpis.totalBalance)}
              accent="warn"
            />
          </>
        )}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-8">
          <CardHeader
            title={
              reportType === "revenue"
                ? "Billed vs Collected Trend"
                : reportType === "beds"
                ? "Ward Capacity Breakdown"
                : reportType === "patients"
                ? "Registrations by Date"
                : reportType === "appointments"
                ? "Appointments by Department"
                : "Admissions by Ward"
            }
          />
          <div className="p-4 h-[265px]">
            {report && report.series.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart key={`bar-${reportType}`} data={report.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8EBE6" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#707973" }} axisLine={{ stroke: "#E1E4DE" }} tickLine={false} />
                  <YAxis
                    width={54}
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "#707973" }}
                    tickFormatter={(v) =>
                      reportType === "revenue" && v >= 1000 ? `₹${Math.round(v / 1000)}k` : String(v)
                    }
                  />
                  <Tooltip
                    formatter={(v: number, name: string) => [
                      reportType === "revenue" ? formatINR(v) : v,
                      name,
                    ]}
                    contentStyle={{
                      backgroundColor: "#fff",
                      border: "1px solid #D4D8D1",
                      borderRadius: "6px",
                      fontSize: "12px",
                    }}
                  />
                  {reportType === "revenue" && (
                    <Bar dataKey="billed" name="Billed" fill="#CFD8D2" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                  )}
                  {reportType === "revenue" && (
                    <Bar dataKey="collected" name="Collected" fill="#2D6A4F" radius={[3, 3, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                  )}
                  {reportType === "beds" && (
                    <Bar dataKey="occupied" stackId="a" name="Occupied" fill="#9E3530" maxBarSize={48} isAnimationActive={false} />
                  )}
                  {reportType === "beds" && (
                    <Bar dataKey="available" stackId="a" name="Available" fill="#2D6A4F" maxBarSize={48} isAnimationActive={false} />
                  )}
                  {reportType === "beds" && (
                    <Bar dataKey="maintenance" stackId="a" name="Maintenance" fill="#C48C2E" maxBarSize={48} radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  )}
                  {reportType !== "revenue" && reportType !== "beds" && (
                    <Bar dataKey="count" name="Count" fill="#2D6A4F" radius={[3, 3, 0, 0]} maxBarSize={32} isAnimationActive={false} />
                  )}
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState title={loading ? "Loading report..." : "No records in selected range"} />
            )}
          </div>
          {(reportType === "revenue" || reportType === "beds") && (
            <div className="px-4 py-2.5 border-t border-[#EAEDE8] flex flex-wrap items-center gap-4 text-[11.5px] text-[#667069]">
              {reportType === "revenue" ? (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[#CFD8D2]" /> Billed
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[#2D6A4F]" /> Collected
                  </span>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[#9E3530]" /> Occupied
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[#2D6A4F]" /> Available
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[#C48C2E]" /> Maintenance
                  </span>
                </>
              )}
            </div>
          )}
        </Card>

        <Card className="xl:col-span-4 flex flex-col">
          <CardHeader
            title={
              reportType === "revenue"
                ? "Payment Methods"
                : reportType === "beds"
                ? "Overall Bed Status"
                : reportType === "patients"
                ? "Gender Distribution"
                : reportType === "appointments"
                ? "Status Breakdown"
                : "Admission Types"
            }
          />
          <div className="p-4 flex-1 flex flex-col items-center justify-center gap-2">
            {report && report.breakdown.length > 0 ? (
              <>
                <div className="w-full h-[195px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart key={`pie-${reportType}`}>
                      <Pie
                        data={report.breakdown}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={46}
                        outerRadius={76}
                        paddingAngle={2}
                        isAnimationActive={false}
                      >
                        {report.breakdown.map((entry, i) => (
                          <Cell key={entry.name} fill={sliceColor(entry.name, i)} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(v: number) => (reportType === "revenue" ? formatINR(v) : v)}
                        contentStyle={{
                          backgroundColor: "#fff",
                          border: "1px solid #D4D8D1",
                          borderRadius: "6px",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-full flex flex-wrap justify-center gap-x-4 gap-y-1.5 pt-1 text-[11.5px] text-[#525B55]">
                  {report.breakdown.map((entry, i) => (
                    <span key={entry.name} className="inline-flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                        style={{ backgroundColor: sliceColor(entry.name, i) }}
                      />
                      <span>{entry.name}</span>
                      <span className="font-data font-medium text-[#181D1A]">
                        {reportType === "revenue" ? formatINR(entry.value) : entry.value}
                      </span>
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-[12.5px] text-[#707973]">No breakdown data available.</p>
            )}
          </div>
        </Card>
      </div>

      {/* Data Table */}
      <Card className="overflow-hidden">
        <CardHeader title="Detailed Records" subtitle={`${report?.rows?.length ?? 0} rows`} />
        <div className="overflow-x-auto">
          {report && report.rows.length > 0 ? (
            <table className="w-full text-left border-collapse text-[12px]">
              <thead>
                <tr className="bg-[#F7F8F6] border-b border-[#E5E8E2] text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#667069]">
                  {reportType === "patients" && (
                    <>
                      <th className="py-2 px-4">ID</th>
                      <th className="py-2 px-3">Name</th>
                      <th className="py-2 px-3">Gender</th>
                      <th className="py-2 px-3">Blood</th>
                      <th className="py-2 px-3">Phone</th>
                      <th className="py-2 px-4 text-right">Registered</th>
                    </>
                  )}
                  {reportType === "appointments" && (
                    <>
                      <th className="py-2 px-4">Code</th>
                      <th className="py-2 px-3">Date / Time</th>
                      <th className="py-2 px-3">Patient</th>
                      <th className="py-2 px-3">Doctor</th>
                      <th className="py-2 px-3">Dept</th>
                      <th className="py-2 px-4 text-right">Status</th>
                    </>
                  )}
                  {reportType === "admissions" && (
                    <>
                      <th className="py-2 px-4">Admission ID</th>
                      <th className="py-2 px-3">Patient</th>
                      <th className="py-2 px-3">Ward / Bed</th>
                      <th className="py-2 px-3">Doctor</th>
                      <th className="py-2 px-3">Admitted</th>
                      <th className="py-2 px-4 text-right">Status</th>
                    </>
                  )}
                  {reportType === "beds" && (
                    <>
                      <th className="py-2 px-4">Bed</th>
                      <th className="py-2 px-3">Ward</th>
                      <th className="py-2 px-3">Room</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3 text-right">Rate/Day</th>
                      <th className="py-2 px-4 text-right">Status</th>
                    </>
                  )}
                  {reportType === "revenue" && (
                    <>
                      <th className="py-2 px-4">Invoice</th>
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Patient</th>
                      <th className="py-2 px-3 text-right">Total</th>
                      <th className="py-2 px-3 text-right">Paid</th>
                      <th className="py-2 px-3 text-right">Balance</th>
                      <th className="py-2 px-4 text-right">Status</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEE9]">
                {report.rows.map((r, i) => (
                  <tr key={i} className="hover:bg-[#FAFBFA]">
                    {reportType === "patients" && (
                      <>
                        <td className="py-2 px-4 font-data text-[#2D6A4F]">{r.patient_code}</td>
                        <td className="py-2 px-3 font-medium">{r.full_name}</td>
                        <td className="py-2 px-3">{r.gender}</td>
                        <td className="py-2 px-3 font-data">{r.blood_group}</td>
                        <td className="py-2 px-3 font-data">{r.phone}</td>
                        <td className="py-2 px-4 text-right font-data">{formatDate(String(r.registration_date))}</td>
                      </>
                    )}
                    {reportType === "appointments" && (
                      <>
                        <td className="py-2 px-4 font-data text-[#2D6A4F]">{r.appointment_code}</td>
                        <td className="py-2 px-3 font-data">{formatDate(String(r.appointment_date))} {r.slot_time}</td>
                        <td className="py-2 px-3 font-medium">{r.patient_name}</td>
                        <td className="py-2 px-3">{r.doctor_name}</td>
                        <td className="py-2 px-3">{r.department_name}</td>
                        <td className="py-2 px-4 text-right"><Badge tone={statusTone(String(r.status))}>{String(r.status)}</Badge></td>
                      </>
                    )}
                    {reportType === "admissions" && (
                      <>
                        <td className="py-2 px-4 font-data text-[#2D6A4F]">{r.admission_code}</td>
                        <td className="py-2 px-3 font-medium">{r.patient_name}</td>
                        <td className="py-2 px-3">{r.ward_name} ({r.bed_number})</td>
                        <td className="py-2 px-3">{r.doctor_name}</td>
                        <td className="py-2 px-3 font-data">{formatDate(String(r.admission_date))}</td>
                        <td className="py-2 px-4 text-right"><Badge tone={statusTone(String(r.status))}>{String(r.status)}</Badge></td>
                      </>
                    )}
                    {reportType === "beds" && (
                      <>
                        <td className="py-2 px-4 font-data font-medium">{r.bed_number}</td>
                        <td className="py-2 px-3">{r.ward_name}</td>
                        <td className="py-2 px-3 font-data">{r.room_number}</td>
                        <td className="py-2 px-3">{r.bed_type}</td>
                        <td className="py-2 px-3 text-right font-data">{formatINR(Number(r.daily_rate))}</td>
                        <td className="py-2 px-4 text-right"><Badge tone={statusTone(String(r.status))}>{String(r.status)}</Badge></td>
                      </>
                    )}
                    {reportType === "revenue" && (
                      <>
                        <td className="py-2 px-4 font-data text-[#2D6A4F]">{r.invoice_number}</td>
                        <td className="py-2 px-3 font-data">{formatDate(String(r.bill_date))}</td>
                        <td className="py-2 px-3 font-medium">{r.patient_name}</td>
                        <td className="py-2 px-3 text-right font-data">{formatINR(Number(r.total_amount))}</td>
                        <td className="py-2 px-3 text-right font-data text-[#225C41]">{formatINR(Number(r.amount_paid))}</td>
                        <td className="py-2 px-3 text-right font-data text-[#96322D]">{formatINR(Number(r.balance_amount))}</td>
                        <td className="py-2 px-4 text-right"><Badge tone={statusTone(String(r.status))}>{String(r.status)}</Badge></td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <EmptyState title="No data to display" />
          )}
        </div>
      </Card>
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: "good" | "warn" | "bad";
}) {
  return (
    <Card className="px-4 py-3">
      <div className="text-[11.5px] font-medium text-[#667069] truncate">{label}</div>
      <div
        className={`font-data text-[20px] font-semibold mt-0.5 ${
          accent === "good"
            ? "text-[#225C41]"
            : accent === "bad"
            ? "text-[#96322D]"
            : accent === "warn"
            ? "text-[#8A5A10]"
            : "text-[#181D1A]"
        }`}
      >
        {value}
      </div>
    </Card>
  );
}
