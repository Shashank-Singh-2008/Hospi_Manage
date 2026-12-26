"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  Stethoscope,
  CalendarClock,
  BedDouble,
  IndianRupee,
  AlertCircle,
  UserPlus,
  CalendarPlus,
  FilePlus2,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import type { DashboardData } from "@/types/hms";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  statusTone,
} from "@/components/ui";
import { formatDate, formatINR, formatNumber } from "@/lib/utils";

const RANGES = [
  { key: "7d", label: "7D" },
  { key: "14d", label: "14D" },
  { key: "30d", label: "30D" },
  { key: "90d", label: "90D" },
] as const;

export function DashboardClient() {
  const [range, setRange] = useState<string>("14d");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async (r: string) => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/dashboard?range=${r}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load dashboard");
      setData(await res.json());
    } catch {
      setError("Could not load dashboard metrics from the database.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(range);
  }, [range]);

  const stats = data?.stats;
  const occupancyRate =
    stats && stats.totalBeds > 0 ? Math.round((stats.occupiedBeds / stats.totalBeds) * 100) : 0;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Operations Overview"
        description="Live summary across outpatient clinics, inpatient wards, and hospital revenue."
        actions={
          <>
            <Link href="/patients?new=1">
              <Button size="sm" variant="primary">
                <UserPlus className="w-3.5 h-3.5" />
                Register Patient
              </Button>
            </Link>
            <Link href="/appointments?new=1">
              <Button size="sm" variant="secondary">
                <CalendarPlus className="w-3.5 h-3.5" />
                Book Appointment
              </Button>
            </Link>
            <Link href="/admissions?new=1">
              <Button size="sm" variant="secondary">
                <BedDouble className="w-3.5 h-3.5" />
                Admit Patient
              </Button>
            </Link>
            <Link href="/billing?new=1">
              <Button size="sm" variant="secondary">
                <FilePlus2 className="w-3.5 h-3.5" />
                Generate Bill
              </Button>
            </Link>
            <Button size="sm" variant="ghost" onClick={() => load(range)} aria-label="Refresh">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </>
        }
      />

      {error && (
        <div className="px-4 py-3 rounded-[6px] border border-[#E8C5C2] bg-[#F8E8E7] text-[#8A2C27] text-[13px] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 7 KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        <KpiCell
          label="Total Patients"
          value={stats ? formatNumber(stats.totalPatients) : "—"}
          meta="Registered"
          icon={<Users className="w-3.5 h-3.5" />}
        />
        <KpiCell
          label="Doctors"
          value={stats ? formatNumber(stats.totalDoctors) : "—"}
          meta={stats ? `${stats.activeDoctors} active` : "—"}
          icon={<Stethoscope className="w-3.5 h-3.5" />}
        />
        <KpiCell
          label="Today's Appts"
          value={stats ? formatNumber(stats.todayAppointments) : "—"}
          meta={stats ? `${stats.pendingTodayAppointments} upcoming` : "—"}
          icon={<CalendarClock className="w-3.5 h-3.5" />}
        />
        <KpiCell
          label="Admitted"
          value={stats ? formatNumber(stats.admittedPatients) : "—"}
          meta={stats ? `${occupancyRate}% occupancy` : "—"}
          icon={<BedDouble className="w-3.5 h-3.5" />}
        />
        <KpiCell
          label="Available Beds"
          value={stats ? formatNumber(stats.availableBeds) : "—"}
          meta={stats ? `of ${stats.totalBeds} total` : "—"}
          accent="good"
        />
        <KpiCell
          label="Pending Payments"
          value={stats ? formatINR(stats.pendingPaymentsAmount) : "—"}
          meta={stats ? `${stats.pendingBillsCount} invoices` : "—"}
          accent="warn"
        />
        <KpiCell
          label="Today's Revenue"
          value={stats ? formatINR(stats.todayRevenue) : "—"}
          meta={stats ? `${formatINR(stats.monthRevenue)} MTD` : "—"}
          icon={<IndianRupee className="w-3.5 h-3.5" />}
          accent="good"
          className="col-span-2 sm:col-span-1"
        />
      </div>

      {/* Main Analytics Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Revenue Overview */}
        <Card className="xl:col-span-8 flex flex-col">
          <CardHeader
            title="Revenue Overview"
            subtitle="Actual collected payments vs billed amount from database records (INR)"
            action={
              <div className="inline-flex border border-[#DDE0DA] rounded-[5px] overflow-hidden bg-[#F7F8F6]">
                {RANGES.map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => setRange(r.key)}
                    className={`px-2.5 h-7 text-[11.5px] font-data font-medium cursor-pointer transition-colors ${
                      range === r.key
                        ? "bg-[#2D6A4F] text-white"
                        : "text-[#525B55] hover:bg-[#E8ECE6]"
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            }
          />
          <div className="p-4 h-[265px] w-full">
            {loading && !data ? (
              <div className="h-full flex items-center justify-center text-[12.5px] text-[#707973]">
                Loading revenue overview...
              </div>
            ) : data && data.revenueSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.revenueSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8EBE6" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "#707973" }}
                    axisLine={{ stroke: "#E1E4DE" }}
                    tickLine={false}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#707973" }}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                    tickFormatter={(v) => (v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`)}
                  />
                  <Tooltip
                    formatter={(val: number, name: string) => [
                      formatINR(val),
                      name === "revenue" ? "Collected" : "Billed",
                    ]}
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #D4D8D1",
                      borderRadius: "6px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="billed" name="billed" fill="#CFD8D2" radius={[3, 3, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                  <Bar dataKey="revenue" name="revenue" fill="#2D6A4F" radius={[3, 3, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState title="No revenue data" description="Record bills or payments to populate this chart." />
            )}
          </div>
          <div className="px-4 py-2.5 border-t border-[#EAEDE8] flex items-center gap-4 text-[11.5px] text-[#667069]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#CFD8D2]" /> Billed Invoices
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#2D6A4F]" /> Collected Payments
            </span>
          </div>
        </Card>

        {/* Bed Occupancy Summary */}
        <Card className="xl:col-span-4 flex flex-col">
          <CardHeader
            title="Bed Occupancy"
            subtitle={stats ? `${occupancyRate}% overall utilization` : "Loading wards..."}
            action={
              <Link
                href="/admissions"
                className="text-[12px] font-medium text-[#2D6A4F] hover:underline inline-flex items-center gap-1"
              >
                Manage <ArrowRight className="w-3 h-3" />
              </Link>
            }
          />
          <div className="p-4 flex-1 flex flex-col justify-between gap-4">
            {/* Overall Summary Numbers */}
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="p-2 rounded-[5px] bg-[#F7F8F6] border border-[#E6E9E3]">
                <div className="font-data text-[16px] font-semibold text-[#181D1A]">
                  {stats?.totalBeds ?? 0}
                </div>
                <div className="text-[10.5px] text-[#667069]">Total</div>
              </div>
              <div className="p-2 rounded-[5px] bg-[#F8E8E7] border border-[#EBD1CE]">
                <div className="font-data text-[16px] font-semibold text-[#96322D]">
                  {stats?.occupiedBeds ?? 0}
                </div>
                <div className="text-[10.5px] text-[#8A3B37]">Occupied</div>
              </div>
              <div className="p-2 rounded-[5px] bg-[#E7F2EC] border border-[#CEE1D6]">
                <div className="font-data text-[16px] font-semibold text-[#225C41]">
                  {stats?.availableBeds ?? 0}
                </div>
                <div className="text-[10.5px] text-[#2B6348]">Available</div>
              </div>
              <div className="p-2 rounded-[5px] bg-[#F9F0DF] border border-[#ECDCBE]">
                <div className="font-data text-[16px] font-semibold text-[#8A5A10]">
                  {stats?.maintenanceBeds ?? 0}
                </div>
                <div className="text-[10.5px] text-[#8A5A10]">Maint.</div>
              </div>
            </div>

            {/* Ward-by-Ward Bars */}
            <div className="space-y-3">
              {(data?.wards || []).map((w) => {
                const total = Number(w.total_beds || 0);
                const occ = Number(w.occupied_beds || 0);
                const maint = Number(w.maintenance_beds || 0);
                const occPct = total > 0 ? (occ / total) * 100 : 0;
                const maintPct = total > 0 ? (maint / total) * 100 : 0;
                return (
                  <div key={w.id}>
                    <div className="flex items-center justify-between text-[12px] mb-1">
                      <span className="font-medium text-[#181D1A] truncate">{w.name}</span>
                      <span className="font-data text-[11.5px] text-[#667069] shrink-0">
                        {occ}/{total} occupied
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-[3px] bg-[#E7F2EC] overflow-hidden flex">
                      <div
                        className="h-full bg-[#9E3530]/80"
                        style={{ width: `${occPct}%` }}
                        title={`${occ} occupied`}
                      />
                      <div
                        className="h-full bg-[#C48C2E]"
                        style={{ width: `${maintPct}%` }}
                        title={`${maint} maintenance`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      </div>

      {/* Bottom Tables Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Today's Appointments Table */}
        <Card className="xl:col-span-7 overflow-hidden">
          <CardHeader
            title="Today's Appointments"
            subtitle="Scheduled outpatient consultations and procedures"
            action={
              <Link
                href="/appointments"
                className="text-[12px] font-medium text-[#2D6A4F] hover:underline inline-flex items-center gap-1"
              >
                View schedule <ArrowRight className="w-3 h-3" />
              </Link>
            }
          />
          <div className="overflow-x-auto">
            {data && data.todayAppointmentsList.length > 0 ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F8F6] border-b border-[#E5E8E2] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#667069]">
                    <th className="py-2.5 px-4">Time</th>
                    <th className="py-2.5 px-3">Patient</th>
                    <th className="py-2.5 px-3">ID</th>
                    <th className="py-2.5 px-3">Doctor</th>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEE9] text-[12.5px]">
                  {data.todayAppointmentsList.map((a) => (
                    <tr key={a.id} className="hover:bg-[#FAFBFA]">
                      <td className="py-2.5 px-4 font-data text-[#181D1A] whitespace-nowrap">
                        {a.slot_time}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#181D1A] whitespace-nowrap">
                        {a.patient_name}
                      </td>
                      <td className="py-2.5 px-3 font-data text-[11.5px] text-[#707973] whitespace-nowrap">
                        {a.patient_code}
                      </td>
                      <td className="py-2.5 px-3 text-[#4D5650] whitespace-nowrap">{a.doctor_name}</td>
                      <td className="py-2.5 px-3 text-[#667069] whitespace-nowrap">{a.department_name}</td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <Badge tone={statusTone(a.status)} dot>
                          {a.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <EmptyState
                icon={<CalendarClock className="w-5 h-5" />}
                title="No appointments scheduled today"
                description="Book a new outpatient appointment to see it here."
              />
            )}
          </div>
        </Card>

        {/* Recent Patient Registrations & Activity */}
        <div className="xl:col-span-5 space-y-4">
          <Card className="overflow-hidden">
            <CardHeader
              title="Recent Registrations"
              subtitle="Latest patients added to registry"
              action={
                <Link
                  href="/patients"
                  className="text-[12px] font-medium text-[#2D6A4F] hover:underline inline-flex items-center gap-1"
                >
                  All patients <ArrowRight className="w-3 h-3" />
                </Link>
              }
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F8F6] border-b border-[#E5E8E2] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#667069]">
                    <th className="py-2 px-4">Patient ID</th>
                    <th className="py-2 px-3">Name</th>
                    <th className="py-2 px-3">Group</th>
                    <th className="py-2 px-4 text-right">Registered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEE9] text-[12.5px]">
                  {(data?.recentPatients || []).map((p) => (
                    <tr key={p.id} className="hover:bg-[#FAFBFA]">
                      <td className="py-2 px-4 font-data text-[11.5px] text-[#2D6A4F] font-medium whitespace-nowrap">
                        {p.patient_code}
                      </td>
                      <td className="py-2 px-3 font-medium text-[#181D1A] truncate max-w-[160px]">
                        {p.full_name}
                      </td>
                      <td className="py-2 px-3 font-data text-[11.5px] text-[#667069]">
                        {p.blood_group}
                      </td>
                      <td className="py-2 px-4 text-right font-data text-[11.5px] text-[#667069] whitespace-nowrap">
                        {formatDate(p.registration_date)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader title="Recent Activity" subtitle="Latest operational log entries" />
            <ul className="divide-y divide-[#ECEEE9]">
              {(data?.recentActivity || []).slice(0, 5).map((log) => (
                <li key={log.id} className="px-4 py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[12.5px] text-[#181D1A] leading-snug">{log.description}</p>
                    <p className="text-[11px] text-[#707973] mt-0.5">
                      {log.actor_name || "System"} · <span className="font-data">{log.entity_id}</span>
                    </p>
                  </div>
                  <Badge tone="neutral" className="shrink-0 text-[10.5px]">
                    {log.action}
                  </Badge>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

function KpiCell({
  label,
  value,
  meta,
  icon,
  accent,
  className = "",
}: {
  label: string;
  value: string;
  meta: string;
  icon?: React.ReactNode;
  accent?: "good" | "warn";
  className?: string;
}) {
  return (
    <Card className={`p-3.5 ${className}`}>
      <div className="flex items-center justify-between gap-1 text-[#667069] mb-1.5">
        <span className="text-[11.5px] font-medium truncate">{label}</span>
        {icon && <span className="text-[#858E87] shrink-0">{icon}</span>}
      </div>
      <div
        className={`font-data text-[20px] font-semibold tracking-[-0.02em] leading-none ${
          accent === "good"
            ? "text-[#225C41]"
            : accent === "warn"
            ? "text-[#8A5A10]"
            : "text-[#181D1A]"
        }`}
      >
        {value}
      </div>
      <div className="text-[11px] text-[#707973] mt-1.5 truncate">{meta}</div>
    </Card>
  );
}
