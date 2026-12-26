"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Save, KeyRound, Sun, Moon } from "lucide-react";
import type { ActivityLog, Department, Doctor, SessionUser, UserRecord, UserRole } from "@/types/hms";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  statusTone,
} from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { useTheme } from "@/components/ui/ThemeProvider";
import { formatINR, roleLabel } from "@/lib/utils";

export function SettingsClient({ currentUser }: { currentUser: SessionUser }) {
  const { notify } = useToast();
  const { theme, setTheme } = useTheme();
  const isAdmin = currentUser.role === "admin";

  const [tab, setTab] = useState<"hospital" | "staff" | "doctors" | "security" | "audit">("hospital");
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [activity, setActivity] = useState<ActivityLog[]>([]);
  const [saving, setSaving] = useState(false);

  // Add staff modal
  const [staffOpen, setStaffOpen] = useState(false);
  const [sName, setSName] = useState("");
  const [sEmail, setSEmail] = useState("");
  const [sPassword, setSPassword] = useState("");
  const [sRole, setSRole] = useState<UserRole>("receptionist");
  const [sDept, setSDept] = useState("");

  // Add doctor modal
  const [docOpen, setDocOpen] = useState(false);
  const [dName, setDName] = useState("");
  const [dDeptId, setDDeptId] = useState("");
  const [dSpec, setDSpec] = useState("");
  const [dPhone, setDPhone] = useState("");
  const [dEmail, setDEmail] = useState("");
  const [dFee, setDFee] = useState("700");

  // Password form
  const [curPass, setCurPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/settings", { cache: "no-store" });
    if (res.ok) {
      const d = await res.json();
      setSettings(d.settings || {});
      setUsers(d.users || []);
      setDoctors(d.doctors || []);
      setDepartments(d.departments || []);
      setActivity(d.activity || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const d = await res.json();
      if (!res.ok) return notify(d.error || "Failed to save settings", "error");
      notify("Hospital settings updated");
      load();
    } finally {
      setSaving(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "user",
          name: sName,
          email: sEmail,
          password: sPassword,
          role: sRole,
          department: sDept,
        }),
      });
      const d = await res.json();
      if (!res.ok) return notify(d.error || "Failed to add user", "error");
      notify(`Created staff account for ${sName}`);
      setStaffOpen(false);
      setSName("");
      setSEmail("");
      setSPassword("");
      load();
    } finally {
      setSaving(false);
    }
  };

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "doctor",
          name: dName,
          department_id: Number(dDeptId),
          specialization: dSpec,
          phone: dPhone,
          email: dEmail,
          consultation_fee: Number(dFee),
          available_days: "Mon - Sat",
        }),
      });
      const d = await res.json();
      if (!res.ok) return notify(d.error || "Failed to add doctor", "error");
      notify(`Added ${dName} to doctor directory`);
      setDocOpen(false);
      setDName("");
      setDDeptId("");
      setDSpec("");
      setDPhone("");
      setDEmail("");
      setDFee("700");
      load();
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.length < 6) return notify("New password must be at least 6 characters", "error");
    if (newPass !== confirmPass) return notify("New passwords do not match", "error");
    setSaving(true);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: curPass, newPassword: newPass }),
      });
      const d = await res.json();
      if (!res.ok) return notify(d.error || "Password update failed", "error");
      notify("Password updated successfully");
      setCurPass("");
      setNewPass("");
      setConfirmPass("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings & Administration"
        description="Manage hospital details, staff access roles, physicians, and audit history."
      />

      <div className="flex flex-wrap gap-1 border-b border-[#E1E4DE] pb-2">
        {(
          isAdmin
            ? ([
                ["hospital", "Hospital Profile"],
                ["staff", "Staff Users"],
                ["doctors", "Doctors"],
                ["security", "Account Security"],
                ["audit", "Audit Log"],
              ] as const)
            : ([
                ["hospital", "Hospital Profile"],
                ["doctors", "Doctors"],
                ["security", "Account Security"],
              ] as const)
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-3 h-8 rounded-[5px] text-[12.5px] font-medium cursor-pointer ${
              tab === k ? "bg-[#2D6A4F] text-white" : "text-[#525B55] hover:bg-[#EAECE7]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "hospital" && (
        <Card className="max-w-3xl">
          <CardHeader
            title="Hospital Configuration"
            subtitle={isAdmin ? "Shown on invoices, receipts, and reports." : "Read-only for non-admin roles."}
          />
          <form onSubmit={handleSaveSettings} className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field label="Hospital Name">
              <Input
                value={settings.hospital_name || ""}
                onChange={(e) => setSettings({ ...settings, hospital_name: e.target.value })}
                disabled={!isAdmin}
              />
            </Field>
            <Field label="Tagline">
              <Input
                value={settings.hospital_tagline || ""}
                onChange={(e) => setSettings({ ...settings, hospital_tagline: e.target.value })}
                disabled={!isAdmin}
              />
            </Field>
            <Field label="Official Phone">
              <Input
                value={settings.phone || ""}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                disabled={!isAdmin}
              />
            </Field>
            <Field label="Official Email">
              <Input
                value={settings.email || ""}
                onChange={(e) => setSettings({ ...settings, email: e.target.value })}
                disabled={!isAdmin}
              />
            </Field>
            <Field label="GST Number (GSTIN)">
              <Input
                value={settings.gst_number || ""}
                onChange={(e) => setSettings({ ...settings, gst_number: e.target.value })}
                disabled={!isAdmin}
                className="font-data"
              />
            </Field>
            <Field label="Default Tax Rate (%)">
              <Input
                type="number"
                min="0"
                max="50"
                step="0.5"
                value={settings.default_tax_rate || "0"}
                onChange={(e) => setSettings({ ...settings, default_tax_rate: e.target.value })}
                disabled={!isAdmin}
                className="font-data"
              />
            </Field>
            <Field label="Address" className="sm:col-span-2">
              <Input
                value={settings.address || ""}
                onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                disabled={!isAdmin}
              />
            </Field>
            <Field label="Shift Handover Notice" className="sm:col-span-2">
              <Input
                value={settings.shift_handover_note || ""}
                onChange={(e) => setSettings({ ...settings, shift_handover_note: e.target.value })}
                disabled={!isAdmin}
              />
            </Field>
            {isAdmin && (
              <div className="sm:col-span-2 flex justify-end pt-1">
                <Button type="submit" variant="primary" loading={saving}>
                  <Save className="w-3.5 h-3.5" /> Save Changes
                </Button>
              </div>
            )}
          </form>
        </Card>
      )}

      {tab === "staff" && (
        <Card className="overflow-hidden">
          <CardHeader
            title="Authorized Staff Users"
            subtitle="Passwords are hashed with salted scrypt and never stored in plain text."
            action={
              isAdmin && (
                <Button size="sm" variant="primary" onClick={() => setStaffOpen(true)}>
                  <Plus className="w-3.5 h-3.5" /> Add Staff
                </Button>
              )
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="bg-[#F7F8F6] border-b border-[#E5E8E2] text-[11px] font-semibold uppercase text-[#667069]">
                  <th className="py-2.5 px-4">Name</th>
                  <th className="py-2.5 px-3">Email</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-4 text-right">Role</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEE9]">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-4 font-medium text-[#181D1A]">{u.name}</td>
                    <td className="py-2.5 px-3 font-data text-[12px] text-[#667069]">{u.email}</td>
                    <td className="py-2.5 px-3 text-[#4D5650]">{u.department || "—"}</td>
                    <td className="py-2.5 px-4 text-right">
                      <Badge tone={u.role === "admin" ? "good" : "info"}>{roleLabel(u.role)}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "doctors" && (
        <Card className="overflow-hidden">
          <CardHeader
            title="Doctors Directory"
            subtitle={`${doctors.length} physicians across ${departments.length} departments`}
            action={
              isAdmin && (
                <Button size="sm" variant="primary" onClick={() => setDocOpen(true)}>
                  <Plus className="w-3.5 h-3.5" /> Add Doctor
                </Button>
              )
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead>
                <tr className="bg-[#F7F8F6] border-b border-[#E5E8E2] text-[11px] font-semibold uppercase text-[#667069]">
                  <th className="py-2.5 px-4">Code</th>
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Department</th>
                  <th className="py-2.5 px-3">Specialization</th>
                  <th className="py-2.5 px-3 text-right">Fee</th>
                  <th className="py-2.5 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEE9]">
                {doctors.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2.5 px-4 font-data text-[#2D6A4F]">{d.code}</td>
                    <td className="py-2.5 px-3 font-medium text-[#181D1A]">{d.name}</td>
                    <td className="py-2.5 px-3 text-[#4D5650]">{d.department_name}</td>
                    <td className="py-2.5 px-3 text-[#667069]">{d.specialization}</td>
                    <td className="py-2.5 px-3 text-right font-data">{formatINR(d.consultation_fee)}</td>
                    <td className="py-2.5 px-4 text-right">
                      <Badge tone={statusTone(d.status)} dot>{d.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "security" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 max-w-3xl">
          <Card>
            <CardHeader title="Change Password" subtitle={`Signed in as ${currentUser.email}`} />
            <form onSubmit={handlePasswordChange} className="p-4 space-y-3.5">
              <Field label="Current Password" required>
                <Input type="password" value={curPass} onChange={(e) => setCurPass(e.target.value)} required />
              </Field>
              <Field label="New Password" required hint="Minimum 6 characters">
                <Input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} required />
              </Field>
              <Field label="Confirm New Password" required>
                <Input type="password" value={confirmPass} onChange={(e) => setConfirmPass(e.target.value)} required />
              </Field>
              <Button type="submit" variant="primary" loading={saving}>
                <KeyRound className="w-3.5 h-3.5" /> Update Password
              </Button>
            </form>
          </Card>

          <Card className="h-fit">
            <CardHeader
              title="Appearance"
              subtitle="Choose your preferred interface theme for this device."
            />
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Color theme">
                <button
                  type="button"
                  onClick={() => setTheme("light")}
                  aria-pressed={theme === "light"}
                  className={`flex flex-col items-center justify-center gap-2 p-4 rounded-[6px] border text-[13px] font-medium cursor-pointer transition-colors ${
                    theme === "light"
                      ? "bg-[#E8F0EB] border-[#2D6A4F] text-[#1E523A]"
                      : "bg-white border-[#D4D8D1] text-[#4D5650] hover:border-[#2D6A4F]"
                  }`}
                >
                  <Sun className="w-5 h-5" />
                  Light Mode
                </button>
                <button
                  type="button"
                  onClick={() => setTheme("dark")}
                  aria-pressed={theme === "dark"}
                  className={`flex flex-col items-center justify-center gap-2 p-4 rounded-[6px] border text-[13px] font-medium cursor-pointer transition-colors ${
                    theme === "dark"
                      ? "bg-[#E8F0EB] border-[#2D6A4F] text-[#1E523A]"
                      : "bg-white border-[#D4D8D1] text-[#4D5650] hover:border-[#2D6A4F]"
                  }`}
                >
                  <Moon className="w-5 h-5" />
                  Dark Mode
                </button>
              </div>
              <p className="text-[11.5px] text-[#707973]">
                Invoices and reports always print cleanly in light mode regardless of your active
                display theme.
              </p>
            </div>
          </Card>
        </div>
      )}

      {tab === "audit" && (
        <Card>
          <CardHeader title="System Audit Log" subtitle="Most recent 20 operational mutations" />
          <ul className="divide-y divide-[#ECEEE9]">
            {activity.map((log) => (
              <li key={log.id} className="px-4 py-2.5 flex items-start justify-between gap-3 text-[12.5px]">
                <div>
                  <div className="text-[#181D1A]">{log.description}</div>
                  <div className="text-[11px] text-[#707973] mt-0.5">
                    {log.actor_name || "System"} · <span className="font-data">{log.entity_id}</span> ·{" "}
                    <span className="font-data">{log.created_at}</span>
                  </div>
                </div>
                <Badge tone="neutral">{log.action}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Add Staff Modal */}
      <Modal
        open={staffOpen}
        onClose={() => setStaffOpen(false)}
        title="Add Staff User"
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setStaffOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={handleAddStaff}>Create Account</Button>
          </>
        }
      >
        <form onSubmit={handleAddStaff} className="space-y-3">
          <Field label="Full Name" required>
            <Input value={sName} onChange={(e) => setSName(e.target.value)} required />
          </Field>
          <Field label="Email" required>
            <Input type="email" value={sEmail} onChange={(e) => setSEmail(e.target.value)} required />
          </Field>
          <Field label="Initial Password" required>
            <Input type="password" value={sPassword} onChange={(e) => setSPassword(e.target.value)} required />
          </Field>
          <Field label="Role" required>
            <Select value={sRole} onChange={(e) => setSRole(e.target.value as UserRole)}>
              <option value="admin">Administrator</option>
              <option value="doctor">Doctor</option>
              <option value="receptionist">Receptionist</option>
              <option value="billing">Billing Officer</option>
            </Select>
          </Field>
          <Field label="Department">
            <Input value={sDept} onChange={(e) => setSDept(e.target.value)} placeholder="e.g., Front Desk" />
          </Field>
        </form>
      </Modal>

      {/* Add Doctor Modal */}
      <Modal
        open={docOpen}
        onClose={() => setDocOpen(false)}
        title="Add Physician"
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDocOpen(false)}>Cancel</Button>
            <Button variant="primary" loading={saving} onClick={handleAddDoctor}>Add Doctor</Button>
          </>
        }
      >
        <form onSubmit={handleAddDoctor} className="space-y-3">
          <Field label="Doctor Name" required>
            <Input value={dName} onChange={(e) => setDName(e.target.value)} placeholder="Dr. Full Name" required />
          </Field>
          <Field label="Department" required>
            <Select value={dDeptId} onChange={(e) => setDDeptId(e.target.value)} required>
              <option value="">Select department...</option>
              {departments.map((dep) => (
                <option key={dep.id} value={String(dep.id)}>{dep.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Specialization" required>
            <Input value={dSpec} onChange={(e) => setDSpec(e.target.value)} required />
          </Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Phone" required>
              <Input value={dPhone} onChange={(e) => setDPhone(e.target.value)} required />
            </Field>
            <Field label="Consultation Fee (₹)" required>
              <Input type="number" value={dFee} onChange={(e) => setDFee(e.target.value)} className="font-data" required />
            </Field>
          </div>
          <Field label="Email" required>
            <Input type="email" value={dEmail} onChange={(e) => setDEmail(e.target.value)} required />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
