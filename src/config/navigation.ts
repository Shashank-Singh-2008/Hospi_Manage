import type React from "react";
import {
  LayoutDashboard,
  Users,
  CalendarClock,
  BedDouble,
  ReceiptIndianRupee,
  BarChart3,
  Settings,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  breadcrumb: string;
  section: "operations" | "system";
}

/**
 * Primary sidebar navigation registry grouped by section.
 * Used by AppShell to render links and breadcrumb labels consistently.
 */
export const NAV_ITEMS: NavItem[] = [
  { label: "Overview", href: "/", icon: LayoutDashboard, breadcrumb: "Admin Dashboard", section: "operations" },
  { label: "Patients", href: "/patients", icon: Users, breadcrumb: "Patient Registry", section: "operations" },
  { label: "Appointments", href: "/appointments", icon: CalendarClock, breadcrumb: "Scheduling", section: "operations" },
  { label: "Admissions & Beds", href: "/admissions", icon: BedDouble, breadcrumb: "Inpatient Wards", section: "operations" },
  { label: "Billing", href: "/billing", icon: ReceiptIndianRupee, breadcrumb: "Invoices & Payments", section: "operations" },
  { label: "Reports", href: "/reports", icon: BarChart3, breadcrumb: "Analytics & Exports", section: "operations" },
  { label: "Settings", href: "/settings", icon: Settings, breadcrumb: "Administration", section: "system" },
];

export const DEMO_ACCOUNTS = [
  { label: "Admin", email: "admin@carewell.in", pass: "Admin@123" },
  { label: "Doctor", email: "doctor@carewell.in", pass: "Doctor@123" },
  { label: "Front Desk", email: "reception@carewell.in", pass: "Staff@123" },
  { label: "Billing", email: "billing@carewell.in", pass: "Bill@123" },
] as const;
