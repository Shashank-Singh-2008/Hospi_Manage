"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Settings,
  LogOut,
  Search,
  Bell,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  ChevronRight,
  ChevronDown,
  AlertTriangle,
  Info,
  AlertCircle,
  Calendar,
} from "lucide-react";
import type { SessionUser } from "@/types/hms";
import { NAV_ITEMS } from "@/config/navigation";
import { cn, formatDateLong, formatINR, getInitials, roleLabel } from "@/lib/utils";
import { useToast } from "@/components/ui/ToastProvider";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

interface SearchResults {
  patients: { id: number; patient_code: string; full_name: string; phone: string }[];
  appointments: { id: number; appointment_code: string; patient_name: string; doctor_name: string; appointment_date: string; slot_time: string }[];
  bills: { id: number; invoice_number: string; patient_name: string; total_amount: number; status: string }[];
  admissions: { id: number; admission_code: string; patient_name: string; bed_number: string; status: string }[];
}

interface NotificationItem {
  id: string;
  type: "warning" | "info" | "danger";
  title: string;
  detail: string;
  href: string;
}

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { notify } = useToast();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [dateLabel, setDateLabel] = useState("");

  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [results, setResults] = useState<SearchResults | null>(null);

  const searchRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDateLabel(formatDateLong(new Date()));
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Fetch notifications periodically
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/notifications", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (active && Array.isArray(data.notifications)) {
          setNotifications(data.notifications);
        }
      } catch {
        // silent
      }
    };
    load();
    const timer = window.setInterval(load, 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [pathname]);

  // Close popovers on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchOpen(false);
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Debounced global search
  useEffect(() => {
    if (query.trim().length < 2) {
      setResults(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`);
        if (res.ok) {
          setResults(await res.json());
          setSearchOpen(true);
        }
      } finally {
        setSearchLoading(false);
      }
    }, 220);
    return () => window.clearTimeout(timer);
  }, [query]);

  const activeItem =
    NAV_ITEMS.find((item) =>
      item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)
    ) || NAV_ITEMS[0];

  const handleLogout = async () => {
    try {
      const res = await fetch("/api/auth/logout", { method: "POST" });
      if (!res.ok) throw new Error("Logout failed");
      notify("Signed out successfully", "info");
      router.push("/login");
      router.refresh();
    } catch {
      notify("Unable to sign out. Please try again.", "error");
    }
  };

  const totalSearchHits = results
    ? results.patients.length +
      results.appointments.length +
      results.bills.length +
      results.admissions.length
    : 0;

  return (
    <div className="min-h-screen flex bg-[#F7F8F6]">
      {/* Mobile Scrim */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-black/45 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "no-print fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#15221D] text-[#D7E0DC] border-r border-[#23362E] flex flex-col transition-all duration-200 shrink-0",
          collapsed ? "lg:w-[68px]" : "lg:w-[236px]",
          mobileOpen ? "w-[248px] translate-x-0" : "w-[248px] -translate-x-full lg:translate-x-0"
        )}
      >
        {/* Brand */}
        <div className="h-[56px] px-4 flex items-center justify-between border-b border-[#23362E] shrink-0">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-[5px] bg-[#2D6A4F] text-white flex items-center justify-center shrink-0">
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                <path d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z" />
              </svg>
            </span>
            {!collapsed && (
              <div className="min-w-0 leading-tight">
                <div className="text-[14px] font-semibold text-white tracking-[-0.01em] truncate">
                  Carewell HMS
                </div>
                <div className="text-[10.5px] text-[#8FA199] uppercase tracking-[0.06em] truncate">
                  Medical Centre
                </div>
              </div>
            )}
          </Link>
          <button
            type="button"
            className="lg:hidden text-[#8FA199] hover:text-white p-1"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 py-3 px-2.5 flex flex-col gap-0.5 overflow-y-auto" aria-label="Primary">
          {!collapsed && (
            <div className="px-2.5 pb-1.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#7A8F86]">
              Operations
            </div>
          )}
          {NAV_ITEMS.slice(0, 6).map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={cn(
                  "flex items-center gap-2.5 h-9 px-2.5 rounded-[5px] text-[13px] font-medium transition-colors relative",
                  active
                    ? "bg-[#243B32] text-white"
                    : "text-[#AEBFB8] hover:bg-[#1E3029] hover:text-white",
                  collapsed && "lg:justify-center lg:px-0"
                )}
              >
                {active && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-[#68B692]" />
                )}
                <Icon className="w-[17px] h-[17px] shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}

          <div className="my-2.5 border-t border-[#23362E]" />

          {!collapsed && (
            <div className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#7A8F86]">
              System
            </div>
          )}
          <Link
            href="/settings"
            title={collapsed ? "Settings" : undefined}
            className={cn(
              "flex items-center gap-2.5 h-9 px-2.5 rounded-[5px] text-[13px] font-medium transition-colors relative",
              pathname.startsWith("/settings")
                ? "bg-[#243B32] text-white"
                : "text-[#AEBFB8] hover:bg-[#1E3029] hover:text-white",
              collapsed && "lg:justify-center lg:px-0"
            )}
          >
            {pathname.startsWith("/settings") && (
              <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-[#68B692]" />
            )}
            <Settings className="w-[17px] h-[17px] shrink-0" />
            {!collapsed && <span className="truncate">Settings</span>}
          </Link>
        </nav>

        {/* Bottom Controls */}
        <div className="p-2.5 border-t border-[#23362E] flex flex-col gap-1 shrink-0">
          <button
            type="button"
            onClick={handleLogout}
            title={collapsed ? "Logout" : undefined}
            className={cn(
              "flex items-center gap-2.5 h-9 px-2.5 rounded-[5px] text-[13px] font-medium text-[#AEBFB8] hover:bg-[#2B2020] hover:text-[#F2C3C0] transition-colors cursor-pointer",
              collapsed && "lg:justify-center lg:px-0"
            )}
          >
            <LogOut className="w-[17px] h-[17px] shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>

          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className={cn(
              "hidden lg:flex items-center gap-2.5 h-8 px-2.5 rounded-[5px] text-[12px] text-[#7F948B] hover:bg-[#1E3029] hover:text-[#D7E0DC] transition-colors cursor-pointer",
              collapsed && "justify-center px-0"
            )}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <>
                <PanelLeftClose className="w-4 h-4" />
                <span>Collapse sidebar</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print sticky top-0 z-30 h-[56px] bg-white border-b border-[#E1E4DE] px-4 lg:px-6 flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="lg:hidden w-8 h-8 rounded-[5px] border border-[#DCE0D8] flex items-center justify-center text-[#3F4842] hover:bg-[#F3F5F1] cursor-pointer"
            aria-label="Open navigation menu"
          >
            <Menu className="w-4 h-4" />
          </button>

          {/* Title & Breadcrumb */}
          <div className="min-w-0 mr-auto">
            <div className="flex items-center gap-1.5 text-[11px] text-[#767F79] leading-none mb-0.5">
              <span>Carewell</span>
              <ChevronRight className="w-3 h-3" />
              <span className="truncate">{activeItem.breadcrumb}</span>
            </div>
            <h1 className="text-[15px] font-semibold text-[#181D1A] leading-tight truncate">
              {activeItem.label}
            </h1>
          </div>

          {/* Global Search */}
          <div ref={searchRef} className="relative hidden md:block w-64 lg:w-80">
            <Search className="w-3.5 h-3.5 text-[#7D8680] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="global-search"
              name="global-search"
              type="search"
              value={query}
              onFocus={() => results && setSearchOpen(true)}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search patients, ID, invoice, bed..."
              aria-label="Global search"
              className="w-full h-8 pl-8 pr-3 text-[12.5px] bg-[#F7F8F6] border border-[#DDE0DA] rounded-[5px] placeholder:text-[#8A928C] focus:bg-white focus:border-[#2D6A4F] focus:outline-none"
            />
            {searchOpen && query.trim().length >= 2 && (
              <div className="absolute right-0 mt-1.5 w-[360px] bg-white border border-[#D4D8D1] rounded-[6px] shadow-lg overflow-hidden z-50">
                {searchLoading ? (
                  <div className="px-4 py-3 text-[12.5px] text-[#707973]">Searching records...</div>
                ) : totalSearchHits === 0 ? (
                  <div className="px-4 py-4 text-[12.5px] text-[#707973] text-center">
                    No matching records for &ldquo;{query}&rdquo;
                  </div>
                ) : (
                  <div className="max-h-[380px] overflow-y-auto divide-y divide-[#ECEEE9]">
                    {results && results.patients.length > 0 && (
                      <div className="p-1.5">
                        <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#707973]">
                          Patients
                        </div>
                        {results.patients.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setQuery("");
                              router.push(`/patients?search=${encodeURIComponent(p.patient_code)}`);
                            }}
                            className="w-full text-left px-2 py-1.5 rounded-[4px] hover:bg-[#F3F5F1] flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="text-[12.5px] font-medium text-[#181D1A] truncate">
                              {p.full_name}
                            </span>
                            <span className="font-data text-[11px] text-[#707973] shrink-0">
                              {p.patient_code}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {results && results.appointments.length > 0 && (
                      <div className="p-1.5">
                        <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#707973]">
                          Appointments
                        </div>
                        {results.appointments.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setQuery("");
                              router.push(`/appointments?search=${encodeURIComponent(a.appointment_code)}`);
                            }}
                            className="w-full text-left px-2 py-1.5 rounded-[4px] hover:bg-[#F3F5F1] flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="text-[12.5px] text-[#181D1A] truncate">
                              {a.patient_name} · <span className="text-[#707973]">{a.doctor_name}</span>
                            </span>
                            <span className="font-data text-[11px] text-[#707973] shrink-0">
                              {a.appointment_code}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {results && results.admissions.length > 0 && (
                      <div className="p-1.5">
                        <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#707973]">
                          Admissions & Beds
                        </div>
                        {results.admissions.map((adm) => (
                          <button
                            key={adm.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setQuery("");
                              router.push(`/admissions?search=${encodeURIComponent(adm.admission_code)}`);
                            }}
                            className="w-full text-left px-2 py-1.5 rounded-[4px] hover:bg-[#F3F5F1] flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="text-[12.5px] text-[#181D1A] truncate">
                              {adm.patient_name} · {adm.bed_number}
                            </span>
                            <span className="font-data text-[11px] text-[#707973] shrink-0">
                              {adm.admission_code}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {results && results.bills.length > 0 && (
                      <div className="p-1.5">
                        <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#707973]">
                          Invoices
                        </div>
                        {results.bills.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setQuery("");
                              router.push(`/billing?search=${encodeURIComponent(b.invoice_number)}`);
                            }}
                            className="w-full text-left px-2 py-1.5 rounded-[4px] hover:bg-[#F3F5F1] flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="text-[12.5px] text-[#181D1A] truncate">
                              {b.patient_name} · {formatINR(b.total_amount)}
                            </span>
                            <span className="font-data text-[11px] text-[#707973] shrink-0">
                              {b.invoice_number}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Current Date */}
          <div className="hidden xl:flex items-center gap-1.5 px-2.5 h-8 rounded-[5px] bg-[#F7F8F6] border border-[#E5E8E2] text-[12px] text-[#525B55] font-data shrink-0">
            <Calendar className="w-3.5 h-3.5 text-[#707973]" />
            <span>{dateLabel || "—"}</span>
          </div>

          {/* Dark Mode Toggle */}
          <ThemeToggle />

          {/* Notification Bell */}
          <div ref={bellRef} className="relative">
            <button
              type="button"
              onClick={() => setBellOpen((o) => !o)}
              aria-label="Notifications"
              className="relative w-8 h-8 rounded-[5px] border border-[#DDE0DA] bg-white hover:bg-[#F3F5F1] flex items-center justify-center text-[#4D5650] cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {notifications.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#9E3530]" />
              )}
            </button>
            {bellOpen && (
              <div className="absolute right-0 mt-1.5 w-[320px] bg-white border border-[#D4D8D1] rounded-[6px] shadow-lg z-50 overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-[#EAEDE8] flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-[#181D1A]">
                    Operational Alerts
                  </span>
                  <span className="font-data text-[11px] text-[#707973]">
                    {notifications.length} active
                  </span>
                </div>
                <div className="max-h-[300px] overflow-y-auto divide-y divide-[#F0F2EE]">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-6 text-center text-[12.5px] text-[#707973]">
                      No pending operational alerts.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <Link
                        key={n.id}
                        href={n.href}
                        onClick={() => setBellOpen(false)}
                        className="flex items-start gap-2.5 px-3.5 py-2.5 hover:bg-[#F7F8F6]"
                      >
                        {n.type === "danger" && (
                          <AlertCircle className="w-4 h-4 text-[#9E3530] shrink-0 mt-0.5" />
                        )}
                        {n.type === "warning" && (
                          <AlertTriangle className="w-4 h-4 text-[#946212] shrink-0 mt-0.5" />
                        )}
                        {n.type === "info" && (
                          <Info className="w-4 h-4 text-[#2F5575] shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <p className="text-[12.5px] font-medium text-[#181D1A] leading-snug">
                            {n.title}
                          </p>
                          <p className="text-[11.5px] text-[#707973] mt-0.5">{n.detail}</p>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Profile Dropdown */}
          <div ref={profileRef} className="relative pl-2 border-l border-[#E5E8E2]">
            <button
              type="button"
              onClick={() => setProfileOpen((o) => !o)}
              className="flex items-center gap-2 rounded-[5px] py-1 px-1.5 hover:bg-[#F3F5F1] cursor-pointer"
            >
              <span className="w-7 h-7 rounded-[5px] bg-[#E8F0EB] border border-[#C6D8CE] text-[#225C41] text-[11px] font-semibold flex items-center justify-center shrink-0">
                {getInitials(user.name)}
              </span>
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-[12.5px] font-medium text-[#181D1A] whitespace-nowrap">
                  {user.name}
                </div>
                <div className="text-[11px] text-[#707973] whitespace-nowrap">
                  {roleLabel(user.role)}
                </div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-[#707973] hidden sm:block" />
            </button>

            {profileOpen && (
              <div className="absolute right-0 mt-1.5 w-52 bg-white border border-[#D4D8D1] rounded-[6px] shadow-lg py-1 z-50">
                <div className="px-3 py-2 border-b border-[#ECEEE9]">
                  <p className="text-[12.5px] font-semibold text-[#181D1A] truncate">
                    {user.name}
                  </p>
                  <p className="text-[11px] text-[#707973] truncate">{user.email}</p>
                </div>
                <Link
                  href="/settings"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 text-[12.5px] text-[#3F4842] hover:bg-[#F3F5F1]"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Account & Settings
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-3 py-2 text-[12.5px] text-[#9E3530] hover:bg-[#F8E8E7] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6 min-w-0 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
