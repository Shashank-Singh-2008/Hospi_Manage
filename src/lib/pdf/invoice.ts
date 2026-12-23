import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { Bill } from "@/types/hms";
import { formatDate } from "@/lib/utils";

function fmtPdfINR(val: number): string {
  const num = Number(val || 0);
  return `Rs. ${num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function downloadInvoicePDF(
  bill: Bill,
  hospital?: { name?: string; address?: string; phone?: string; email?: string; gst?: string }
): void {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(21, 34, 29);
  doc.rect(0, 0, pageWidth, 82, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(hospital?.name || "Carewell Hospital", 40, 36);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(190, 210, 200);
  doc.text(
    hospital?.address || "24 Civil Lines, Station Road, Lucknow, Uttar Pradesh 226001",
    40,
    53
  );
  doc.text(
    `${hospital?.phone || "+91 522 4018 200"}  |  ${hospital?.email || "admin@carewell.in"}  |  GSTIN: ${
      hospital?.gst || "09AABCC4321K1Z5"
    }`,
    40,
    67
  );

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text("TAX INVOICE", pageWidth - 40, 36, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(bill.invoice_number, pageWidth - 40, 53, { align: "right" });
  doc.text(`Status: ${bill.status.toUpperCase()}`, pageWidth - 40, 67, { align: "right" });

  // Patient & Invoice metadata
  doc.setTextColor(24, 29, 26);
  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.text("BILLED TO", 40, 114);
  doc.text("INVOICE DETAILS", pageWidth - 200, 114);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10.5);
  doc.text(bill.patient_name || "Patient", 40, 130);
  doc.setFontSize(9);
  doc.setTextColor(85, 93, 87);
  doc.text(`Patient ID: ${bill.patient_code || "—"}`, 40, 144);
  doc.text(`Phone: ${bill.patient_phone || "—"}`, 40, 157);
  if (bill.patient_address) {
    const lines = doc.splitTextToSize(bill.patient_address, 260);
    doc.text(lines, 40, 170);
  }

  doc.setTextColor(24, 29, 26);
  doc.text(`Invoice Date: ${formatDate(bill.bill_date)}`, pageWidth - 200, 130);
  doc.text(`Due Date: ${formatDate(bill.due_date)}`, pageWidth - 200, 144);
  if (bill.admission_code) {
    doc.text(`Admission ID: ${bill.admission_code}`, pageWidth - 200, 158);
  }

  // Charges Table
  const itemRows =
    bill.items && bill.items.length > 0
      ? bill.items.map((it, idx) => [
          String(idx + 1),
          it.category,
          it.description,
          String(it.quantity),
          fmtPdfINR(it.unit_price),
          fmtPdfINR(it.amount),
        ])
      : ([
          ["1", "Consultation", "Doctor consultation charges", "1", fmtPdfINR(bill.consultation_charges), fmtPdfINR(bill.consultation_charges)],
          ["2", "Room", "Room / bed accommodation charges", "1", fmtPdfINR(bill.room_charges), fmtPdfINR(bill.room_charges)],
          ["3", "Medication", "Pharmacy & medication charges", "1", fmtPdfINR(bill.medication_charges), fmtPdfINR(bill.medication_charges)],
          ["4", "Laboratory", "Diagnostics & laboratory charges", "1", fmtPdfINR(bill.lab_charges), fmtPdfINR(bill.lab_charges)],
          ["5", "Other", "Other service charges", "1", fmtPdfINR(bill.other_charges), fmtPdfINR(bill.other_charges)],
        ].filter((r) => r[5] !== "Rs. 0.00") as string[][]);

  autoTable(doc, {
    startY: 205,
    head: [["#", "Category", "Description", "Qty", "Unit Price", "Amount"]],
    body: itemRows,
    theme: "grid",
    headStyles: { fillColor: [45, 106, 79], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: [24, 29, 26] },
    columnStyles: {
      0: { cellWidth: 28, halign: "center" },
      3: { cellWidth: 40, halign: "right" },
      4: { cellWidth: 92, halign: "right" },
      5: { cellWidth: 96, halign: "right" },
    },
    margin: { left: 40, right: 40 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 320;
  let y = finalY + 24;

  // Totals box on right
  const rightX = pageWidth - 40;
  const labelX = pageWidth - 210;

  const drawTotalRow = (label: string, value: string, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 10.5 : 9.5);
    doc.setTextColor(bold ? 24 : 80, bold ? 29 : 88, bold ? 26 : 82);
    doc.text(label, labelX, y);
    doc.text(value, rightX, y, { align: "right" });
    y += bold ? 18 : 15;
  };

  drawTotalRow("Subtotal", fmtPdfINR(bill.subtotal));
  if (bill.discount > 0) drawTotalRow("Discount", `- ${fmtPdfINR(bill.discount)}`);
  if (bill.tax_amount > 0) drawTotalRow(`Tax (${bill.tax_rate}%)`, fmtPdfINR(bill.tax_amount));
  doc.setDrawColor(210, 214, 207);
  doc.line(labelX, y - 8, rightX, y - 8);
  drawTotalRow("Total Amount", fmtPdfINR(bill.total_amount), true);
  drawTotalRow("Amount Paid", fmtPdfINR(bill.amount_paid));
  drawTotalRow("Balance Due", fmtPdfINR(bill.balance_amount), true);

  // Payment History
  if (bill.payments && bill.payments.length > 0) {
    y += 14;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(24, 29, 26);
    doc.text("PAYMENT RECEIPTS", 40, y);
    autoTable(doc, {
      startY: y + 8,
      head: [["Receipt #", "Date", "Method", "Reference", "Amount"]],
      body: bill.payments.map((p) => [
        p.payment_code,
        formatDate(p.payment_date),
        p.payment_method,
        p.reference_number || "—",
        fmtPdfINR(p.amount),
      ]),
      theme: "striped",
      headStyles: { fillColor: [77, 86, 80], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8.5 },
      columnStyles: { 4: { halign: "right" } },
      margin: { left: 40, right: 40 },
    });
  }

  // Footer
  const pageH = doc.internal.pageSize.getHeight();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(120, 128, 122);
  doc.text(
    "This is a computer-generated hospital invoice from Carewell HMS.",
    pageWidth / 2,
    pageH - 28,
    { align: "center" }
  );

  doc.save(`${bill.invoice_number}.pdf`);
}
