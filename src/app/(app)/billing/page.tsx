import { Suspense } from "react";
import { BillingClient } from "@/components/features/billing/BillingClient";

export default function BillingPage() {
  return (
    <Suspense fallback={<div className="p-6 text-[13px] text-[#707973]">Loading billing...</div>}>
      <BillingClient />
    </Suspense>
  );
}
