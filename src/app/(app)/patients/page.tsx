import { Suspense } from "react";
import { PatientsClient } from "@/components/features/patients/PatientsClient";

export default function PatientsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-[13px] text-[#707973]">Loading patients...</div>}>
      <PatientsClient />
    </Suspense>
  );
}
