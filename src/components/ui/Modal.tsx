"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = "max-w-xl",
  printable = false,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  printable?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#121916]/45",
        printable ? "print-modal-root" : "no-print"
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={cn(
          "bg-white border border-[#D4D8D1] rounded-[8px] shadow-xl w-full max-h-[90vh] flex flex-col",
          printable && "print-modal-card",
          maxWidth
        )}
      >
        <div
          className={cn(
            "flex items-start justify-between gap-4 px-5 py-3.5 border-b border-[#E7EAE4]",
            printable && "no-print"
          )}
        >
          <div className="min-w-0">
            <h3 id="modal-title" className="text-[15px] font-semibold text-[#181D1A]">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[12px] text-[#707973] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#707973] hover:text-[#181D1A] p-1 rounded-[5px] hover:bg-[#F0F2EE] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div
          className={cn(
            "px-5 py-4 overflow-y-auto flex-1",
            printable && "print-modal-body"
          )}
        >
          {children}
        </div>
        {footer && (
          <div
            className={cn(
              "flex items-center justify-end gap-2 px-5 py-3 border-t border-[#E7EAE4] bg-[#F7F8F6] rounded-b-[8px]",
              printable && "no-print"
            )}
          >
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
