"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
}

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  className,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const variants = {
    primary:
      "bg-[#2D6A4F] text-white border-[#2D6A4F] hover:bg-[#23553E] hover:border-[#23553E]",
    secondary:
      "bg-white text-[#181D1A] border-[#D8DCD5] hover:bg-[#F3F5F1] hover:border-[#BCC3B8]",
    ghost:
      "bg-transparent text-[#4D5650] border-transparent hover:bg-[#ECEEE9] hover:text-[#181D1A]",
    danger:
      "bg-white text-[#9E3530] border-[#DFBDBB] hover:bg-[#F8E8E7] hover:border-[#CFA09D]",
  };

  const sizes = {
    sm: "h-7 px-2.5 text-[12px] gap-1.5",
    md: "h-9 px-3.5 text-[13px] gap-1.5",
    lg: "h-10 px-4 text-[13.5px] gap-2",
  };

  return (
    <button
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center font-medium rounded-[6px] border transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
      {children}
    </button>
  );
}
