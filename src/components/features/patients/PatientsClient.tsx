"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  UserPlus,
  Search,
  Eye,
  Pencil,
  Trash2,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Users,
  Download,
} from "lucide-react";
import type { Admission, Appointment, Bill, BloodGroup, Gender, Patient } from "@/types/hms";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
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
import {
  BLOOD_GROUPS,
  calculateAge,
  downloadCSV,
  formatDate,
  formatINR,
  todayISO,
} from "@/lib/utils";

interface PatientFormState {
  full_name: string;
  dob: string;
  gender: Gender;
  blood_group: BloodGroup;
  phone: string;
  email: string;
  address: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  registration_date: string;
  notes: string;
}

const EMPTY_FORM: PatientFormState = {
  full_name: "",
  dob: "1990-01-01",
  gender: "Male",
  blood_group: "O+",
  phone: "",
  email: "",
  address: "",
  emergency_contact_name: "",
  emergency_contact_phone: "",
  registration_date: todayISO(),
  notes: "",
};

export function PatientsClient() {
  const sp = useSearchParams();
  const { notify } = useToast();

  const [patients, setPatients] = useState<Patient[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState(sp.get("search") || "");
  const [genderFilter, setGenderFilter] = useState("");
  const [bloodFilter, setBloodFilter] = useState("");
  const [sortBy, setSortBy] = useState("registration_date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const [modalOpen, setModalOpen] = useState(sp.get("new") === "1");
  const [editing, setEditing] = useState<Patient | null>(null);
  const [form, setForm] = useState<PatientFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [detailPatient, setDetailPatient] = useState<Patient | null>(null);
  const [detailData, setDetailData] = useState<{
    appointments: Appointment[];
    admissions: Admission[];
    bills: Bill[];
  } | null>(null);
  const [detailTab, setDetailTab] = useState<"info" | "appointments" | "admissions" | "bills">("info");

  const [deleteTarget, setDeleteTarget] = useState<Patient | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Sync URL query param changes (e.g. clicking Global Search or Quick Actions while on /patients)
  useEffect(() => {
    const q = sp.get("search");
    if (q !== null) {
      setSearch(q);
      setPage(1);
    }
    if (sp.get("new") === "1") {
      setEditing(null);
      setForm({ ...EMPTY_FORM, registration_date: todayISO() });
      setFormError("");
      setModalOpen(true);
    }
  }, [sp]);

  const fetchPatients = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "10",
        sortBy,
        sortDir,
      });
      if (search.trim()) params.set("search", search.trim());
      if (genderFilter) params.set("gender", genderFilter);
      if (bloodFilter) params.set("blood_group", bloodFilter);

      const res = await fetch(`/api/patients?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setPatients(data.patients || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
    } catch {
      notify("Failed to load patient records", "error");
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, sortDir, search, genderFilter, bloodFilter, notify]);

  useEffect(() => {
    const timer = window.setTimeout(fetchPatients, 180);
    return () => window.clearTimeout(timer);
  }, [fetchPatients]);

  const toggleSort = (col: string) => {
    if (sortBy === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortBy(col);
      setSortDir("asc");
    }
    setPage(1);
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, registration_date: todayISO() });
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (p: Patient) => {
    setEditing(p);
    setForm({
      full_name: p.full_name,
      dob: p.dob,
      gender: p.gender,
      blood_group: p.blood_group,
      phone: p.phone,
      email: p.email || "",
      address: p.address,
      emergency_contact_name: p.emergency_contact_name,
      emergency_contact_phone: p.emergency_contact_phone,
      registration_date: p.registration_date,
      notes: p.notes || "",
    });
    setFormError("");
    setModalOpen(true);
  };

  const openDetails = async (p: Patient) => {
    setDetailPatient(p);
    setDetailTab("info");
    setDetailData(null);
    try {
      const res = await fetch(`/api/patients/${p.id}`);
      if (res.ok) {
        const d = await res.json();
        setDetailData({
          appointments: d.appointments || [],
          admissions: d.admissions || [],
          bills: d.bills || [],
        });
      }
    } catch {
      notify("Could not load patient history", "error");
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (form.full_name.trim().length < 2) return setFormError("Full name is required.");
    if (!form.dob) return setFormError("Date of birth is required.");
    if (form.phone.trim().replace(/\D/g, "").length < 10)
      return setFormError("Enter a valid 10-digit phone number.");
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email))
      return setFormError("Enter a valid email address.");
    if (form.address.trim().length < 4) return setFormError("Address is required.");
    if (!form.emergency_contact_name.trim())
      return setFormError("Emergency contact name is required.");
    if (form.emergency_contact_phone.trim().replace(/\D/g, "").length < 10)
      return setFormError("Enter a valid emergency contact phone number.");

    setSaving(true);
    try {
      const url = editing ? `/api/patients/${editing.id}` : "/api/patients";
      const method = editing ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Unable to save patient record.");
        return;
      }
      notify(
        editing
          ? `Updated ${data.patient.full_name}`
          : `Registered ${data.patient.full_name} (${data.patient.patient_code})`
      );
      setModalOpen(false);
      fetchPatients();
    } catch {
      setFormError("Network error while saving patient.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/patients/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Could not delete patient", "error");
        return;
      }
      notify(`Deleted record ${deleteTarget.patient_code}`, "info");
      setDeleteTarget(null);
      fetchPatients();
    } catch {
      notify("Network error while deleting", "error");
    } finally {
      setDeleting(false);
    }
  };

  const exportCSV = () => {
    downloadCSV(
      `carewell-patients-${todayISO()}.csv`,
      ["Patient ID", "Full Name", "Gender", "Age", "Blood Group", "Phone", "Email", "Emergency Contact", "Registered"],
      patients.map((p) => [
        p.patient_code,
        p.full_name,
        p.gender,
        calculateAge(p.dob),
        p.blood_group,
        p.phone,
        p.email || "",
        `${p.emergency_contact_name} (${p.emergency_contact_phone})`,
        p.registration_date,
      ])
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Patient Registry"
        description={`${total} registered patient${total === 1 ? "" : "s"} in the database.`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={exportCSV} disabled={patients.length === 0}>
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </Button>
            <Button variant="primary" size="sm" onClick={openCreate}>
              <UserPlus className="w-3.5 h-3.5" />
              Register Patient
            </Button>
          </>
        }
      />

      <Card className="overflow-hidden">
        {/* Toolbar */}
        <div className="p-3.5 border-b border-[#EAEDE8] flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#7D8680] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              id="patients-search"
              name="patients_search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, ID, phone, email..."
              className="pl-8 h-8 text-[12.5px]"
            />
          </div>
          <Select
            id="patients-gender-filter"
            name="gender"
            value={genderFilter}
            onChange={(e) => {
              setGenderFilter(e.target.value);
              setPage(1);
            }}
            className="w-auto min-w-[138px] h-8 text-[12.5px]"
            aria-label="Filter by gender"
          >
            <option value="">All Genders</option>
            <option value="Male">Male</option>
            <option value="Female">Female</option>
            <option value="Other">Other</option>
          </Select>
          <Select
            id="patients-blood-filter"
            name="blood_group"
            value={bloodFilter}
            onChange={(e) => {
              setBloodFilter(e.target.value);
              setPage(1);
            }}
            className="w-auto min-w-[144px] h-8 text-[12.5px]"
            aria-label="Filter by blood group"
          >
            <option value="">Blood Group</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </Select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {patients.length === 0 && !loading ? (
            <EmptyState
              icon={<Users className="w-5 h-5" />}
              title="No matching patients found"
              description="Adjust your filters or register a new patient record."
              action={
                <Button variant="primary" size="sm" onClick={openCreate}>
                  Register Patient
                </Button>
              }
            />
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F8F6] border-b border-[#E5E8E2] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#667069]">
                  <th className="py-2.5 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort("patient_code")}
                      className="inline-flex items-center gap-1 hover:text-[#181D1A] cursor-pointer"
                    >
                      Patient ID <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("full_name")}
                      className="inline-flex items-center gap-1 hover:text-[#181D1A] cursor-pointer"
                    >
                      Patient Name <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-3">Gender</th>
                  <th className="py-2.5 px-3">Age</th>
                  <th className="py-2.5 px-3">Blood</th>
                  <th className="py-2.5 px-3">Contact Number</th>
                  <th className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort("registration_date")}
                      className="inline-flex items-center gap-1 hover:text-[#181D1A] cursor-pointer"
                    >
                      Registered <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEE9] text-[12.5px]">
                {patients.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAFBFA]">
                    <td className="py-2.5 px-4 font-data text-[12px] font-medium text-[#2D6A4F] whitespace-nowrap">
                      {p.patient_code}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-medium text-[#181D1A]">{p.full_name}</div>
                      {p.email && <div className="text-[11px] text-[#707973]">{p.email}</div>}
                    </td>
                    <td className="py-2.5 px-3 text-[#4D5650] whitespace-nowrap">{p.gender}</td>
                    <td className="py-2.5 px-3 font-data text-[#4D5650] whitespace-nowrap">
                      {calculateAge(p.dob)} yrs
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <Badge tone="neutral" className="font-data text-[11px]">
                        {p.blood_group}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3 font-data text-[#4D5650] whitespace-nowrap">
                      {p.phone}
                    </td>
                    <td className="py-2.5 px-3 font-data text-[12px] text-[#667069] whitespace-nowrap">
                      {formatDate(p.registration_date)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openDetails(p)}
                          title="View patient details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEdit(p)}
                          title="Edit patient"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setDeleteTarget(p)}
                          className="text-[#9E3530] hover:bg-[#F8E8E7]"
                          title="Delete patient"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        <div className="px-4 py-2.5 border-t border-[#EAEDE8] flex items-center justify-between text-[12px] text-[#667069]">
          <span>
            Page <span className="font-data font-medium text-[#181D1A]">{page}</span> of{" "}
            <span className="font-data font-medium text-[#181D1A]">{totalPages}</span> ({total}{" "}
            records)
          </span>
          <div className="inline-flex items-center gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Register / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Patient — ${editing.patient_code}` : "Register New Patient"}
        subtitle={
          editing
            ? "Update demographic or contact details."
            : "A unique Patient ID (PT-XXXX) will be generated automatically."
        }
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} onClick={handleSave}>
              {editing ? "Save Changes" : "Register Patient"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {formError && (
            <div className="sm:col-span-2 px-3 py-2 rounded-[5px] bg-[#F8E8E7] border border-[#E8C5C2] text-[#8A2C27] text-[12.5px]">
              {formError}
            </div>
          )}

          <Field label="Patient ID" hint={editing ? undefined : "Auto-assigned on save"}>
            <Input
              value={editing ? editing.patient_code : "AUTO (PT-XXXX)"}
              disabled
              className="font-data"
            />
          </Field>

          <Field label="Registration Date" required>
            <Input
              type="date"
              value={form.registration_date}
              onChange={(e) => setForm({ ...form, registration_date: e.target.value })}
              disabled={Boolean(editing)}
              required
            />
          </Field>

          <Field label="Full Name" required className="sm:col-span-2">
            <Input
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              placeholder="e.g., Ramesh Kumar Gupta"
              required
            />
          </Field>

          <Field label="Date of Birth" required>
            <Input
              type="date"
              value={form.dob}
              max={todayISO()}
              onChange={(e) => setForm({ ...form, dob: e.target.value })}
              required
            />
          </Field>

          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Gender" required>
              <Select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as Gender })}
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </Select>
            </Field>
            <Field label="Blood Group" required>
              <Select
                value={form.blood_group}
                onChange={(e) => setForm({ ...form, blood_group: e.target.value as BloodGroup })}
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Phone Number" required>
            <Input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="e.g., 9839012345"
              required
            />
          </Field>

          <Field label="Email Address">
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="patient@example.in"
            />
          </Field>

          <Field label="Residential Address" required className="sm:col-span-2">
            <Textarea
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              placeholder="Street, area, city, PIN code"
              className="min-h-[58px]"
              required
            />
          </Field>

          <Field label="Emergency Contact Name" required>
            <Input
              value={form.emergency_contact_name}
              onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })}
              placeholder="Relative / guardian name"
              required
            />
          </Field>

          <Field label="Emergency Contact Phone" required>
            <Input
              value={form.emergency_contact_phone}
              onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })}
              placeholder="10-digit mobile number"
              required
            />
          </Field>

          <Field label="Clinical Notes / Allergies" className="sm:col-span-2">
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Known allergies, chronic conditions, special instructions"
              className="min-h-[58px]"
            />
          </Field>
        </form>
      </Modal>

      {/* Patient Detail Drawer/Modal */}
      <Modal
        open={Boolean(detailPatient)}
        onClose={() => setDetailPatient(null)}
        title={detailPatient?.full_name || "Patient Record"}
        subtitle={
          detailPatient
            ? `${detailPatient.patient_code} · ${detailPatient.gender}, ${calculateAge(
                detailPatient.dob
              )} yrs · Blood ${detailPatient.blood_group}`
            : undefined
        }
        maxWidth="max-w-2xl"
        footer={
          detailPatient && (
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  const p = detailPatient;
                  setDetailPatient(null);
                  openEdit(p);
                }}
              >
                <Pencil className="w-3.5 h-3.5" /> Edit Details
              </Button>
              <Button variant="primary" onClick={() => setDetailPatient(null)}>
                Close
              </Button>
            </>
          )
        }
      >
        {detailPatient && (
          <div className="space-y-4">
            <div className="flex border-b border-[#E5E8E2] gap-4">
              {(
                [
                  ["info", "Demographics"],
                  ["appointments", `Appointments (${detailData?.appointments.length ?? 0})`],
                  ["admissions", `Admissions (${detailData?.admissions.length ?? 0})`],
                  ["bills", `Bills (${detailData?.bills.length ?? 0})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDetailTab(key)}
                  className={`pb-2 text-[12.5px] font-medium border-b-2 transition-colors cursor-pointer ${
                    detailTab === key
                      ? "border-[#2D6A4F] text-[#2D6A4F]"
                      : "border-transparent text-[#667069] hover:text-[#181D1A]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {detailTab === "info" && (
              <div className="grid grid-cols-2 gap-3 text-[12.5px]">
                <InfoRow label="Phone" value={detailPatient.phone} mono />
                <InfoRow label="Email" value={detailPatient.email || "—"} />
                <InfoRow label="Date of Birth" value={formatDate(detailPatient.dob)} mono />
                <InfoRow label="Registered On" value={formatDate(detailPatient.registration_date)} mono />
                <InfoRow label="Emergency Contact" value={detailPatient.emergency_contact_name} />
                <InfoRow label="Emergency Phone" value={detailPatient.emergency_contact_phone} mono />
                <div className="col-span-2">
                  <InfoRow label="Address" value={detailPatient.address} />
                </div>
                <div className="col-span-2">
                  <InfoRow label="Clinical Notes" value={detailPatient.notes || "No notes recorded."} />
                </div>
              </div>
            )}

            {detailTab === "appointments" && (
              <div className="divide-y divide-[#ECEEE9]">
                {detailData?.appointments.length ? (
                  detailData.appointments.map((a) => (
                    <div key={a.id} className="py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
                      <div>
                        <div className="font-medium text-[#181D1A]">
                          {a.doctor_name} <span className="text-[#707973]">· {a.department_name}</span>
                        </div>
                        <div className="text-[11.5px] text-[#667069]">
                          <span className="font-data">{formatDate(a.appointment_date)} {a.slot_time}</span> — {a.reason}
                        </div>
                      </div>
                      <Badge tone={statusTone(a.status)}>{a.status}</Badge>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-[12.5px] text-[#707973]">No appointments recorded.</p>
                )}
              </div>
            )}

            {detailTab === "admissions" && (
              <div className="divide-y divide-[#ECEEE9]">
                {detailData?.admissions.length ? (
                  detailData.admissions.map((adm) => (
                    <div key={adm.id} className="py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
                      <div>
                        <div className="font-medium text-[#181D1A]">
                          <span className="font-data text-[#2D6A4F]">{adm.admission_code}</span> · {adm.ward_name} ({adm.bed_number})
                        </div>
                        <div className="text-[11.5px] text-[#667069]">
                          {formatDate(adm.admission_date)} · {adm.diagnosis}
                        </div>
                      </div>
                      <Badge tone={statusTone(adm.status)}>{adm.status}</Badge>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-[12.5px] text-[#707973]">No admission history.</p>
                )}
              </div>
            )}

            {detailTab === "bills" && (
              <div className="divide-y divide-[#ECEEE9]">
                {detailData?.bills.length ? (
                  detailData.bills.map((b) => (
                    <div key={b.id} className="py-2.5 flex items-center justify-between gap-2 text-[12.5px]">
                      <div>
                        <div className="font-medium text-[#181D1A] font-data">{b.invoice_number}</div>
                        <div className="text-[11.5px] text-[#667069]">
                          {formatDate(b.bill_date)} · Total {formatINR(b.total_amount)} · Balance {formatINR(b.balance_amount)}
                        </div>
                      </div>
                      <Badge tone={statusTone(b.status)}>{b.status}</Badge>
                    </div>
                  ))
                ) : (
                  <p className="py-6 text-center text-[12.5px] text-[#707973]">No invoices generated yet.</p>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Patient Record"
        description={`Are you sure you want to permanently delete ${deleteTarget?.full_name} (${deleteTarget?.patient_code})? Associated appointments and invoices will also be removed. Note: Only Administrators can delete records.`}
        confirmLabel="Delete Patient"
        loading={deleting}
      />
    </div>
  );
}

function InfoRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="p-2.5 rounded-[5px] bg-[#F7F8F6] border border-[#E7EAE4]">
      <div className="text-[10.5px] uppercase tracking-[0.05em] text-[#707973] font-medium">
        {label}
      </div>
      <div className={`text-[12.5px] text-[#181D1A] mt-0.5 ${mono ? "font-data" : ""}`}>{value}</div>
    </div>
  );
}
