import { Suspense } from "react";
import { AdmissionsClient } from "@/components/features/admissions/AdmissionsClient";

export default function AdmissionsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-[13px] text-[#707973]">Loading admissions...</div>}>
      <AdmissionsClient />
    </Suspense>
  );
}
