"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Lock, Mail, AlertCircle, ShieldCheck } from "lucide-react";
import { Button, Field, Input, Modal, ThemeToggle } from "@/components/ui";
import { useToast } from "@/components/ui/ToastProvider";
import { DEMO_ACCOUNTS } from "@/config/navigation";

export function LoginForm() {
  const router = useRouter();
  const { notify } = useToast();

  const [email, setEmail] = useState("admin@carewell.in");
  const [password, setPassword] = useState("Admin@123");
  const [remember, setRemember] = useState(true);
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [forgotOpen, setForgotOpen] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Enter a valid hospital staff email address.");
      return;
    }
    if (password.length < 4) {
      setError("Enter your password (minimum 4 characters).");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmedEmail, password, remember }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign-in failed. Verify your credentials.");
        return;
      }
      notify(`Welcome back, ${data.user.name}`);
      router.push("/");
      router.refresh();
    } catch {
      setError("Network error. Please verify the server is running and retry.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12 bg-[#F7F8F6]">
      {/* Left Institutional Brand Column */}
      <section className="lg:col-span-5 xl:col-span-5 bg-[#15221D] text-[#E6ECE9] p-8 sm:p-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#23362E]">
        <div>
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-[5px] bg-[#2D6A4F] text-white flex items-center justify-center shrink-0">
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
                <path d="M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5z" />
              </svg>
            </span>
            <div className="leading-tight">
              <div className="text-[15px] font-semibold tracking-[-0.01em] text-white">
                Carewell Hospital
              </div>
              <div className="text-[10.5px] uppercase tracking-[0.08em] text-[#8EA299]">
                Administration Platform
              </div>
            </div>
          </div>

          <div className="mt-12 lg:mt-20">
            <p className="text-[11px] font-data uppercase tracking-[0.1em] text-[#7EB89C] mb-3">
              Internal Staff Portal
            </p>
            <h1 className="text-[26px] sm:text-[32px] font-semibold tracking-[-0.025em] leading-[1.18] text-white max-w-[16ch]">
              Unified clinical & administrative operations.
            </h1>
            <p className="text-[13.5px] text-[#9FB0A8] mt-4 max-w-[40ch] leading-relaxed">
              Manage patient registration, outpatient scheduling, ward occupancy, inpatient
              admissions, GST billing, and operational reporting from one console.
            </p>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#263A32]">
          <div className="grid grid-cols-3 gap-4">
            <div>
              <div className="font-data text-[20px] font-medium text-white">34</div>
              <div className="text-[11.5px] text-[#8EA299] mt-0.5">Beds tracked</div>
            </div>
            <div>
              <div className="font-data text-[20px] font-medium text-white">7</div>
              <div className="text-[11.5px] text-[#8EA299] mt-0.5">Departments</div>
            </div>
            <div>
              <div className="font-data text-[20px] font-medium text-white">24×7</div>
              <div className="text-[11.5px] text-[#8EA299] mt-0.5">Operations</div>
            </div>
          </div>
          <div className="mt-6 flex items-center gap-2 text-[11.5px] text-[#7E9289]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#68B692] shrink-0" />
            <span>Authorized hospital personnel only. All actions are logged.</span>
          </div>
        </div>
      </section>

      {/* Right Sign-In Column */}
      <section className="relative lg:col-span-7 xl:col-span-7 flex items-center justify-center p-6 sm:p-12">
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
          <ThemeToggle />
        </div>
        <div className="w-full max-w-[400px]">
          <div className="mb-7">
            <h2 className="text-[21px] font-semibold tracking-[-0.02em] text-[#181D1A]">
              Staff sign in
            </h2>
            <p className="text-[13px] text-[#667069] mt-1">
              Enter your assigned hospital email and password to continue.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="bg-white border border-[#E1E4DE] rounded-[8px] p-6 space-y-4"
            noValidate
          >
            {error && (
              <div
                className="flex items-start gap-2 px-3 py-2.5 rounded-[5px] bg-[#F8E8E7] border border-[#E8C5C2] text-[#8A2C27] text-[12.5px]"
                role="alert"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <Field label="Staff Email" htmlFor="login-email" required>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#808983] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  id="login-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@carewell.in"
                  autoComplete="email"
                  className="pl-9"
                  required
                />
              </div>
            </Field>

            <Field label="Password" htmlFor="login-password" required>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#808983] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  id="login-password"
                  type={showPass ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="pl-9 pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPass((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#707973] hover:text-[#181D1A] cursor-pointer"
                  aria-label={showPass ? "Hide password" : "Show password"}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </Field>

            <div className="flex items-center justify-between pt-0.5">
              <label className="flex items-center gap-2 text-[12.5px] text-[#4D5650] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="w-3.5 h-3.5 accent-[#2D6A4F] rounded"
                />
                Remember me
              </label>
              <button
                type="button"
                onClick={() => setForgotOpen(true)}
                className="text-[12.5px] font-medium text-[#2D6A4F] hover:underline cursor-pointer"
              >
                Forgot password?
              </button>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={loading}
              className="w-full mt-1"
            >
              Sign in to dashboard
            </Button>
          </form>

          {/* Subtle role switcher for demo credentials */}
          <div className="mt-5 p-3.5 bg-[#EFF2ED] border border-[#DCE0D8] rounded-[6px]">
            <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#667069] mb-2">
              Demo Staff Credentials
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => {
                const isSelected = email.trim().toLowerCase() === acc.email.toLowerCase();
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pass);
                      setError("");
                    }}
                    className={`px-2 py-1.5 text-[12px] font-medium rounded-[4px] border cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-[#E8F0EB] border-[#2D6A4F] text-[#1E523A]"
                        : "bg-white border-[#D4D8D1] text-[#3F4842] hover:border-[#2D6A4F] hover:text-[#2D6A4F]"
                    }`}
                  >
                    {acc.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 font-data text-[11px] text-[#707973] truncate">
              {email} · Password pre-filled for verification
            </p>
          </div>
        </div>
      </section>

      <Modal
        open={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Password Reset Assistance"
        maxWidth="max-w-md"
        footer={
          <Button variant="primary" onClick={() => setForgotOpen(false)}>
            Understood
          </Button>
        }
      >
        <div className="space-y-3 text-[13px] text-[#4D5650] leading-relaxed">
          <p>
            For clinical security and audit compliance, hospital staff password resets are managed
            exclusively by the IT Administration desk.
          </p>
          <div className="p-3 rounded-[5px] bg-[#F7F8F6] border border-[#E1E4DE] space-y-1">
            <div className="text-[12px] font-semibold text-[#181D1A]">IT Helpdesk Contact</div>
            <div className="font-data text-[12px] text-[#4D5650]">it-support@carewell.in</div>
            <div className="font-data text-[12px] text-[#4D5650]">Ext. 2401 · +91 522 4018 240</div>
          </div>
          <p className="text-[12px] text-[#707973]">
            Signed-in staff can update their own password anytime under <strong>Settings</strong>.
          </p>
        </div>
      </Modal>
    </div>
  );
}
