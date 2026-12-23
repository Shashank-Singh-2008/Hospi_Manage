"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("bg-white border border-[#E1E4DE] rounded-[8px]", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 px-4 py-3 border-b border-[#EAEDE8]",
        className
      )}
    >
      <div className="min-w-0">
        <h3 className="text-[13.5px] font-semibold text-[#181D1A] leading-tight truncate">
          {title}
        </h3>
        {subtitle && (
          <p className="text-[12px] text-[#707973] mt-0.5 truncate">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
    </div>
  );
}
