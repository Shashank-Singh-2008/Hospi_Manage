import { Suspense } from "react";
import { AppointmentsClient } from "@/components/features/appointments/AppointmentsClient";

export default function AppointmentsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-[13px] text-[#707973]">Loading appointments...</div>}>
      <AppointmentsClient />
    </Suspense>
  );
}
