"use client";

import { useEffect, useState } from "react";
import { SectionBanner } from "@/components/hr/banner";
import { api } from "@/lib/api";

type Rules = {
  morning_time?: string;
  evening_time?: string;
  grace_minutes?: number;
  half_day_hours?: string | number;
  require_gps?: boolean;
};

export default function HrSettingsPage() {
  const [rules, setRules] = useState<Rules | null>(null);

  useEffect(() => {
    api<Rules>("/api/attendance/settings/").then(setRules).catch(() => setRules(null));
  }, []);

  const items = [
    ["Office in", String(rules?.morning_time || "—").slice(0, 5)],
    ["Office out", String(rules?.evening_time || "—").slice(0, 5)],
    ["Grace", rules ? `${rules.grace_minutes ?? 0} min` : "—"],
    ["Half day", rules ? `${rules.half_day_hours} h` : "—"],
    ["GPS required", rules ? (rules.require_gps ? "Yes" : "No") : "—"],
  ];

  return (
    <div className="space-y-5">
      <SectionBanner title="Settings" subtitle="Attendance rules used for late marks and half days. Company-wide settings stay with Admin." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {items.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-1 text-xl font-bold text-navy">{value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
