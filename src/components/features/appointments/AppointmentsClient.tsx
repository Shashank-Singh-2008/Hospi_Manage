"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CalendarPlus,
  Search,
  List,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
} from "lucide-react";
import type {
  Appointment,
  AppointmentStatus,
  AppointmentType,
  Department,
  Doctor,
  Patient,
} from "@/types/hms";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
  statusTone,
} from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { APPOINTMENT_SLOTS, formatDate, todayISO } from "@/lib/utils";

const STATUSES: AppointmentStatus[] = [
  "Scheduled",
  "Confirmed",
  "Completed",
  "Cancelled",
  "No-show",
];
const TYPES: AppointmentType[] = [
  "New Consultation",
  "Follow-up",
  "Emergency",
  "Procedure",
  "Health Checkup",
];

export function AppointmentsClient() {
  const sp = useSearchParams();
  const { notify } = useToast();

  const [viewMode, setViewMode] = useState<"table" | "calendar">("table");
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState(sp.get("search") || "");
  const [statusFilter, setStatusFilter] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  // Calendar state
  const [calMonth, setCalMonth] = useState(() => todayISO().slice(0, 7)); // YYYY-MM
  const [selectedDay, setSelectedDay] = useState(todayISO());

  // Booking Modal state
  const [bookOpen, setBookOpen] = useState(sp.get("new") === "1");
  const [patientId, setPatientId] = useState("");
  const [deptId, setDeptId] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [apptDate, setApptDate] = useState(todayISO());
  const [slotTime, setSlotTime] = useState("");
  const [apptType, setApptType] = useState<AppointmentType>("New Consultation");
  const [reason, setReason] = useState("");
  const [notes, setNotes] = useState("");
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Reschedule modal
  const [reschedTarget, setReschedTarget] = useState<Appointment | null>(null);
  const [reschedDate, setReschedDate] = useState(todayISO());
  const [reschedSlot, setReschedSlot] = useState("");
  const [reschedBooked, setReschedBooked] = useState<string[]>([]);

  const loadMetaAndPatients = useCallback(async () => {
    const [mRes, pRes] = await Promise.all([
      fetch("/api/meta"),
      fetch("/api/patients?pageSize=100&sortBy=full_name&sortDir=asc"),
    ]);
    if (mRes.ok) {
      const m = await mRes.json();
      setDepartments(m.departments || []);
      setDoctors(m.doctors || []);
    }
    if (pRes.ok) {
      const p = await pRes.json();
      setPatients(p.patients || []);
    }
  }, []);

  const fetchAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      if (deptFilter) params.set("department_id", deptFilter);
      if (viewMode === "table" && dateFilter) params.set("date", dateFilter);
      if (viewMode === "calendar") params.set("month", calMonth);

      const res = await fetch(`/api/appointments?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setAppointments(d.appointments || []);
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, deptFilter, dateFilter, viewMode, calMonth]);

  useEffect(() => {
    loadMetaAndPatients();
  }, [loadMetaAndPatients]);

  useEffect(() => {
    const q = sp.get("search");
    if (q !== null) {
      setSearch(q);
      setViewMode("table");
    }
    if (sp.get("new") === "1") {
      setFormError("");
      setBookOpen(true);
    }
  }, [sp]);

  useEffect(() => {
    const t = window.setTimeout(fetchAppointments, 180);
    return () => window.clearTimeout(t);
  }, [fetchAppointments]);

  // Filter doctors by department
  const filteredDoctors = useMemo(
    () => (deptId ? doctors.filter((d) => String(d.department_id) === deptId) : doctors),
    [doctors, deptId]
  );

  // Check occupied slots for booking modal
  useEffect(() => {
    if (!doctorId || !apptDate) {
      setBookedSlots([]);
      return;
    }
    fetch(`/api/appointments?checkSlots=1&doctor_id=${doctorId}&date=${apptDate}`)
      .then((r) => r.json())
      .then((d) => setBookedSlots(d.bookedSlots || []))
      .catch(() => setBookedSlots([]));
  }, [doctorId, apptDate]);

  // Check occupied slots for reschedule modal
  useEffect(() => {
    if (!reschedTarget || !reschedDate) {
      setReschedBooked([]);
      return;
    }
    fetch(`/api/appointments?checkSlots=1&doctor_id=${reschedTarget.doctor_id}&date=${reschedDate}`)
      .then((r) => r.json())
      .then((d) => {
        const slots: string[] = d.bookedSlots || [];
        // allow keeping current slot if same date
        setReschedBooked(
          reschedDate === reschedTarget.appointment_date
            ? slots.filter((s) => s !== reschedTarget.slot_time)
            : slots
        );
      })
      .catch(() => setReschedBooked([]));
  }, [reschedTarget, reschedDate]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!patientId) return setFormError("Select a registered patient.");
    if (!doctorId) return setFormError("Select a doctor.");
    if (!slotTime) return setFormError("Select an available time slot.");
    if (reason.trim().length < 3) return setFormError("Enter a brief reason for visit.");

    const doc = doctors.find((d) => String(d.id) === doctorId);
    setSaving(true);
    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patient_id: Number(patientId),
          department_id: Number(deptId || doc?.department_id || 0),
          doctor_id: Number(doctorId),
          appointment_date: apptDate,
          slot_time: slotTime,
          appointment_type: apptType,
          reason: reason.trim(),
          notes: notes.trim(),
          status: "Scheduled",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Unable to book appointment.");
        return;
      }
      notify(`Appointment ${data.appointment.appointment_code} booked for ${data.appointment.slot_time}`);
      setBookOpen(false);
      setPatientId("");
      setSlotTime("");
      setReason("");
      setNotes("");
      fetchAppointments();
    } catch {
      setFormError("Network error while booking appointment.");
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id: number, status: AppointmentStatus) => {
    try {
      const res = await fetch(`/api/appointments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Failed to update status", "error");
        return;
      }
      notify(`Status updated to ${status}`);
      fetchAppointments();
    } catch {
      notify("Network error", "error");
    }
  };

  const handleReschedule = async () => {
    if (!reschedTarget || !reschedSlot) return;
    setSaving(true);
    try {
      const nextStatus =
        reschedTarget.status === "Cancelled" || reschedTarget.status === "No-show"
          ? "Scheduled"
          : reschedTarget.status;
      const res = await fetch(`/api/appointments/${reschedTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appointment_date: reschedDate,
          slot_time: reschedSlot,
          status: nextStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Unable to reschedule", "error");
        return;
      }
      notify(`Rescheduled ${reschedTarget.appointment_code} to ${formatDate(reschedDate)} ${reschedSlot}`);
      setReschedTarget(null);
      fetchAppointments();
    } finally {
      setSaving(false);
    }
  };

  // Calendar grid helper
  const calendarDays = useMemo(() => {
    const [y, m] = calMonth.split("-").map(Number);
    const first = new Date(y, m - 1, 1);
    const startWeekday = first.getDay();
    const totalDays = new Date(y, m, 0).getDate();
    const cells: { date: string | null; day: number | null; count: number }[] = [];
    for (let i = 0; i < startWeekday; i++) cells.push({ date: null, day: null, count: 0 });
    for (let d = 1; d <= totalDays; d++) {
      const dateStr = `${calMonth}-${String(d).padStart(2, "0")}`;
      const count = appointments.filter((a) => a.appointment_date === dateStr).length;
      cells.push({ date: dateStr, day: d, count });
    }
    return cells;
  }, [calMonth, appointments]);

  const shiftMonth = (delta: number) => {
    const [y, m] = calMonth.split("-").map(Number);
    const next = new Date(y, m - 1 + delta, 1);
    const nextMonth = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
    setCalMonth(nextMonth);
    const today = todayISO();
    setSelectedDay(today.startsWith(nextMonth) ? today : `${nextMonth}-01`);
  };

  const monthLabel = useMemo(() => {
    const [y, m] = calMonth.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  }, [calMonth]);

  const dayAppointments = useMemo(
    () => appointments.filter((a) => a.appointment_date === selectedDay),
    [appointments, selectedDay]
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Appointments"
        description="Schedule consultations, prevent double-booking, and track daily clinic flow."
        actions={
          <>
            <div className="inline-flex border border-[#D8DCD5] rounded-[6px] overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1.5 px-3 h-8 text-[12px] font-medium cursor-pointer ${
                  viewMode === "table"
                    ? "bg-[#E8F0EB] text-[#225C41]"
                    : "text-[#525B55] hover:bg-[#F3F5F1]"
                }`}
              >
                <List className="w-3.5 h-3.5" /> Table
              </button>
              <button
                type="button"
                onClick={() => setViewMode("calendar")}
                className={`inline-flex items-center gap-1.5 px-3 h-8 text-[12px] font-medium cursor-pointer ${
                  viewMode === "calendar"
                    ? "bg-[#E8F0EB] text-[#225C41]"
                    : "text-[#525B55] hover:bg-[#F3F5F1]"
                }`}
              >
                <CalendarIcon className="w-3.5 h-3.5" /> Calendar
              </button>
            </div>
            <Button variant="primary" size="sm" onClick={() => setBookOpen(true)}>
              <CalendarPlus className="w-3.5 h-3.5" />
              Book Appointment
            </Button>
          </>
        }
      />

      {viewMode === "table" ? (
        <Card className="overflow-hidden">
          <div className="p-3.5 border-b border-[#EAEDE8] flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-[#7D8680] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                id="appointments-search"
                name="appointments_search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search patient, doctor, reason..."
                className="pl-8 h-8 text-[12.5px]"
              />
            </div>
            <Select
              id="appointments-dept-filter"
              name="department_id"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="w-auto min-w-[172px] h-8 text-[12.5px]"
              aria-label="Filter by department"
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name}
                </option>
              ))}
            </Select>
            <Select
              id="appointments-status-filter"
              name="status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-auto min-w-[148px] h-8 text-[12.5px]"
              aria-label="Filter by status"
            >
              <option value="">All Statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
            <Input
              id="appointments-date-filter"
              name="appointment_date"
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-38 h-8 text-[12.5px]"
              aria-label="Filter by date"
            />
            {dateFilter && (
              <Button variant="ghost" size="sm" onClick={() => setDateFilter("")}>
                Clear date
              </Button>
            )}
          </div>

          <div className="overflow-x-auto">
            {appointments.length === 0 && !loading ? (
              <EmptyState
                icon={<Clock className="w-5 h-5" />}
                title="No appointments found"
                description="Try clearing filters or schedule a new appointment."
              />
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F8F6] border-b border-[#E5E8E2] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#667069]">
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-3">Date & Slot</th>
                    <th className="py-2.5 px-3">Patient</th>
                    <th className="py-2.5 px-3">Doctor & Dept</th>
                    <th className="py-2.5 px-3">Type / Reason</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEE9] text-[12.5px]">
                  {appointments.map((a) => (
                    <tr key={a.id} className="hover:bg-[#FAFBFA]">
                      <td className="py-2.5 px-4 font-data text-[12px] text-[#2D6A4F] font-medium whitespace-nowrap">
                        {a.appointment_code}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-data text-[#181D1A]">{formatDate(a.appointment_date)}</div>
                        <div className="font-data text-[11.5px] text-[#707973]">{a.slot_time}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-medium text-[#181D1A]">{a.patient_name}</div>
                        <div className="font-data text-[11px] text-[#707973]">{a.patient_code}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="text-[#181D1A]">{a.doctor_name}</div>
                        <div className="text-[11.5px] text-[#707973]">{a.department_name}</div>
                      </td>
                      <td className="py-2.5 px-3 max-w-[220px]">
                        <div className="text-[11.5px] font-medium text-[#4D5650]">{a.appointment_type}</div>
                        <div className="text-[12px] text-[#707973] truncate">{a.reason}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <Select
                          value={a.status}
                          onChange={(e) => updateStatus(a.id, e.target.value as AppointmentStatus)}
                          aria-label={`Change status for ${a.appointment_code}`}
                          className="h-7 text-[11.5px] w-28 px-2"
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {!["Completed", "Cancelled"].includes(a.status) && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setReschedTarget(a);
                                setReschedDate(a.appointment_date);
                                setReschedSlot(a.slot_time);
                              }}
                            >
                              Reschedule
                            </Button>
                          )}
                          {a.status !== "Cancelled" && a.status !== "Completed" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-[#9E3530] hover:bg-[#F8E8E7]"
                              onClick={() => updateStatus(a.id, "Cancelled")}
                            >
                              Cancel
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <Card className="xl:col-span-8 p-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[15px] font-semibold text-[#181D1A]">{monthLabel}</h3>
              <div className="inline-flex items-center gap-1">
                <Button size="sm" variant="secondary" onClick={() => shiftMonth(-1)}>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setCalMonth(todayISO().slice(0, 7));
                    setSelectedDay(todayISO());
                  }}
                >
                  Today
                </Button>
                <Button size="sm" variant="secondary" onClick={() => shiftMonth(1)}>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-[0.05em] text-[#707973] mb-1.5">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((cell, idx) =>
                cell.date ? (
                  <button
                    key={cell.date}
                    type="button"
                    onClick={() => setSelectedDay(cell.date!)}
                    className={`h-[72px] p-1.5 rounded-[5px] border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                      selectedDay === cell.date
                        ? "border-[#2D6A4F] bg-[#E8F0EB]"
                        : cell.date === todayISO()
                        ? "border-[#A9C4B5] bg-[#F4F8F5]"
                        : "border-[#E6E9E3] bg-white hover:bg-[#F7F8F6]"
                    }`}
                  >
                    <span className="font-data text-[12px] font-medium text-[#181D1A]">
                      {cell.day}
                    </span>
                    {cell.count > 0 && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-[3px] bg-[#2D6A4F] text-white font-data text-[10.5px] font-medium w-fit">
                        {cell.count} appt{cell.count > 1 ? "s" : ""}
                      </span>
                    )}
                  </button>
                ) : (
                  <div key={`empty-${idx}`} className="h-[72px] bg-[#F4F5F2] rounded-[5px]" />
                )
              )}
            </div>
          </Card>

          <Card className="xl:col-span-4 flex flex-col">
            <div className="px-4 py-3 border-b border-[#EAEDE8] flex items-center justify-between">
              <div>
                <h3 className="text-[13.5px] font-semibold text-[#181D1A]">
                  {formatDate(selectedDay)}
                </h3>
                <p className="text-[11.5px] text-[#707973]">
                  {dayAppointments.length} scheduled appointment{dayAppointments.length === 1 ? "" : "s"}
                </p>
              </div>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setApptDate(selectedDay);
                  setBookOpen(true);
                }}
              >
                + Add
              </Button>
            </div>
            <div className="p-3 divide-y divide-[#ECEEE9] flex-1 overflow-y-auto max-h-[460px]">
              {dayAppointments.length === 0 ? (
                <p className="py-10 text-center text-[12.5px] text-[#707973]">
                  No appointments on this date.
                </p>
              ) : (
                dayAppointments.map((a) => (
                  <div key={a.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-data text-[12px] font-semibold text-[#2D6A4F]">
                        {a.slot_time}
                      </span>
                      <Badge tone={statusTone(a.status)} dot>
                        {a.status}
                      </Badge>
                    </div>
                    <div className="text-[13px] font-medium text-[#181D1A]">{a.patient_name}</div>
                    <div className="text-[11.5px] text-[#667069]">
                      {a.doctor_name} · {a.department_name}
                    </div>
                    <div className="text-[11.5px] text-[#707973]">{a.reason}</div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Book Appointment Modal */}
      <Modal
        open={bookOpen}
        onClose={() => setBookOpen(false)}
        title="Book Appointment"
        subtitle="Real-time slot conflict checks prevent double booking."
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setBookOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} onClick={handleBook}>
              Confirm Booking
            </Button>
          </>
        }
      >
        <form onSubmit={handleBook} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {formError && (
            <div className="sm:col-span-2 px-3 py-2 rounded-[5px] bg-[#F8E8E7] border border-[#E8C5C2] text-[#8A2C27] text-[12.5px]">
              {formError}
            </div>
          )}

          <Field label="Select Patient" required className="sm:col-span-2">
            <Select value={patientId} onChange={(e) => setPatientId(e.target.value)} required>
              <option value="">Choose registered patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.full_name} ({p.patient_code}) — {p.phone}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Department" hint="Optional — narrows doctor list">
            <Select
              value={deptId}
              onChange={(e) => {
                setDeptId(e.target.value);
                setDoctorId("");
                setSlotTime("");
              }}
            >
              <option value="">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Doctor" required>
            <Select
              value={doctorId}
              onChange={(e) => {
                setDoctorId(e.target.value);
                setSlotTime("");
              }}
              required
            >
              <option value="">Select doctor...</option>
              {filteredDoctors.map((d) => (
                <option key={d.id} value={String(d.id)} disabled={d.status === "On Leave"}>
                  {d.name} ({d.department_name}){d.status === "On Leave" ? " — On Leave" : ""}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Appointment Date" required>
            <Input
              type="date"
              value={apptDate}
              onChange={(e) => {
                setApptDate(e.target.value);
                setSlotTime("");
              }}
              required
            />
          </Field>

          <Field label="Appointment Type" required>
            <Select
              value={apptType}
              onChange={(e) => setApptType(e.target.value as AppointmentType)}
            >
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>

          <Field
            label="Available Time Slot"
            required
            className="sm:col-span-2"
            hint={doctorId ? "Strikethrough slots are already booked." : "Select a doctor first to view availability."}
          >
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {APPOINTMENT_SLOTS.map((slot) => {
                const taken = bookedSlots.includes(slot);
                const selected = slotTime === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={!doctorId || taken}
                    onClick={() => setSlotTime(slot)}
                    className={`px-2.5 h-8 rounded-[5px] border font-data text-[12px] transition-colors ${
                      taken
                        ? "bg-[#F3F4F1] border-[#E1E4DE] text-[#9BA39D] line-through cursor-not-allowed"
                        : selected
                        ? "bg-[#2D6A4F] border-[#2D6A4F] text-white cursor-pointer"
                        : "bg-white border-[#D4D8D1] text-[#181D1A] hover:border-[#2D6A4F] cursor-pointer disabled:opacity-45"
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Reason for Visit" required className="sm:col-span-2">
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Follow-up blood pressure check and ECG review"
              required
            />
          </Field>

          <Field label="Notes" className="sm:col-span-2">
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional preparation or triage notes"
              className="min-h-[54px]"
            />
          </Field>
        </form>
      </Modal>

      {/* Reschedule Modal */}
      <Modal
        open={Boolean(reschedTarget)}
        onClose={() => setReschedTarget(null)}
        title={`Reschedule ${reschedTarget?.appointment_code || ""}`}
        subtitle={
          reschedTarget ? `${reschedTarget.patient_name} with ${reschedTarget.doctor_name}` : undefined
        }
        maxWidth="max-w-lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setReschedTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} disabled={!reschedSlot} onClick={handleReschedule}>
              Save Schedule
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="New Date" required>
            <Input
              type="date"
              value={reschedDate}
              onChange={(e) => {
                setReschedDate(e.target.value);
                setReschedSlot("");
              }}
            />
          </Field>
          <Field label="New Time Slot" required>
            <div className="flex flex-wrap gap-1.5">
              {APPOINTMENT_SLOTS.map((slot) => {
                const taken = reschedBooked.includes(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    disabled={taken}
                    onClick={() => setReschedSlot(slot)}
                    className={`px-2.5 h-8 rounded-[5px] border font-data text-[12px] ${
                      taken
                        ? "bg-[#F3F4F1] text-[#9BA39D] line-through cursor-not-allowed border-[#E1E4DE]"
                        : reschedSlot === slot
                        ? "bg-[#2D6A4F] text-white border-[#2D6A4F] cursor-pointer"
                        : "bg-white border-[#D4D8D1] text-[#181D1A] hover:border-[#2D6A4F] cursor-pointer"
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </Field>
        </div>
      </Modal>
    </div>
  );
}
