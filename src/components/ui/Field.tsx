"use client";

import React from "react";
import { cn } from "@/lib/utils";

const inputBase =
  "w-full h-9 px-2.5 text-[13px] text-[#181D1A] bg-white border border-[#D4D8D1] rounded-[6px] placeholder:text-[#909892] focus:border-[#2D6A4F] focus:outline-none focus:ring-1 focus:ring-[#2D6A4F]/30 disabled:bg-[#F3F5F1] disabled:text-[#707973]";

export function Field({
  label,
  required,
  error,
  hint,
  htmlFor,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  htmlFor?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1 min-w-0", className)}>
      <label
        htmlFor={htmlFor}
        className="text-[12px] font-medium text-[#3F4842] tracking-[0.01em]"
      >
        {label}
        {required && <span className="text-[#9E3530] ml-0.5">*</span>}
      </label>
      {children}
      {error && <p className="text-[11.5px] text-[#9E3530]">{error}</p>}
      {!error && hint && <p className="text-[11.5px] text-[#707973]">{hint}</p>}
    </div>
  );
}

export function Input({ className, ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputBase, className)} {...props} />;
}

export function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(inputBase, "pl-2.5 pr-8 cursor-pointer", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full min-h-[72px] p-2.5 text-[13px] text-[#181D1A] bg-white border border-[#D4D8D1] rounded-[6px] placeholder:text-[#909892] focus:border-[#2D6A4F] focus:outline-none focus:ring-1 focus:ring-[#2D6A4F]/30 resize-y",
        className
      )}
      {...props}
    />
  );
}
