"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/card";
import { CategoryFilter } from "@/components/crm/category-filter";
import { api } from "@/lib/api";
import { BusinessCategory, statusTone } from "@/lib/crm";
import { LEAD_STATUSES, type Lead } from "@/lib/enterprise";
import { Paginated } from "@/lib/types";

export default function PipelinePage() {
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [slug, setSlug] = useState("all");
  const [groups, setGroups] = useState<Record<string, Lead[]>>({});

  function load(cat = slug) {
    Promise.all(
      LEAD_STATUSES.map(([status]) => {
        const p = new URLSearchParams({ status, page_size: "30" });
        if (cat !== "all") p.set("category_slug", cat);
        return api<Paginated<Lead>>(`/api/erp/leads/?${p}`).then((d) => [status, d.results] as const);
      })
    ).then((pairs) => setGroups(Object.fromEntries(pairs)));
  }

  useEffect(() => {
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats);
    load("all");
  }, []);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold text-navy dark:text-white">Lead Pipeline</h1>
      <CategoryFilter categories={cats} value={slug} onChange={(v) => { setSlug(v); load(v); }} />
      <div className="grid gap-3 lg:grid-cols-7 overflow-x-auto">
        {LEAD_STATUSES.map(([status, label]) => (
          <div key={status} className="min-w-[180px] rounded-2xl bg-slate-100 p-3 dark:bg-slate-900">
            <p className="mb-2 text-xs font-bold uppercase">{label}</p>
            <div className="space-y-2">
              {(groups[status] || []).map((l) => (
                <Link key={l.id} href={`/crm/leads/${l.id}`} className="block rounded-xl bg-white p-3 text-sm shadow-sm dark:bg-slate-800">
                  <p className="font-mono text-[10px] text-electric">{l.lead_number}</p>
                  <p className="font-semibold">{l.company_name}</p>
                  <Badge tone={statusTone[l.status]} className="mt-1">{l.heat}</Badge>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
