"use client";

import React from "react";
import { cn } from "@/lib/utils";

export type BadgeTone = "good" | "warn" | "bad" | "info" | "neutral";

export function Badge({
  tone = "neutral",
  dot = false,
  className,
  children,
}: {
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const tones: Record<BadgeTone, string> = {
    good: "bg-[#E7F2EC] text-[#225C41] border-[#CBE0D4]",
    warn: "bg-[#F9F0DF] text-[#8A5A10] border-[#EAD6B3]",
    bad: "bg-[#F8E8E7] text-[#96322D] border-[#E8C5C2]",
    info: "bg-[#E8EFF5] text-[#2B4E6E] border-[#C9D8E5]",
    neutral: "bg-[#F0F2EE] text-[#4D5650] border-[#DFE3DC]",
  };
  const dots: Record<BadgeTone, string> = {
    good: "bg-[#2D6A4F]",
    warn: "bg-[#B57A1D]",
    bad: "bg-[#A83B36]",
    info: "bg-[#3A658A]",
    neutral: "bg-[#7A837C]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2 py-0.5 text-[11.5px] font-medium rounded-[4px] border whitespace-nowrap",
        tones[tone],
        className
      )}
    >
      {dot && <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", dots[tone])} />}
      {children}
    </span>
  );
}

export function statusTone(status: string): BadgeTone {
  switch (status) {
    case "Completed":
    case "Available":
    case "Paid":
    case "Active":
      return "good";
    case "Confirmed":
    case "Scheduled":
    case "Admitted":
    case "Transfer":
      return "info";
    case "Partially Paid":
    case "Maintenance":
    case "On Leave":
    case "Observation":
      return "warn";
    case "Cancelled":
    case "No-show":
    case "Unpaid":
    case "Occupied":
    case "Emergency":
      return "bad";
    default:
      return "neutral";
  }
}
