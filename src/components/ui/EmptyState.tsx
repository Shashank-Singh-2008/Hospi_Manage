"use client";

import React from "react";

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4">
      {icon && (
        <div className="w-10 h-10 rounded-[6px] bg-[#F0F2EE] border border-[#E1E4DE] flex items-center justify-center text-[#707973] mb-3">
          {icon}
        </div>
      )}
      <p className="text-[13.5px] font-semibold text-[#181D1A]">{title}</p>
      {description && (
        <p className="text-[12.5px] text-[#707973] mt-1 max-w-sm">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
