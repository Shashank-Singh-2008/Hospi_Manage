"use client";

import React from "react";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4">
      <div className="min-w-0">
        <h2 className="text-[19px] font-semibold tracking-[-0.015em] text-[#181D1A] leading-tight">
          {title}
        </h2>
        {description && (
          <p className="text-[12.5px] text-[#667069] mt-0.5">{description}</p>
        )}
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>}
    </div>
  );
}
