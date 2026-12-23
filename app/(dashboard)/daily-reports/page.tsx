"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label, Textarea } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import { getStoredUser } from "@/lib/auth";

type ReportRow = {
  id: number;
  user_id: number;
  name: string;
  employee_id: string;
  role: string;
  body: string;
  updated_at: string;
};

type PendingRow = {
  user_id: number;
  name: string;
  employee_id: string;
  role: string;
};

type DayPayload = {
  date: string;
  scope: "own" | "team" | "all";
  mine: ReportRow | null;
  reports: ReportRow[];
  pending: PendingRow[];
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function isoDate(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function labelDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function roleLabel(role: string) {
  return role.replace(/_/g, " ");
}

export default function DailyReportsPage() {
  const user = getStoredUser();
  const today = isoDate(new Date());
  const [selected, setSelected] = useState(today);
  const [month, setMonth] = useState(() => new Date());
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [data, setData] = useState<DayPayload | null>(null);
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const daySeq = useRef(0);

  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstWeekday = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells = useMemo(
    () => [...Array.from({ length: firstWeekday }, () => 0), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)],
    [firstWeekday, daysInMonth],
  );

  async function loadMonth(next = month) {
    const payload = await api<{ dates: string[] }>(`/api/reports/work/calendar/?year=${next.getFullYear()}&month=${next.getMonth() + 1}`);
    setMarked(new Set(payload.dates || []));
  }

  async function loadDay(date = selected) {
    const seq = ++daySeq.current;
    const payload = await api<DayPayload>(`/api/reports/work/?date=${date}`);
    if (seq !== daySeq.current) return;
    setData(payload);
    setBody(payload.mine?.body || "");
  }

  useEffect(() => {
    loadMonth().catch(() => setMarked(new Set()));
  }, [month]);

  useEffect(() => {
    loadDay(selected).catch((err) => toast.error(err instanceof ApiError ? err.message : "Could not load daily reports"));
  }, [selected]);

  async function save(event: FormEvent) {
    event.preventDefault();
    const text = body.trim();
    if (!text) {
      toast.error("Write the work you did.");
      return;
    }
    setSaving(true);
    try {
      await api("/api/reports/work/", { method: "POST", body: JSON.stringify({ date: selected, body: text }) });
      toast.success("Daily report saved");
      await Promise.all([loadDay(selected), loadMonth()]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save this report");
    } finally {
      setSaving(false);
    }
  }

  const scope = data?.scope || (user?.role === "admin" || user?.role === "md" ? "all" : user?.role === "manager" ? "team" : "own");
  const others = (data?.reports || []).filter((row) => row.user_id !== user?.id);
  const heading =
    scope === "all" ? "Everyone's reports" : scope === "team" ? "Sales team reports" : "My report";

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-electric">Kalpana Traders</p>
        <h1 className="text-2xl font-extrabold text-navy">Daily Reports</h1>
        <p className="text-sm text-slate-500">Write the work you did. Pick a date on the calendar to read that day's report.</p>
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" className="rounded-full border border-slate-200 p-1.5" onClick={() => setMonth(new Date(year, monthIndex - 1, 1))} aria-label="Previous month">
              <ChevronLeft size={16} />
            </button>
            <p className="text-sm font-extrabold text-navy">{MONTHS[monthIndex]} {year}</p>
            <button type="button" className="rounded-full border border-slate-200 p-1.5" onClick={() => setMonth(new Date(year, monthIndex + 1, 1))} aria-label="Next month">
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-400">
            {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((day, index) => {
              if (!day) return <span key={`empty-${index}`} />;
              const value = isoDate(new Date(year, monthIndex, day));
              const isSelected = value === selected;
              const hasReport = marked.has(value);
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setSelected(value)}
                  className={`relative flex h-9 items-center justify-center rounded-xl text-sm font-semibold ${
                    isSelected ? "bg-[#2f6fed] text-white" : value === today ? "border border-[#2f6fed] text-navy" : "text-navy hover:bg-slate-50"
                  }`}
                >
                  {day}
                  {hasReport && !isSelected && <span className="absolute bottom-1 h-1 w-1 rounded-full bg-[#2f6fed]" />}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-500">A dot means a report was saved on that date.</p>
        </div>

        <div className="min-w-0 space-y-4">
          <form onSubmit={save} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-navy">My report</h2>
                <p className="text-sm text-slate-500">{labelDate(selected)}</p>
              </div>
              <Button type="submit" disabled={saving}>{saving ? "Saving…" : data?.mine ? "Update report" : "Save report"}</Button>
            </div>
            <Label>Work done</Label>
            <Textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Write what work you did today"
              className="min-h-[160px]"
            />
          </form>

          {scope !== "own" && (
            <div className="space-y-3">
              <h2 className="text-lg font-extrabold text-navy">{heading}</h2>
              {others.length === 0 && (data?.pending.length || 0) === 0 && (
                <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400 shadow-card">No reports for this date.</p>
              )}
              {others.map((row) => (
                <article key={row.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-navy">{row.name}</p>
                      <p className="text-xs capitalize text-slate-400">{row.employee_id || "—"} · {roleLabel(row.role)}</p>
                    </div>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{row.body}</p>
                </article>
              ))}
              {(data?.pending || []).length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
                  <p className="text-sm font-semibold text-navy">Not submitted</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {data?.pending.map((row) => (
                      <span key={row.user_id} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                        {row.name}{row.employee_id ? ` · ${row.employee_id}` : ""}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
