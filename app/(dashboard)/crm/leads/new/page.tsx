"use client";

import { useRouter } from "next/navigation";
import { LeadForm } from "@/components/crm/lead-form";

export default function NewLeadPage() {
  const router = useRouter();
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-navy dark:text-white">Add New Lead</h1>
        <p className="text-sm text-slate-500">Lead ID is generated automatically after save. Category-specific fields appear after you pick a business category.</p>
      </div>
      <LeadForm onSaved={(lead) => router.push(`/crm/leads/${lead.id}`)} />
    </div>
  );
}
