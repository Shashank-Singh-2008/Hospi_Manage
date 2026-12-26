"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  BedDouble,
  Grid2x2,
  List,
  ArrowRightLeft,
  LogOut,
  Wrench,
  Plus,
} from "lucide-react";
import type {
  Admission,
  AdmissionType,
  Bed,
  Department,
  Doctor,
  Patient,
  Ward,
} from "@/types/hms";
import {
  Badge,
  Button,
  Card,
  CardHeader,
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
import { formatDate, formatINR, todayISO } from "@/lib/utils";

export function AdmissionsClient() {
  const sp = useSearchParams();
  const { notify } = useToast();

  const [tab, setTab] = useState<"beds" | "active" | "history">("beds");
  const [bedLayout, setBedLayout] = useState<"grid" | "table">("grid");
  const [wards, setWards] = useState<Ward[]>([]);
  const [beds, setBeds] = useState<Bed[]>([]);
  const [admissions, setAdmissions] = useState<Admission[]>([]);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [wardFilter, setWardFilter] = useState("");
  const [search, setSearch] = useState(sp.get("search") || "");

  // Admit modal
  const [admitOpen, setAdmitOpen] = useState(sp.get("new") === "1");
  const [patientId, setPatientId] = useState("");
  const [deptId, setDeptId] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [admWardId, setAdmWardId] = useState("");
  const [bedId, setBedId] = useState("");
  const [admDate, setAdmDate] = useState(todayISO());
  const [expDischarge, setExpDischarge] = useState("");
  const [admType, setAdmType] = useState<AdmissionType>("Elective");
  const [diagnosis, setDiagnosis] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Selected bed popover/modal
  const [selectedBed, setSelectedBed] = useState<Bed | null>(null);

  // Transfer / Discharge modals
  const [transferTarget, setTransferTarget] = useState<Admission | null>(null);
  const [newBedId, setNewBedId] = useState("");
  const [dischargeTarget, setDischargeTarget] = useState<Admission | null>(null);
  const [dischargeDate, setDischargeDate] = useState(todayISO());
  const [dischargeNotes, setDischargeNotes] = useState("");

  const loadAll = useCallback(async () => {
    const [mRes, bRes, aRes, pRes] = await Promise.all([
      fetch("/api/meta", { cache: "no-store" }),
      fetch("/api/beds", { cache: "no-store" }),
      fetch("/api/admissions", { cache: "no-store" }),
      fetch("/api/patients?pageSize=100&sortBy=full_name&sortDir=asc", { cache: "no-store" }),
    ]);
    if (mRes.ok) {
      const m = await mRes.json();
      setWards(m.wards || []);
      setDoctors(m.doctors || []);
      setDepartments(m.departments || []);
    }
    if (bRes.ok) {
      const b = await bRes.json();
      setBeds(b.beds || []);
    }
    if (aRes.ok) {
      const a = await aRes.json();
      setAdmissions(a.admissions || []);
    }
    if (pRes.ok) {
      const p = await pRes.json();
      setPatients(p.patients || []);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const q = sp.get("search");
    if (q !== null) {
      setSearch(q);
      setTab("active");
    }
    if (sp.get("new") === "1") {
      setFormError("");
      setAdmitOpen(true);
    }
  }, [sp]);

  const availableBeds = useMemo(
    () =>
      beds.filter(
        (b) => b.status === "Available" && (!admWardId || String(b.ward_id) === admWardId)
      ),
    [beds, admWardId]
  );

  const allAvailableBeds = useMemo(() => beds.filter((b) => b.status === "Available"), [beds]);

  const activeAdmissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return admissions.filter(
      (a) =>
        a.status === "Admitted" &&
        (!q ||
          a.admission_code.toLowerCase().includes(q) ||
          (a.patient_name || "").toLowerCase().includes(q) ||
          (a.bed_number || "").toLowerCase().includes(q))
    );
  }, [admissions, search]);
  const dischargedAdmissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return admissions.filter(
      (a) =>
        a.status === "Discharged" &&
        (!q ||
          a.admission_code.toLowerCase().includes(q) ||
          (a.patient_name || "").toLowerCase().includes(q) ||
          (a.bed_number || "").toLowerCase().includes(q))
    );
  }, [admissions, search]);

  const visibleBeds = useMemo(
    () => (wardFilter ? beds.filter((b) => String(b.ward_id) === wardFilter) : beds),
    [beds, wardFilter]
  );

  const groupedByWard = useMemo(() => {
    const map = new Map<number, { ward: Ward; beds: Bed[] }>();
    for (const w of wards) {
      if (wardFilter && String(w.id) !== wardFilter) continue;
      map.set(w.id, { ward: w, beds: [] });
    }
    for (const b of visibleBeds) {
      map.get(b.ward_id)?.beds.push(b);
    }
    return Array.from(map.values());
  }, [wards, visibleBeds, wardFilter]);

  const stats = useMemo(() => {
    return beds.reduce(
      (acc, b) => {
        acc.total++;
        if (b.status === "Occupied") acc.occupied++;
        else if (b.status === "Available") acc.available++;
        else acc.maintenance++;
        return acc;
      },
      { total: 0, occupied: 0, available: 0, maintenance: 0 }
    );
  }, [beds]);

  const handleAdmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!patientId) return setFormError("Select a registered patient.");
    if (!doctorId) return setFormError("Select an attending doctor.");
    if (!bedId) return setFormError("Select an available bed.");
    if (diagnosis.trim().length < 3) return setFormError("Enter diagnosis / reason for admission.");

    const doc = doctors.find((d) => String(d.id) === doctorId);
    const chosenBed = beds.find((b) => String(b.id) === bedId);

    setSaving(true);
    try {
      const res = await fetch("/api/admissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patient_id: Number(patientId),
          doctor_id: Number(doctorId),
          department_id: Number(deptId || doc?.department_id || 0),
          ward_id: Number(admWardId || chosenBed?.ward_id || 0),
          bed_id: Number(bedId),
          admission_date: admDate,
          expected_discharge_date: expDischarge,
          admission_type: admType,
          diagnosis: diagnosis.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Admission failed");
        return;
      }
      notify(`Admitted patient (${data.admission.admission_code}) to ${data.admission.bed_number}`);
      setAdmitOpen(false);
      setPatientId("");
      setBedId("");
      setDiagnosis("");
      loadAll();
    } finally {
      setSaving(false);
    }
  };

  const toggleMaintenance = async (bed: Bed) => {
    const nextStatus = bed.status === "Maintenance" ? "Available" : "Maintenance";
    const res = await fetch("/api/beds", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bed_id: bed.id, status: nextStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || "Unable to update bed", "error");
      return;
    }
    notify(`Bed ${bed.bed_number} marked ${nextStatus}`);
    setSelectedBed(null);
    loadAll();
  };

  const handleTransfer = async () => {
    if (!transferTarget || !newBedId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admissions/${transferTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "transfer", new_bed_id: Number(newBedId) }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Transfer failed", "error");
        return;
      }
      notify(`Transferred ${transferTarget.patient_name} to ${data.newBedNumber}`);
      setTransferTarget(null);
      setNewBedId("");
      loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleDischarge = async () => {
    if (!dischargeTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admissions/${dischargeTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "discharge",
          actual_discharge_date: dischargeDate,
          discharge_notes: dischargeNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Discharge failed", "error");
        return;
      }
      notify(`Discharged ${dischargeTarget.patient_name}. Bed ${dischargeTarget.bed_number} is now Available.`);
      setDischargeTarget(null);
      setDischargeNotes("");
      loadAll();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Admissions & Bed Allocation"
        description="Real-time inpatient ward occupancy, transfers, and discharge workflow."
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setAdmWardId("");
              setBedId("");
              setFormError("");
              setAdmitOpen(true);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            Admit Patient
          </Button>
        }
      />

      {/* Occupancy Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <SummaryCard label="Total Beds" value={stats.total} tone="neutral" />
        <SummaryCard label="Available" value={stats.available} tone="good" />
        <SummaryCard label="Occupied" value={stats.occupied} tone="bad" />
        <SummaryCard label="Maintenance" value={stats.maintenance} tone="warn" />
      </div>

      {/* Tabs & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E1E4DE] pb-2">
        <div className="flex items-center gap-4">
          {(
            [
              ["beds", `Bed Allocation (${stats.total})`],
              ["active", `Active Admissions (${activeAdmissions.length})`],
              ["history", `Discharge History (${dischargedAdmissions.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`pb-2 -mb-[9px] text-[13px] font-medium border-b-2 transition-colors cursor-pointer ${
                tab === key
                  ? "border-[#2D6A4F] text-[#2D6A4F]"
                  : "border-transparent text-[#667069] hover:text-[#181D1A]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "beds" && (
          <div className="flex items-center gap-2">
            <Select
              value={wardFilter}
              onChange={(e) => setWardFilter(e.target.value)}
              className="w-44 h-8 text-[12px]"
            >
              <option value="">All Wards</option>
              {wards.map((w) => (
                <option key={w.id} value={String(w.id)}>
                  {w.name}
                </option>
              ))}
            </Select>
            <div className="inline-flex border border-[#D8DCD5] rounded-[5px] overflow-hidden bg-white">
              <button
                type="button"
                onClick={() => setBedLayout("grid")}
                className={`px-2.5 h-8 cursor-pointer ${
                  bedLayout === "grid" ? "bg-[#E8F0EB] text-[#225C41]" : "text-[#667069]"
                }`}
                aria-label="Grid view"
              >
                <Grid2x2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setBedLayout("table")}
                className={`px-2.5 h-8 cursor-pointer ${
                  bedLayout === "table" ? "bg-[#E8F0EB] text-[#225C41]" : "text-[#667069]"
                }`}
                aria-label="Table view"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bed Allocation Tab */}
      {tab === "beds" && (
        bedLayout === "grid" ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 text-[12px] text-[#525B55]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-[3px] bg-[#C8E2D4] border border-[#7FB196]" /> Available
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-[3px] bg-[#ECC8C5] border border-[#C9817C]" /> Occupied
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-[3px] bg-[#F1DEB8] border border-[#CFA458]" /> Maintenance
              </span>
            </div>

            {groupedByWard.map(({ ward, beds: wBeds }) => (
              <Card key={ward.id}>
                <CardHeader
                  title={ward.name}
                  subtitle={`${ward.floor} · ${ward.ward_type} · ${formatINR(ward.daily_rate)}/day`}
                  action={
                    <span className="font-data text-[12px] text-[#667069]">
                      {wBeds.filter((b) => b.status === "Available").length} free / {wBeds.length} beds
                    </span>
                  }
                />
                <div className="p-4 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
                  {wBeds.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBed(b)}
                      className={`p-2.5 rounded-[6px] border text-left transition-all cursor-pointer flex flex-col gap-1 min-h-[76px] justify-between ${
                        b.status === "Available"
                          ? "bg-[#E7F2EC] border-[#C5DDD0] text-[#1E523A] hover:border-[#2D6A4F]"
                          : b.status === "Occupied"
                          ? "bg-[#F8E8E7] border-[#E6C1BE] text-[#842925] hover:border-[#9E3530]"
                          : "bg-[#F9F0DF] border-[#E8D0A6] text-[#7D500E] hover:border-[#946212]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-data text-[11.5px] font-semibold truncate">
                          {b.bed_number}
                        </span>
                        <span className="text-[10px] opacity-75">R{b.room_number}</span>
                      </div>
                      <div className="text-[11px] leading-tight truncate font-medium">
                        {b.status === "Occupied"
                          ? b.patient_name || "Occupied"
                          : b.status === "Maintenance"
                          ? "Maintenance"
                          : "Available"}
                      </div>
                    </button>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F8F6] border-b border-[#E5E8E2] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#667069]">
                    <th className="py-2.5 px-4">Bed Number</th>
                    <th className="py-2.5 px-3">Ward</th>
                    <th className="py-2.5 px-3">Room</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Daily Rate</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Current Patient</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEE9] text-[12.5px]">
                  {visibleBeds.map((b) => (
                    <tr key={b.id} className="hover:bg-[#FAFBFA]">
                      <td className="py-2.5 px-4 font-data font-medium text-[#181D1A]">{b.bed_number}</td>
                      <td className="py-2.5 px-3 text-[#4D5650]">{b.ward_name}</td>
                      <td className="py-2.5 px-3 font-data text-[#667069]">{b.room_number}</td>
                      <td className="py-2.5 px-3 text-[#667069]">{b.bed_type}</td>
                      <td className="py-2.5 px-3 font-data text-[#181D1A]">{formatINR(b.daily_rate)}</td>
                      <td className="py-2.5 px-3">
                        <Badge tone={statusTone(b.status)} dot>{b.status}</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-[#4D5650]">{b.patient_name || "—"}</td>
                      <td className="py-2.5 px-4 text-right">
                        <Button size="sm" variant="ghost" onClick={() => setSelectedBed(b)}>
                          Manage
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      )}

      {/* Active Admissions / History Tables */}
      {(tab === "active" || tab === "history") && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            {(tab === "active" ? activeAdmissions : dischargedAdmissions).length === 0 ? (
              <EmptyState
                icon={<BedDouble className="w-5 h-5" />}
                title={tab === "active" ? "No active admissions" : "No discharge records yet"}
              />
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F7F8F6] border-b border-[#E5E8E2] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#667069]">
                    <th className="py-2.5 px-4">Admission ID</th>
                    <th className="py-2.5 px-3">Patient</th>
                    <th className="py-2.5 px-3">Ward / Bed</th>
                    <th className="py-2.5 px-3">Doctor</th>
                    <th className="py-2.5 px-3">Dates</th>
                    <th className="py-2.5 px-3">Diagnosis</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEEE9] text-[12.5px]">
                  {(tab === "active" ? activeAdmissions : dischargedAdmissions).map((a) => (
                    <tr key={a.id} className="hover:bg-[#FAFBFA]">
                      <td className="py-2.5 px-4 font-data text-[#2D6A4F] font-medium whitespace-nowrap">
                        <div>{a.admission_code}</div>
                        <Badge tone={statusTone(a.admission_type)} className="mt-0.5 text-[10px]">
                          {a.admission_type}
                        </Badge>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-medium text-[#181D1A]">{a.patient_name}</div>
                        <div className="font-data text-[11px] text-[#707973]">{a.patient_code}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-data font-medium text-[#181D1A]">{a.bed_number}</div>
                        <div className="text-[11.5px] text-[#707973]">{a.ward_name}</div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-[#4D5650]">{a.doctor_name}</td>
                      <td className="py-2.5 px-3 font-data text-[11.5px] text-[#667069] whitespace-nowrap">
                        <div>In: {formatDate(a.admission_date)}</div>
                        <div>
                          {tab === "active"
                            ? `Est: ${formatDate(a.expected_discharge_date)}`
                            : `Out: ${formatDate(a.actual_discharge_date)}`}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 max-w-[240px] text-[#4D5650]">
                        <div className="truncate">{a.diagnosis}</div>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {tab === "active" ? (
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setTransferTarget(a);
                                setNewBedId("");
                              }}
                            >
                              <ArrowRightLeft className="w-3 h-3" /> Transfer
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => {
                                setDischargeTarget(a);
                                setDischargeDate(todayISO());
                              }}
                            >
                              <LogOut className="w-3 h-3" /> Discharge
                            </Button>
                          </div>
                        ) : (
                          <Badge tone="neutral">Discharged</Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>
      )}

      {/* Selected Bed Modal */}
      <Modal
        open={Boolean(selectedBed)}
        onClose={() => setSelectedBed(null)}
        title={`Bed ${selectedBed?.bed_number || ""}`}
        subtitle={
          selectedBed
            ? `${selectedBed.ward_name} · Room ${selectedBed.room_number} · ${selectedBed.bed_type}`
            : undefined
        }
        maxWidth="max-w-md"
        footer={
          selectedBed && (
            <>
              <Button variant="secondary" onClick={() => setSelectedBed(null)}>
                Close
              </Button>
              {selectedBed.status === "Available" && (
                <>
                  <Button variant="secondary" onClick={() => toggleMaintenance(selectedBed)}>
                    <Wrench className="w-3.5 h-3.5" /> Set Maintenance
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => {
                      setAdmWardId(String(selectedBed.ward_id));
                      setBedId(String(selectedBed.id));
                      setSelectedBed(null);
                      setAdmitOpen(true);
                    }}
                  >
                    Admit Here
                  </Button>
                </>
              )}
              {selectedBed.status === "Maintenance" && (
                <Button variant="primary" onClick={() => toggleMaintenance(selectedBed)}>
                  Mark Available
                </Button>
              )}
              {selectedBed.status === "Occupied" && (
                <Button
                  variant="danger"
                  onClick={() => {
                    const adm = activeAdmissions.find(
                      (a) => a.bed_id === selectedBed.id
                    );
                    if (adm) {
                      setSelectedBed(null);
                      setDischargeTarget(adm);
                      setDischargeDate(todayISO());
                    }
                  }}
                >
                  Discharge Patient
                </Button>
              )}
            </>
          )
        }
      >
        {selectedBed && (
          <div className="space-y-3 text-[13px]">
            <div className="flex items-center justify-between">
              <span className="text-[#667069]">Status</span>
              <Badge tone={statusTone(selectedBed.status)} dot>
                {selectedBed.status}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#667069]">Daily Rate</span>
              <span className="font-data font-medium text-[#181D1A]">
                {formatINR(selectedBed.daily_rate)} / day
              </span>
            </div>
            {selectedBed.status === "Occupied" && (
              <div className="p-3 rounded-[5px] bg-[#F7F8F6] border border-[#E5E8E2] space-y-1.5">
                <div className="text-[11px] uppercase tracking-[0.05em] text-[#707973] font-semibold">
                  Current Occupant
                </div>
                <div className="font-semibold text-[#181D1A]">
                  {selectedBed.patient_name}{" "}
                  <span className="font-data text-[11.5px] font-normal text-[#707973]">
                    ({selectedBed.patient_code})
                  </span>
                </div>
                <div className="text-[12px] text-[#4D5650]">
                  Admission <span className="font-data">{selectedBed.admission_code}</span> ·{" "}
                  {selectedBed.doctor_name}
                </div>
                <div className="text-[12px] text-[#707973]">{selectedBed.diagnosis}</div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Admit Patient Modal */}
      <Modal
        open={admitOpen}
        onClose={() => setAdmitOpen(false)}
        title="Admit Patient & Allocate Bed"
        subtitle="Occupied and maintenance beds are automatically excluded."
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAdmitOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} onClick={handleAdmit}>
              Confirm Admission
            </Button>
          </>
        }
      >
        <form onSubmit={handleAdmit} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                  {p.full_name} ({p.patient_code}) — {p.blood_group}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Department" hint="Optional — defaults to doctor's department">
            <Select value={deptId} onChange={(e) => setDeptId(e.target.value)}>
              <option value="">Auto from doctor</option>
              {departments.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Attending Doctor" required>
            <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} required>
              <option value="">Select doctor...</option>
              {doctors
                .filter((d) => !deptId || String(d.department_id) === deptId)
                .map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.name} ({d.department_name})
                  </option>
                ))}
            </Select>
          </Field>

          <Field label="Ward" required>
            <Select
              value={admWardId}
              onChange={(e) => {
                setAdmWardId(e.target.value);
                setBedId("");
              }}
            >
              <option value="">All Wards</option>
              {wards.map((w) => (
                <option key={w.id} value={String(w.id)}>
                  {w.name} ({formatINR(w.daily_rate)}/day)
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Available Bed" required>
            <Select value={bedId} onChange={(e) => setBedId(e.target.value)} required>
              <option value="">Select available bed...</option>
              {availableBeds.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.bed_number} — {b.ward_name} (R{b.room_number})
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Admission Date" required>
            <Input type="date" value={admDate} onChange={(e) => setAdmDate(e.target.value)} required />
          </Field>

          <Field label="Expected Discharge Date">
            <Input
              type="date"
              value={expDischarge}
              min={admDate}
              onChange={(e) => setExpDischarge(e.target.value)}
            />
          </Field>

          <Field label="Admission Type" required className="sm:col-span-2">
            <Select value={admType} onChange={(e) => setAdmType(e.target.value as AdmissionType)}>
              <option value="Elective">Elective</option>
              <option value="Emergency">Emergency</option>
              <option value="Observation">Observation</option>
              <option value="Transfer">Transfer</option>
            </Select>
          </Field>

          <Field label="Diagnosis / Reason for Admission" required className="sm:col-span-2">
            <Textarea
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="Primary clinical indication and admission notes"
              required
            />
          </Field>
        </form>
      </Modal>

      {/* Transfer Bed Modal */}
      <Modal
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        title={`Transfer Bed — ${transferTarget?.admission_code || ""}`}
        subtitle={
          transferTarget
            ? `Moving ${transferTarget.patient_name} from ${transferTarget.bed_number}`
            : undefined
        }
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setTransferTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} disabled={!newBedId} onClick={handleTransfer}>
              Transfer Patient
            </Button>
          </>
        }
      >
        <Field label="Destination Available Bed" required>
          <Select value={newBedId} onChange={(e) => setNewBedId(e.target.value)}>
            <option value="">Choose an available bed...</option>
            {allAvailableBeds.map((b) => (
              <option key={b.id} value={String(b.id)}>
                {b.bed_number} — {b.ward_name} ({formatINR(b.daily_rate)}/day)
              </option>
            ))}
          </Select>
        </Field>
      </Modal>

      {/* Discharge Modal */}
      <Modal
        open={Boolean(dischargeTarget)}
        onClose={() => setDischargeTarget(null)}
        title={`Discharge Patient — ${dischargeTarget?.admission_code || ""}`}
        subtitle={
          dischargeTarget
            ? `Bed ${dischargeTarget.bed_number} will automatically be marked Available.`
            : undefined
        }
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDischargeTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} onClick={handleDischarge}>
              Confirm Discharge
            </Button>
          </>
        }
      >
        <div className="space-y-3.5">
          <Field label="Discharge Date" required>
            <Input
              type="date"
              value={dischargeDate}
              onChange={(e) => setDischargeDate(e.target.value)}
            />
          </Field>
          <Field label="Discharge Summary / Notes">
            <Textarea
              value={dischargeNotes}
              onChange={(e) => setDischargeNotes(e.target.value)}
              placeholder="Patient condition, follow-up instructions, prescribed medication..."
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "neutral" | "good" | "bad" | "warn";
}) {
  const color =
    tone === "good"
      ? "text-[#225C41]"
      : tone === "bad"
      ? "text-[#96322D]"
      : tone === "warn"
      ? "text-[#8A5A10]"
      : "text-[#181D1A]";
  return (
    <Card className="px-4 py-3 flex items-center justify-between">
      <span className="text-[12.5px] font-medium text-[#667069]">{label}</span>
      <span className={`font-data text-[22px] font-semibold ${color}`}>{value}</span>
    </Card>
  );
}
