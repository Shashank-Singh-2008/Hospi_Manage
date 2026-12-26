"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  FilePlus2,
  Search,
  Printer,
  Download,
  IndianRupee,
  Eye,
  ReceiptIndianRupee,
} from "lucide-react";
import type { Admission, Bill, Patient, PaymentMethod } from "@/types/hms";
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
import { daysBetween, formatDate, formatINR, PAYMENT_METHODS, todayISO } from "@/lib/utils";
import { downloadInvoicePDF } from "@/lib/pdf/invoice";

export function BillingClient() {
  const sp = useSearchParams();
  const { notify } = useToast();

  const [bills, setBills] = useState<Bill[]>([]);
  const [summary, setSummary] = useState({
    total_billed: 0,
    total_collected: 0,
    total_outstanding: 0,
    paid_count: 0,
    partial_count: 0,
    unpaid_count: 0,
  });
  const [patients, setPatients] = useState<Patient[]>([]);
  const [admissions, setAdmissions] = useState<Admission[]>([]);
  const [hospitalInfo, setHospitalInfo] = useState<Record<string, string>>({});

  const [search, setSearch] = useState(sp.get("search") || "");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);

  // Create bill modal
  const [createOpen, setCreateOpen] = useState(sp.get("new") === "1");
  const [patientId, setPatientId] = useState("");
  const [admissionId, setAdmissionId] = useState("");
  const [consult, setConsult] = useState("0");
  const [room, setRoom] = useState("0");
  const [meds, setMeds] = useState("0");
  const [lab, setLab] = useState("0");
  const [other, setOther] = useState("0");
  const [discount, setDiscount] = useState("0");
  const [taxRate, setTaxRate] = useState("0");
  const [billDate, setBillDate] = useState(todayISO());
  const [notes, setNotes] = useState("");
  const [initPay, setInitPay] = useState("0");
  const [initMethod, setInitMethod] = useState<PaymentMethod>("UPI");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  // Record payment modal
  const [payTarget, setPayTarget] = useState<Bill | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState<PaymentMethod>("UPI");
  const [payRef, setPayRef] = useState("");
  const [payDate, setPayDate] = useState(todayISO());
  const [payNotes, setPayNotes] = useState("");

  // Invoice preview modal
  const [invoice, setInvoice] = useState<Bill | null>(null);

  const fetchBills = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (statusFilter) params.set("status", statusFilter);
      const res = await fetch(`/api/bills?${params.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setBills(d.bills || []);
        if (d.summary) setSummary(d.summary);
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const t = window.setTimeout(fetchBills, 180);
    return () => window.clearTimeout(t);
  }, [fetchBills]);

  useEffect(() => {
    const q = sp.get("search");
    if (q !== null) setSearch(q);
    if (sp.get("new") === "1") {
      setFormError("");
      setCreateOpen(true);
    }
  }, [sp]);

  useEffect(() => {
    Promise.all([
      fetch("/api/patients?pageSize=100&sortBy=full_name&sortDir=asc"),
      fetch("/api/admissions"),
      fetch("/api/meta"),
    ]).then(async ([pRes, aRes, mRes]) => {
      if (pRes.ok) setPatients((await pRes.json()).patients || []);
      if (aRes.ok) setAdmissions((await aRes.json()).admissions || []);
      if (mRes.ok) {
        const m = await mRes.json();
        setHospitalInfo(m.settings || {});
        if (m.settings?.default_tax_rate) setTaxRate(m.settings.default_tax_rate);
      }
    });
  }, []);

  const patientAdmissions = useMemo(
    () => admissions.filter((a) => String(a.patient_id) === patientId),
    [admissions, patientId]
  );

  // Auto-calculate room charges when admission is picked
  const handleSelectAdmission = (idStr: string) => {
    setAdmissionId(idStr);
    const adm = admissions.find((a) => String(a.id) === idStr);
    if (adm && adm.bed_daily_rate) {
      const stayDays = daysBetween(
        adm.admission_date,
        adm.actual_discharge_date || todayISO()
      );
      setRoom(String(Math.round(stayDays * adm.bed_daily_rate)));
    }
  };

  const totals = useMemo(() => {
    const c = Number(consult) || 0;
    const r = Number(room) || 0;
    const m = Number(meds) || 0;
    const l = Number(lab) || 0;
    const o = Number(other) || 0;
    const sub = c + r + m + l + o;
    const disc = Math.min(sub, Number(discount) || 0);
    const taxable = Math.max(0, sub - disc);
    const tr = Math.max(0, Number(taxRate) || 0);
    const tax = Math.round(((taxable * tr) / 100) * 100) / 100;
    const total = taxable + tax;
    return { sub, disc, tax, total };
  }, [consult, room, meds, lab, other, discount, taxRate]);

  const handleGenerateBill = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!patientId) return setFormError("Select a patient.");
    if (totals.sub <= 0) return setFormError("Enter at least one charge greater than ₹0.");
    const initPayVal = Number(initPay) || 0;
    if (initPayVal < 0 || initPayVal > totals.total) {
      return setFormError(`Initial payment must be between ₹0 and ${formatINR(totals.total)}.`);
    }

    setSaving(true);
    try {
      const res = await fetch("/api/bills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patient_id: Number(patientId),
          admission_id: admissionId ? Number(admissionId) : null,
          bill_date: billDate,
          consultation_charges: Number(consult) || 0,
          room_charges: Number(room) || 0,
          medication_charges: Number(meds) || 0,
          lab_charges: Number(lab) || 0,
          other_charges: Number(other) || 0,
          discount: Number(discount) || 0,
          tax_rate: Number(taxRate) || 0,
          notes,
          initial_payment:
            Number(initPay) > 0
              ? { amount: Number(initPay), payment_method: initMethod }
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Unable to generate invoice.");
        return;
      }
      notify(`Generated invoice ${data.bill.invoice_number} (${formatINR(data.bill.total_amount)})`);
      setCreateOpen(false);
      setPatientId("");
      setAdmissionId("");
      setConsult("0");
      setRoom("0");
      setMeds("0");
      setLab("0");
      setOther("0");
      setDiscount("0");
      setInitPay("0");
      setNotes("");
      fetchBills();
    } finally {
      setSaving(false);
    }
  };

  const openInvoice = async (b: Bill) => {
    const res = await fetch(`/api/bills/${b.id}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setInvoice(data.bill);
    } else {
      notify("Failed to load invoice details", "error");
    }
  };

  const handleDownloadPDF = async (b: Bill) => {
    const res = await fetch(`/api/bills/${b.id}`, { cache: "no-store" });
    if (!res.ok) return notify("Could not fetch invoice for PDF", "error");
    const { bill } = await res.json();
    downloadInvoicePDF(bill, {
      name: hospitalInfo.hospital_name,
      address: hospitalInfo.address,
      phone: hospitalInfo.phone,
      email: hospitalInfo.email,
      gst: hospitalInfo.gst_number,
    });
    notify(`Downloaded ${bill.invoice_number}.pdf`, "info");
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify("Enter a valid payment amount", "error");
      return;
    }
    if (amt > payTarget.balance_amount + 0.01) {
      notify(`Amount exceeds remaining balance (${formatINR(payTarget.balance_amount)})`, "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/bills/${payTarget.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amt,
          payment_method: payMethod,
          payment_date: payDate,
          reference_number: payRef,
          notes: payNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Payment failed", "error");
        return;
      }
      notify(`Recorded ${formatINR(amt)} via ${payMethod} (${data.paymentCode})`);
      setPayTarget(null);
      setPayRef("");
      setPayNotes("");
      fetchBills();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Billing & Payments"
        description="Generate itemized invoices in INR (₹), record payments, and export PDF receipts."
        actions={
          <Button variant="primary" size="sm" onClick={() => setCreateOpen(true)}>
            <FilePlus2 className="w-3.5 h-3.5" />
            Generate Bill
          </Button>
        }
      />

      {/* Financial Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="px-4 py-3">
          <div className="text-[11.5px] font-medium text-[#667069]">Total Billed</div>
          <div className="font-data text-[22px] font-semibold text-[#181D1A] mt-0.5">
            {formatINR(summary.total_billed)}
          </div>
          <div className="text-[11px] text-[#707973] mt-0.5">
            All-time total ({bills.length} shown)
          </div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-[11.5px] font-medium text-[#667069]">Total Collected</div>
          <div className="font-data text-[22px] font-semibold text-[#225C41] mt-0.5">
            {formatINR(summary.total_collected)}
          </div>
          <div className="text-[11px] text-[#707973] mt-0.5">
            {summary.paid_count} fully paid invoices
          </div>
        </Card>
        <Card className="px-4 py-3">
          <div className="text-[11.5px] font-medium text-[#667069]">Outstanding Balance</div>
          <div className="font-data text-[22px] font-semibold text-[#96322D] mt-0.5">
            {formatINR(summary.total_outstanding)}
          </div>
          <div className="text-[11px] text-[#707973] mt-0.5">
            {summary.unpaid_count} unpaid · {summary.partial_count} partially paid
          </div>
        </Card>
      </div>

      {/* Billing Table */}
      <Card className="overflow-hidden">
        <div className="p-3.5 border-b border-[#EAEDE8] flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-[#7D8680] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              id="billing-search"
              name="billing_search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice #, patient name or ID..."
              className="pl-8 h-8 text-[12.5px]"
            />
          </div>
          <Select
            id="billing-status-filter"
            name="payment_status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter invoices by status"
            className="w-40 h-8 text-[12.5px]"
          >
            <option value="">All Statuses</option>
            <option value="Paid">Paid</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Unpaid">Unpaid</option>
          </Select>
        </div>

        <div className="overflow-x-auto">
          {bills.length === 0 && !loading ? (
            <EmptyState
              icon={<ReceiptIndianRupee className="w-5 h-5" />}
              title="No invoices found"
              description="Generate a new patient bill to get started."
            />
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F7F8F6] border-b border-[#E5E8E2] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#667069]">
                  <th className="py-2.5 px-4">Invoice #</th>
                  <th className="py-2.5 px-3">Patient</th>
                  <th className="py-2.5 px-3">Invoice Date</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                  <th className="py-2.5 px-3 text-right">Paid</th>
                  <th className="py-2.5 px-3 text-right">Balance</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEE9] text-[12.5px]">
                {bills.map((b) => (
                  <tr key={b.id} className="hover:bg-[#FAFBFA]">
                    <td className="py-2.5 px-4 font-data text-[12px] font-medium text-[#2D6A4F] whitespace-nowrap">
                      {b.invoice_number}
                      {b.admission_code && (
                        <div className="text-[10.5px] text-[#707973] font-normal">
                          {b.admission_code}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-medium text-[#181D1A]">{b.patient_name}</div>
                      <div className="font-data text-[11px] text-[#707973]">{b.patient_code}</div>
                    </td>
                    <td className="py-2.5 px-3 font-data text-[12px] text-[#667069] whitespace-nowrap">
                      {formatDate(b.bill_date)}
                    </td>
                    <td className="py-2.5 px-3 font-data text-right font-medium text-[#181D1A] whitespace-nowrap">
                      {formatINR(b.total_amount)}
                    </td>
                    <td className="py-2.5 px-3 font-data text-right text-[#225C41] whitespace-nowrap">
                      {formatINR(b.amount_paid)}
                    </td>
                    <td className="py-2.5 px-3 font-data text-right font-medium text-[#96322D] whitespace-nowrap">
                      {formatINR(b.balance_amount)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <Badge tone={statusTone(b.status)} dot>
                        {b.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {b.balance_amount > 0 && (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => {
                              setPayTarget(b);
                              setPayAmount(String(b.balance_amount));
                              setPayDate(todayISO());
                            }}
                          >
                            <IndianRupee className="w-3 h-3" /> Pay
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          title="View & Print Invoice"
                          onClick={() => openInvoice(b)}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Download PDF"
                          onClick={() => handleDownloadPDF(b)}
                        >
                          <Download className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      {/* Generate Bill Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Generate Patient Invoice"
        subtitle="Totals, discounts, taxes, and balance are calculated automatically."
        maxWidth="max-w-2xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} onClick={handleGenerateBill}>
              Generate Invoice ({formatINR(totals.total)})
            </Button>
          </>
        }
      >
        <form onSubmit={handleGenerateBill} className="space-y-4">
          {formError && (
            <div className="px-3 py-2 rounded-[5px] bg-[#F8E8E7] border border-[#E8C5C2] text-[#8A2C27] text-[12.5px]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Patient" required>
              <Select
                value={patientId}
                onChange={(e) => {
                  setPatientId(e.target.value);
                  setAdmissionId("");
                }}
                required
              >
                <option value="">Select patient...</option>
                {patients.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.full_name} ({p.patient_code})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Link Admission (Optional)">
              <Select
                value={admissionId}
                onChange={(e) => handleSelectAdmission(e.target.value)}
                disabled={!patientId}
              >
                <option value="">OPD / No admission</option>
                {patientAdmissions.map((a) => (
                  <option key={a.id} value={String(a.id)}>
                    {a.admission_code} — {a.ward_name} ({a.bed_number})
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 bg-[#F7F8F6] border border-[#E5E8E2] rounded-[6px]">
            <Field label="Consultation (₹)">
              <Input type="number" min="0" value={consult} onChange={(e) => setConsult(e.target.value)} className="font-data" />
            </Field>
            <Field label="Room Charges (₹)">
              <Input type="number" min="0" value={room} onChange={(e) => setRoom(e.target.value)} className="font-data" />
            </Field>
            <Field label="Medication (₹)">
              <Input type="number" min="0" value={meds} onChange={(e) => setMeds(e.target.value)} className="font-data" />
            </Field>
            <Field label="Laboratory (₹)">
              <Input type="number" min="0" value={lab} onChange={(e) => setLab(e.target.value)} className="font-data" />
            </Field>
            <Field label="Other Services (₹)">
              <Input type="number" min="0" value={other} onChange={(e) => setOther(e.target.value)} className="font-data" />
            </Field>
            <Field label="Invoice Date">
              <Input type="date" value={billDate} onChange={(e) => setBillDate(e.target.value)} />
            </Field>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Field label="Discount (₹)">
              <Input type="number" min="0" value={discount} onChange={(e) => setDiscount(e.target.value)} className="font-data" />
            </Field>
            <Field label="Tax Rate (%)">
              <Input type="number" min="0" max="50" step="0.5" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} className="font-data" />
            </Field>
            <Field label="Initial Payment (₹)">
              <Input type="number" min="0" max={totals.total} value={initPay} onChange={(e) => setInitPay(e.target.value)} className="font-data" />
            </Field>
            <Field label="Payment Mode">
              <Select value={initMethod} onChange={(e) => setInitMethod(e.target.value as PaymentMethod)}>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Invoice Notes">
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional remarks, insurance pre-auth reference, etc."
              className="min-h-[52px]"
            />
          </Field>

          <div className="border-t border-[#E5E8E2] pt-3 flex flex-col items-end gap-1 text-[13px]">
            <div className="flex justify-between w-60 text-[#667069]">
              <span>Subtotal</span>
              <span className="font-data">{formatINR(totals.sub)}</span>
            </div>
            {totals.disc > 0 && (
              <div className="flex justify-between w-60 text-[#667069]">
                <span>Discount</span>
                <span className="font-data">- {formatINR(totals.disc)}</span>
              </div>
            )}
            {totals.tax > 0 && (
              <div className="flex justify-between w-60 text-[#667069]">
                <span>Tax ({taxRate}%)</span>
                <span className="font-data">{formatINR(totals.tax)}</span>
              </div>
            )}
            <div className="flex justify-between w-60 text-[15px] font-semibold text-[#181D1A] pt-1 border-t border-[#E5E8E2]">
              <span>Total Amount</span>
              <span className="font-data text-[#2D6A4F]">{formatINR(totals.total)}</span>
            </div>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Record Payment — ${payTarget?.invoice_number || ""}`}
        subtitle={
          payTarget
            ? `${payTarget.patient_name} · Remaining Balance: ${formatINR(payTarget.balance_amount)}`
            : undefined
        }
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} onClick={handleRecordPayment}>
              Save Payment
            </Button>
          </>
        }
      >
        <form onSubmit={handleRecordPayment} className="space-y-3.5">
          <Field label="Amount Received (₹)" required>
            <Input
              type="number"
              min="1"
              max={payTarget?.balance_amount || undefined}
              step="0.01"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="font-data"
              required
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Payment Method" required>
              <Select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Payment Date" required>
              <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} />
            </Field>
          </div>
          <Field label="Transaction / UPI / UTR Reference">
            <Input
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              placeholder="e.g., UPI-4451982301"
            />
          </Field>
          <Field label="Notes">
            <Input value={payNotes} onChange={(e) => setPayNotes(e.target.value)} placeholder="Optional receipt note" />
          </Field>
        </form>
      </Modal>

      {/* Invoice Preview Modal */}
      <Modal
        open={Boolean(invoice)}
        onClose={() => setInvoice(null)}
        title={`Invoice ${invoice?.invoice_number || ""}`}
        subtitle="Preview, print, or download as PDF"
        maxWidth="max-w-2xl"
        printable
        footer={
          invoice && (
            <>
              <Button variant="secondary" onClick={() => setInvoice(null)}>
                Close
              </Button>
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5" /> Print
              </Button>
              <Button
                variant="primary"
                onClick={() =>
                  downloadInvoicePDF(invoice, {
                    name: hospitalInfo.hospital_name,
                    address: hospitalInfo.address,
                    phone: hospitalInfo.phone,
                    email: hospitalInfo.email,
                    gst: hospitalInfo.gst_number,
                  })
                }
              >
                <Download className="w-3.5 h-3.5" /> Download PDF
              </Button>
            </>
          )
        }
      >
        {invoice && (
          <div className="print-surface space-y-5 text-[13px]">
            <div className="flex flex-wrap justify-between gap-4 pb-4 border-b border-[#E5E8E2]">
              <div>
                <div className="text-[16px] font-semibold text-[#181D1A]">
                  {hospitalInfo.hospital_name || "Carewell Hospital"}
                </div>
                <div className="text-[11.5px] text-[#667069] max-w-xs">
                  {hospitalInfo.address}
                </div>
                <div className="font-data text-[11px] text-[#707973] mt-1">
                  GSTIN: {hospitalInfo.gst_number || "09AABCC4321K1Z5"}
                </div>
              </div>
              <div className="text-right">
                <div className="font-data text-[15px] font-semibold text-[#2D6A4F]">
                  {invoice.invoice_number}
                </div>
                <div className="text-[12px] text-[#667069]">Date: {formatDate(invoice.bill_date)}</div>
                <div className="mt-1">
                  <Badge tone={statusTone(invoice.status)} dot>
                    {invoice.status}
                  </Badge>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-[12.5px]">
              <div>
                <div className="text-[10.5px] uppercase tracking-[0.06em] text-[#707973] font-semibold">
                  Billed To
                </div>
                <div className="font-semibold text-[#181D1A] mt-0.5">{invoice.patient_name}</div>
                <div className="font-data text-[#667069]">{invoice.patient_code}</div>
                <div className="text-[#667069]">{invoice.patient_phone}</div>
              </div>
              <div className="text-right">
                <div className="text-[10.5px] uppercase tracking-[0.06em] text-[#707973] font-semibold">
                  Linked Record
                </div>
                <div className="font-data text-[#181D1A] mt-0.5">
                  {invoice.admission_code || "Outpatient (OPD)"}
                </div>
              </div>
            </div>

            <table className="w-full text-left border border-[#E5E8E2] border-collapse text-[12.5px]">
              <thead>
                <tr className="bg-[#F7F8F6] border-b border-[#E5E8E2]">
                  <th className="py-2 px-3">Category</th>
                  <th className="py-2 px-3">Description</th>
                  <th className="py-2 px-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEE9]">
                {(invoice.items || []).map((it, idx) => (
                  <tr key={idx}>
                    <td className="py-2 px-3 font-medium text-[#181D1A]">{it.category}</td>
                    <td className="py-2 px-3 text-[#667069]">{it.description}</td>
                    <td className="py-2 px-3 text-right font-data">{formatINR(it.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex justify-end">
              <div className="w-64 space-y-1 text-[12.5px]">
                <div className="flex justify-between text-[#667069]">
                  <span>Subtotal</span>
                  <span className="font-data">{formatINR(invoice.subtotal)}</span>
                </div>
                {invoice.discount > 0 && (
                  <div className="flex justify-between text-[#667069]">
                    <span>Discount</span>
                    <span className="font-data">- {formatINR(invoice.discount)}</span>
                  </div>
                )}
                {invoice.tax_amount > 0 && (
                  <div className="flex justify-between text-[#667069]">
                    <span>Tax ({invoice.tax_rate}%)</span>
                    <span className="font-data">{formatINR(invoice.tax_amount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-semibold text-[#181D1A] pt-1.5 border-t border-[#E5E8E2] text-[14px]">
                  <span>Total</span>
                  <span className="font-data">{formatINR(invoice.total_amount)}</span>
                </div>
                <div className="flex justify-between text-[#225C41]">
                  <span>Paid</span>
                  <span className="font-data">{formatINR(invoice.amount_paid)}</span>
                </div>
                <div className="flex justify-between font-semibold text-[#96322D]">
                  <span>Balance Due</span>
                  <span className="font-data">{formatINR(invoice.balance_amount)}</span>
                </div>
              </div>
            </div>

            {invoice.payments && invoice.payments.length > 0 && (
              <div className="pt-3 border-t border-[#E5E8E2]">
                <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#707973] mb-2">
                  Payment Receipts
                </div>
                <div className="space-y-1.5">
                  {invoice.payments.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between text-[12px] px-3 py-1.5 bg-[#F7F8F6] rounded-[4px]"
                    >
                      <span>
                        <span className="font-data font-medium">{p.payment_code}</span> ·{" "}
                        {formatDate(p.payment_date)} · {p.payment_method}
                        {p.reference_number ? ` (${p.reference_number})` : ""}
                      </span>
                      <span className="font-data font-medium text-[#225C41]">
                        {formatINR(p.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
