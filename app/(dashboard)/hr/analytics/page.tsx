"use client";

import { useEffect, useState } from "react";
import { SectionBanner } from "@/components/hr/banner";
import { api } from "@/lib/api";
import { kolkataDate } from "@/lib/attendance";

type AttRow = { user: number; check_in?: string | null; status?: string };

function lastSeven() {
  const days: { iso: string; label: string }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const iso = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    const label = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" }).format(d);
    days.push({ iso, label });
  }
  return days;
}

export default function HrAnalyticsPage() {
  const [trend, setTrend] = useState<{ label: string; pct: number; present: number; total: number }[]>([]);
  const [today, setToday] = useState({ present: 0, total: 0, leave: 0, absent: 0 });

  useEffect(() => {
    api<{ rows: AttRow[] }>(`/api/attendance/roster/?date=${kolkataDate()}`)
      .then((d) => {
        const rows = d.rows || [];
        setToday({
          present: rows.filter((r) => r.check_in).length,
          total: rows.length,
          leave: rows.filter((r) => r.status === "leave").length,
          absent: rows.filter((r) => r.status === "absent").length,
        });
      })
      .catch(() => {});
    Promise.all(lastSeven().map(async (day) => {
      try {
        const data = await api<{ rows: AttRow[] }>(`/api/attendance/roster/?date=${day.iso}`);
        const rows = data.rows || [];
        const present = rows.filter((r) => r.check_in).length;
        return { label: day.label, present, total: rows.length, pct: rows.length ? Math.round((present / rows.length) * 100) : 0 };
      } catch {
        return { label: day.label, present: 0, total: 0, pct: 0 };
      }
    })).then(setTrend);
  }, []);

  const pct = today.total ? Math.round((today.present / today.total) * 100) : 0;

  return (
    <div className="space-y-5">
      <SectionBanner title="Analytics" subtitle="Attendance rate for today and the last seven days. Numbers come from the live roster." />
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ["Present", today.present, "text-emerald-600"],
          ["Absent", today.absent, "text-rose-500"],
          ["On leave", today.leave, "text-amber-500"],
          ["Attendance", `${pct}%`, "text-navy"],
        ].map(([label, value, tone]) => (
          <div key={String(label)} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
            <p className="text-xs text-slate-500">{label}</p>
            <p className={`mt-1 text-2xl font-bold ${tone}`}>{value}</p>
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
        <p className="text-sm font-bold text-navy">Attendance trend</p>
        <p className="text-xs text-slate-400">Last 7 days · percent checked in</p>
        <div className="mt-4 flex h-44 items-end gap-3">
          {trend.map((bar, index) => (
            <div key={bar.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[10px] text-slate-400">{bar.pct}%</span>
              <div className={`w-full rounded-t-md ${index === trend.length - 1 ? "bg-blue-700" : "bg-blue-300"}`} style={{ height: `${Math.max(bar.pct, 6)}%` }} />
              <span className="text-[10px] text-slate-400">{bar.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
