"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/card";
import { GpsMap } from "@/components/attendance/gps-map";
import { AttendanceProductivityTab } from "@/components/attendance/productivity-tab";
import { AttendanceMonthSheetTab } from "@/components/attendance/month-sheet-tab";
import { api, downloadFile } from "@/lib/api";
import { captureGps, formatMinutes, kolkataDate, loadLocalAttendanceRules, processFromTimes, readPunch, saveLocalAttendanceRules, writePunch, type DayProcess } from "@/lib/attendance";
import { canConfigureAttendance, canReviewAttendance, getStoredUser } from "@/lib/auth";
import { formatDate, formatDateTime, formatTime, todayISO } from "@/lib/utils";

type EventRow = {
  id: number;
  event_type: string;
  marked_at: string;
  latitude?: string | null;
  longitude?: string | null;
  accuracy_m?: number | null;
  address?: string;
  distance_m?: number | null;
  inside_geofence?: boolean;
  gps_status?: string;
  office_name?: string;
  office_lat?: string | null;
  office_lng?: string | null;
  flagged?: boolean;
  flag_reason?: string;
  source?: string;
};

type Settings = {
  morning_time: string;
  midday_time: string;
  evening_time: string;
  grace_minutes: number;
  early_checkout_grace_minutes: number;
  half_day_hours: string;
  require_gps: boolean;
  max_accuracy_m: number;
  allow_correction_requests: boolean;
  morning_open: string;
  morning_close: string;
  midday_open: string;
  midday_close: string;
  evening_open: string;
  evening_close: string;
  geocoding_provider: string;
};

const DEFAULT_SETTINGS: Settings = {
  morning_time: "09:00:00",
  midday_time: "13:00:00",
  evening_time: "17:00:00",
  grace_minutes: 15,
  early_checkout_grace_minutes: 15,
  half_day_hours: "4",
  require_gps: true,
  max_accuracy_m: 100,
  allow_correction_requests: true,
  morning_open: "06:00:00",
  morning_close: "23:59:00",
  midday_open: "11:00:00",
  midday_close: "16:00:00",
  evening_open: "16:00:00",
  evening_close: "23:59:00",
  geocoding_provider: "auto",
};

type Office = {
  id: number;
  name: string;
  address: string;
  latitude: string;
  longitude: string;
  radius_m: number;
  is_active: boolean;
};

type ProcessInfo = DayProcess & {
  status?: string;
  check_in?: string | null;
  midday?: string | null;
  check_out?: string | null;
  working_minutes?: number;
  late_minutes?: number;
  early_checkout_minutes?: number;
  scheduled?: { office_start: string; midday: string; office_close: string; grace_minutes: number; half_day_hours: number };
};

type HistoryRow = {
  id: number;
  date: string;
  check_in: string | null;
  check_out: string | null;
  midday_at?: string | null;
  status: string;
  working_minutes?: number;
  is_late?: boolean;
  late_minutes?: number;
  early_checkout_minutes?: number;
  process?: ProcessInfo;
};

type RosterRow = {
  id: number | null;
  user: number;
  user_name: string;
  employee_id: string | null;
  user_role: string;
  department: string;
  date: string;
  check_in: string | null;
  midday_at: string | null;
  check_out: string | null;
  morning_event: EventRow | null;
  midday_event: EventRow | null;
  evening_event: EventRow | null;
  working_minutes: number;
  is_late: boolean;
  late_minutes: number;
  early_checkout_minutes?: number;
  missing_events: string;
  gps_status: string;
  status: string;
  process?: ProcessInfo;
  office_name: string;
};

type Correction = {
  id: number;
  user_name: string;
  employee_id: string;
  date: string;
  event_type: string;
  reason: string;
  status: string;
  remarks: string;
  requested_time: string | null;
};

const statusTone: Record<string, "green" | "rose" | "amber" | "slate" | "blue"> = {
  present: "green",
  full_day: "green",
  in_progress: "amber",
  absent: "rose",
  leave: "amber",
  half_day: "blue",
  holiday: "slate",
  weekly_off: "slate",
  unmarked: "slate",
  ok: "green",
  outside: "rose",
  inaccurate: "amber",
  suspect: "amber",
  unavailable: "slate",
};

function t5(v?: string | null) {
  return v ? String(v).slice(0, 5) : "—";
}

function ProcessBadges({ process }: { process?: ProcessInfo | null }) {
  if (!process) return null;
  return (
    <div className="flex flex-wrap gap-1">
      <Badge tone={statusTone[process.day_type] || (process.status ? statusTone[process.status] : undefined) || "slate"}>{process.label}</Badge>
      {process.flags.map((f) => (
        <Badge key={f.code} tone={f.code === "late" || f.code === "early_checkout" ? "amber" : "slate"}>
          {f.label}
        </Badge>
      ))}
    </div>
  );
}

export default function AttendancePage() {
  const router = useRouter();
  const user = getStoredUser();
  const role = user?.role;
  const isReviewer = canReviewAttendance(role);
  const isConfig = canConfigureAttendance(role);
  const [tab, setTab] = useState<"today" | "roster" | "history" | "corrections" | "settings" | "reports" | "productivity" | "sheet">("today");
  const [clock, setClock] = useState(new Date());
  const [date, setDate] = useState(kolkataDate());
  const [busy, setBusy] = useState<string | null>(null);
  const [gpsPreview, setGpsPreview] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [todayPayload, setTodayPayload] = useState<{
    attendance: {
      check_in?: string;
      check_out?: string;
      midday_at?: string;
      status?: string;
      is_late?: boolean;
      late_minutes?: number;
      early_checkout_minutes?: number;
      working_minutes?: number;
      missing_events?: string;
      process?: ProcessInfo;
    } | null;
    events: EventRow[];
    settings: Settings | null;
    offices: Office[];
    server_time?: string;
  } | null>(null);
  const [roster, setRoster] = useState<{ counts: Record<string, number>; rows: RosterRow[] } | null>(null);
  const [filters, setFilters] = useState({ employee: "", role: "", status: "", office: "" });
  const [detail, setDetail] = useState<EventRow | null>(null);
  const [history, setHistory] = useState<{
    rows: HistoryRow[];
    events: EventRow[];
  } | null>(null);
  const [corrections, setCorrections] = useState<Correction[]>([]);
  const [corrForm, setCorrForm] = useState({ date: todayISO(), event_type: "check_in", reason: "", requested_time: "" });
  const [offices, setOffices] = useState<Office[]>([]);
  const [settings, setSettings] = useState<Settings>(() => loadLocalAttendanceRules(DEFAULT_SETTINGS));
  const [officeForm, setOfficeForm] = useState({ name: "Kalpana Traders", address: "", latitude: "", longitude: "", radius_m: "150" });
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [summary, setSummary] = useState<{ rows: { user: number; name: string; employee_id: string; present: number; absent: number; leave: number; half_day: number; late?: number }[] } | null>(null);

  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (role === "dealer") {
      router.replace("/portal");
      return;
    }
    loadToday();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, router]);

  useEffect(() => {
    if (isReviewer && (tab === "roster" || tab === "today")) loadRoster();
    if (tab === "history") loadHistory();
    if (tab === "corrections") loadCorrections();
    if (tab === "settings" && isConfig) loadSettings();
    if (tab === "reports") {
      api(`/api/attendance/summary/?year=${year}&month=${month}`).then((d) => setSummary(d as typeof summary)).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, date, year, month, filters.employee, filters.role, filters.status, filters.office]);

  async function loadToday() {
    const data = await api<typeof todayPayload>("/api/attendance/today/").catch(() => null);
    setTodayPayload(data);
    if (data?.settings) setSettings(data.settings);
    if (data?.offices) setOffices(data.offices);
  }

  function countsFrom(rows: RosterRow[]) {
    const counts: Record<string, number> = {
      total: rows.length,
      present: 0,
      absent: 0,
      leave: 0,
      half_day: 0,
      unmarked: 0,
      full_day: 0,
      in_progress: 0,
      late: 0,
      early: 0,
    };
    for (const r of rows) {
      counts[r.status] = (counts[r.status] || 0) + 1;
      const day = (r.process || processFromTimes(r.check_in, r.check_out, r.status)).day_type;
      if (day === "full_day") counts.full_day += 1;
      if (day === "in_progress") counts.in_progress += 1;
      if (r.is_late) counts.late += 1;
    }
    return counts;
  }

  async function loadRoster() {
    const q = new URLSearchParams({ date });
    if (filters.role) q.set("role", filters.role);
    if (filters.status) q.set("status", filters.status);
    if (filters.office) q.set("office", filters.office);
    if (filters.employee) q.set("employee", filters.employee);
    const local = readPunch();
    const me = getStoredUser();
    try {
      const d = await api<{ counts: Record<string, number>; rows: RosterRow[] }>(`/api/attendance/roster/?${q}`);
      let rows = d.rows || [];
      if (local?.checkIn && me?.id && local.date === date && !rows.some((r) => r.user === me.id && r.check_in)) {
        rows = rows.map((r) =>
          r.user === me.id
            ? {
                ...r,
                check_in: r.check_in || local.checkIn,
                check_out: r.check_out || local.checkOut || null,
                status: r.status === "unmarked" ? "present" : r.status,
                process: processFromTimes(r.check_in || local.checkIn, r.check_out || local.checkOut, "present"),
              }
            : r
        );
      }
      setRoster({ counts: { ...countsFrom(rows), ...(d.counts || {}) }, rows });
      return;
    } catch {
      /* fallback below */
    }
    try {
      const users = await api<{ results?: { id: number; name: string; employee_id?: string; role: string }[] }>(`/api/auth/users/?page_size=200`);
      const att = await api<{ results?: HistoryRow[] }>(`/api/attendance/?page_size=200&date=${date}`).catch(() => ({ results: [] as HistoryRow[] }));
      const byUser: Record<number, HistoryRow> = {};
      for (const r of att.results || []) {
        if (String((r as HistoryRow & { date?: string }).date || date) === date) byUser[(r as HistoryRow & { user?: number }).user || 0] = r;
      }
      const rows: RosterRow[] = (users.results || [])
        .filter((u) => u.role !== "dealer")
        .filter((u) => !filters.role || u.role === filters.role)
        .map((u) => {
          const rec = byUser[u.id];
          const check_in = rec?.check_in || (me?.id === u.id ? local?.checkIn || null : null);
          const check_out = rec?.check_out || (me?.id === u.id ? local?.checkOut || null : null);
          const status = rec?.status || (check_in ? "present" : "unmarked");
          return {
            id: rec?.id ?? null,
            user: u.id,
            user_name: u.name,
            employee_id: u.employee_id || null,
            user_role: u.role,
            department: "",
            date,
            check_in,
            midday_at: rec?.midday_at || null,
            check_out,
            morning_event: null,
            midday_event: null,
            evening_event: null,
            working_minutes: rec?.working_minutes || 0,
            is_late: Boolean(rec?.is_late),
            late_minutes: rec?.late_minutes || 0,
            missing_events: "",
            gps_status: "",
            status,
            process: processFromTimes(check_in, check_out, status),
            office_name: "",
          };
        });
      setRoster({ counts: countsFrom(rows), rows });
    } catch {
      setRoster({ counts: countsFrom([]), rows: [] });
    }
  }

  async function loadHistory() {
    const from = (() => {
      const d = new Date();
      d.setDate(d.getDate() - 90);
      return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    })();
    const local = readPunch();
    const localRow: HistoryRow[] =
      local?.checkIn
        ? [
            {
              id: -1,
              date: local.date,
              check_in: local.checkIn,
              check_out: local.checkOut || null,
              midday_at: null,
              status: "present",
              working_minutes: 0,
              process: processFromTimes(local.checkIn, local.checkOut, "present"),
            },
          ]
        : [];
    try {
      const d = await api<{ rows?: HistoryRow[]; events?: EventRow[] }>(`/api/attendance/history/?from=${from}`);
      const rows: HistoryRow[] = (d.rows || []).map((r) => ({
        ...r,
        process: r.process || processFromTimes(r.check_in, r.check_out, r.status),
      }));
      const merged = localRow.filter((l) => !rows.some((r) => r.date === l.date)).concat(rows);
      setHistory({ rows: merged, events: d.events || [] });
      return;
    } catch {
      /* list fallback */
    }
    try {
      const d = await api<{ results?: HistoryRow[] }>(`/api/attendance/?page_size=60`);
      const rows: HistoryRow[] = (d.results || []).map((r) => ({
        ...r,
        process: r.process || processFromTimes(r.check_in, r.check_out, r.status),
      }));
      const merged = localRow.filter((l) => !rows.some((r) => r.date === l.date)).concat(rows);
      setHistory({ rows: merged, events: [] });
    } catch {
      setHistory({ rows: localRow, events: [] });
    }
  }

  function loadCorrections() {
    api<Correction[]>("/api/attendance/corrections/")
      .then(setCorrections)
      .catch(() => setCorrections([]));
  }

  async function loadSettings() {
    const s = await api<Settings>("/api/attendance/settings/").catch(() => null);
    setSettings(s && s.morning_time ? s : DEFAULT_SETTINGS);
    const o = await api<Office[]>("/api/attendance/offices/").catch(() => []);
    setOffices(Array.isArray(o) ? o : []);
  }

  const eventsByType = useMemo(() => {
    const map: Record<string, EventRow> = {};
    for (const e of todayPayload?.events || []) map[e.event_type] = e;
    return map;
  }, [todayPayload]);

  async function previewGps() {
    try {
      const g = await captureGps();
      setGpsPreview({ lat: g.latitude, lng: g.longitude, acc: g.accuracy });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "GPS failed");
    }
  }

  async function punch(eventType: "check_in" | "midday" | "check_out") {
    setBusy(eventType);
    try {
      let gps: Record<string, unknown> = { event_type: eventType };
      try {
        const g = await captureGps();
        setGpsPreview({ lat: g.latitude, lng: g.longitude, acc: g.accuracy });
        gps = {
          event_type: eventType,
          latitude: g.latitude,
          longitude: g.longitude,
          accuracy: g.accuracy,
        };
      } catch {
        /* GPS optional until office pin is saved */
      }

      const path =
        eventType === "check_out"
          ? "/api/attendance/check_out/"
          : eventType === "midday"
            ? "/api/attendance/midday/"
            : "/api/attendance/check_in/";

      let ok = false;
      try {
        await api(path, { method: "POST", body: JSON.stringify(gps) });
        ok = true;
      } catch {
        ok = false;
      }

      const clock = new Date().toLocaleTimeString("en-GB", { hour12: false, timeZone: "Asia/Kolkata" }).slice(0, 8);
      if (eventType === "check_in" || eventType === "check_out") {
        const prev = readPunch();
        writePunch(
          {
            date: kolkataDate(),
            checkIn: eventType === "check_in" ? clock : prev?.checkIn || clock,
            checkOut: eventType === "check_out" ? clock : prev?.checkOut,
            lat: typeof gps.latitude === "number" ? gps.latitude : prev?.lat,
            lng: typeof gps.longitude === "number" ? gps.longitude : prev?.lng,
            accuracy: typeof gps.accuracy === "number" ? gps.accuracy : prev?.accuracy,
          },
          true
        );
      }
      if (!ok) {
        setTodayPayload((prev) => ({
          attendance: {
            ...(prev?.attendance || {}),
            status: "present",
            check_in: eventType === "check_in" ? clock : prev?.attendance?.check_in,
            midday_at: eventType === "midday" ? clock : prev?.attendance?.midday_at,
            check_out: eventType === "check_out" ? clock : prev?.attendance?.check_out,
          },
          events: prev?.events || [],
          settings: prev?.settings || null,
          offices: prev?.offices || [],
        }));
        toast.success(`${eventType.replace("_", " ")} time ${clock} saved on this screen. Server sync pending.`);
        return;
      }

      toast.success("Attendance recorded");
      await loadToday();
      if (isReviewer) loadRoster();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not mark attendance");
    } finally {
      setBusy(null);
    }
  }

  async function mark(userId: number, status: string) {
    await api("/api/attendance/mark/", { method: "POST", body: JSON.stringify({ user: userId, date, status }) });
    toast.success("Attendance updated");
    loadRoster();
  }

  async function submitCorrection(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/attendance/corrections/", {
        method: "POST",
        body: JSON.stringify({
          ...corrForm,
          requested_time: corrForm.requested_time || null,
        }),
      });
      toast.success("Correction request submitted");
      setCorrForm({ ...corrForm, reason: "" });
      loadCorrections();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
    }
  }

  async function reviewCorr(id: number, decision: "approve" | "reject") {
    const remarks = window.prompt(decision === "approve" ? "Approval remarks (optional)" : "Rejection remarks") || "";
    try {
      await api(`/api/attendance/corrections/${id}/review/`, {
        method: "POST",
        body: JSON.stringify({ decision, remarks }),
      });
      toast.success(decision === "approve" ? "Approved" : "Rejected");
      loadCorrections();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Review failed");
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    const timeKeys: (keyof Settings)[] = [
      "morning_time",
      "midday_time",
      "evening_time",
      "morning_open",
      "morning_close",
      "midday_open",
      "midday_close",
      "evening_open",
      "evening_close",
    ];
    const payload: Settings = { ...settings };
    for (const key of timeKeys) {
      const raw = String(payload[key] || "");
      payload[key] = (raw.length === 5 ? `${raw}:00` : raw.slice(0, 8)) as never;
    }
    saveLocalAttendanceRules(payload);
    setSettings(payload);
    try {
      await api("/api/attendance/rules/", { method: "PUT", body: JSON.stringify(payload) });
      toast.success("Attendance rules saved");
    } catch (err) {
      try {
        await api("/api/attendance/settings/", { method: "PATCH", body: JSON.stringify(payload) });
        toast.success("Attendance rules saved");
      } catch {
        toast.success("Rules is browser mein save ho gaye. Server kal GPS deploy ke baad sync hoga.");
      }
    }
  }

  async function saveOffice(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/attendance/offices/", {
        method: "POST",
        body: JSON.stringify({
          ...officeForm,
          latitude: Number(Number(officeForm.latitude).toFixed(7)),
          longitude: Number(Number(officeForm.longitude).toFixed(7)),
          radius_m: Number(officeForm.radius_m),
        }),
      });
      toast.success("Office location saved");
      loadSettings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save office");
    }
  }

  const s = todayPayload?.settings || settings || DEFAULT_SETTINGS;
  const cards = [
    {
      key: "check_in" as const,
      title: "Morning Check-in",
      scheduled: s?.morning_time,
      window: s ? `${t5(s.morning_open)}–${t5(s.morning_close)}` : "",
      event: eventsByType.check_in,
      label: "Check In",
    },
    {
      key: "midday" as const,
      title: "Midday Verification",
      scheduled: s?.midday_time,
      window: s ? `${t5(s.midday_open)}–${t5(s.midday_close)}` : "",
      event: eventsByType.midday,
      label: "Mark Midday Attendance",
    },
    {
      key: "check_out" as const,
      title: "Evening Check-out",
      scheduled: s?.evening_time,
      window: s ? `${t5(s.evening_open)}–${t5(s.evening_close)}` : "",
      event: eventsByType.check_out,
      label: "Check Out",
    },
  ];

  const tabs: { id: typeof tab; label: string; show?: boolean }[] = [
    { id: "today", label: "My attendance" },
    { id: "roster", label: "Team dashboard", show: isReviewer },
    { id: "sheet", label: "Attendance Sheet", show: isReviewer },
    { id: "productivity", label: "Productivity" },
    { id: "history", label: "History" },
    { id: "corrections", label: "Corrections" },
    { id: "reports", label: "Reports", show: isReviewer },
    { id: "settings", label: "Settings", show: isConfig },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-navy">{isReviewer ? "Attendance" : "My Attendance"}</h1>
        <p className="text-sm text-slate-500">GPS check-in, midday verification and check-out · Asia/Kolkata</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs
          .filter((t) => t.show !== false)
          .map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-full px-3 py-1.5 text-sm font-semibold ${tab === t.id ? "bg-navy text-white" : "bg-white text-slate-600 shadow-card"}`}
            >
              {t.label}
            </button>
          ))}
      </div>

      {tab === "productivity" && <AttendanceProductivityTab />}
      {tab === "sheet" && isReviewer && <AttendanceMonthSheetTab />}

      {tab === "today" && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="stat-card">
              <p className="text-xs font-semibold uppercase text-slate-500">Now</p>
              <p className="text-xl font-extrabold text-navy">{clock.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
            </div>
            <div className="stat-card">
              <p className="text-xs font-semibold uppercase text-slate-500">Employee</p>
              <p className="font-bold text-navy">{user?.name}</p>
              <p className="text-xs text-slate-500">{user?.employee_id}</p>
            </div>
            <div className="stat-card">
              <p className="text-xs font-semibold uppercase text-slate-500">GPS preview</p>
              {gpsPreview ? (
                <p className="text-sm">
                  {gpsPreview.lat.toFixed(5)}, {gpsPreview.lng.toFixed(5)}
                  <span className="block text-xs text-slate-500">Accuracy {Math.round(gpsPreview.acc)} m</span>
                </p>
              ) : (
                <Button size="sm" variant="outline" onClick={previewGps}>
                  Read location
                </Button>
              )}
            </div>
            <div className="stat-card">
              <p className="text-xs font-semibold uppercase text-slate-500">Today</p>
              <p className="font-bold">{todayPayload?.attendance?.process?.label || todayPayload?.attendance?.status || "Not marked"}</p>
              <p className="text-xs text-slate-500">Worked {todayPayload?.attendance?.process?.working_label || formatMinutes(todayPayload?.attendance?.working_minutes)}</p>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-4 shadow-card">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold text-navy">Day process</h2>
              <ProcessBadges process={todayPayload?.attendance?.process} />
            </div>
            <div className="grid gap-3 sm:grid-cols-4 text-sm">
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-500">Check-in time</p>
                <p className="font-bold text-navy">{t5(todayPayload?.attendance?.process?.check_in || todayPayload?.attendance?.check_in)}</p>
                <p className="text-xs text-slate-400">Office {t5(s?.morning_time)}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-500">Midday time</p>
                <p className="font-bold text-navy">{t5(todayPayload?.attendance?.process?.midday || todayPayload?.attendance?.midday_at)}</p>
                <p className="text-xs text-slate-400">Due {t5(s?.midday_time)}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-500">Check-out time</p>
                <p className="font-bold text-navy">{t5(todayPayload?.attendance?.process?.check_out || todayPayload?.attendance?.check_out)}</p>
                <p className="text-xs text-slate-400">Office {t5(s?.evening_time)}</p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-500">Working hours</p>
                <p className="font-bold text-navy">{todayPayload?.attendance?.process?.working_label || "—"}</p>
                <p className="text-xs text-slate-400">Half day below {s?.half_day_hours || 4}h</p>
              </div>
            </div>
          </div>

          {!offices.length && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <p>Office GPS pin save nahi hai. Settings tab mein office location add karo.</p>
              {isConfig && (
                <Button size="sm" onClick={() => setTab("settings")}>
                  Open Settings
                </Button>
              )}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-3">
            {cards.map((c) => (
              <div key={c.key} className="rounded-2xl bg-white p-4 shadow-card">
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-navy">{c.title}</h2>
                    <p className="text-xs text-slate-500">
                      Scheduled {t5(c.scheduled)} · Window {c.window}
                    </p>
                  </div>
                  {c.event ? <Badge tone="green">Marked</Badge> : <Badge tone="slate">Pending</Badge>}
                </div>
                {c.event ? (
                  <div className="space-y-1 text-sm">
                    <p>Actual: {formatDateTime(c.event.marked_at)}</p>
                    <p className="text-slate-500">{c.event.address || "Address unavailable"}</p>
                    <p className="text-xs text-slate-500">
                      GPS {c.event.gps_status}
                      {c.event.distance_m != null ? ` · ${Math.round(c.event.distance_m)} m from office` : ""}
                      {c.event.accuracy_m != null ? ` · ±${Math.round(c.event.accuracy_m)} m` : ""}
                    </p>
                    <Button size="sm" variant="outline" onClick={() => setDetail(c.event!)}>
                      Location details
                    </Button>
                  </div>
                ) : (
                  <Button className="w-full" disabled={Boolean(busy)} onClick={() => punch(c.key)}>
                    {busy === c.key ? "Reading GPS…" : c.label}
                  </Button>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "roster" && isReviewer && (
        <>
          <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 shadow-card">
            <div>
              <Label>Date</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <Label>Role</Label>
              <Select value={filters.role} onChange={(e) => setFilters({ ...filters, role: e.target.value })}>
                <option value="">All</option>
                {["sales", "accountant", "hr", "manager", "technician", "digital_marketing", "counselling"].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
                <option value="">All</option>
                {["present", "absent", "leave", "half_day", "unmarked"].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </Select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
            {[
              ["Employees", roster?.counts?.total ?? 0],
              ["Full day", roster?.counts?.full_day ?? 0],
              ["Half day", roster?.counts?.half_day ?? 0],
              ["In progress", roster?.counts?.in_progress ?? 0],
              ["Late", roster?.counts?.late ?? 0],
              ["Early out", roster?.counts?.early ?? 0],
              ["Leave", roster?.counts?.leave ?? 0],
              ["Absent", roster?.counts?.absent ?? 0],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-2xl bg-white p-4 shadow-card">
                <p className="text-[11px] font-semibold uppercase text-slate-500">{label}</p>
                <p className="text-2xl font-extrabold text-navy">{value}</p>
              </div>
            ))}
          </div>
          <div className="table-wrap">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-3">Emp ID</th>
                  <th className="px-3 py-3">Name</th>
                  <th className="px-3 py-3">Dept</th>
                  <th className="px-3 py-3">Role</th>
                  <th className="px-3 py-3">Check-in</th>
                  <th className="px-3 py-3">Midday</th>
                  <th className="px-3 py-3">Check-out</th>
                  <th className="px-3 py-3">Hours</th>
                  <th className="px-3 py-3">Process</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">GPS</th>
                  <th className="px-3 py-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {(roster?.rows || []).length === 0 && (
                  <tr>
                    <td colSpan={12} className="px-4 py-10 text-center text-slate-500">
                      No employees loaded for this date. Open Team after backend deploy, or check Users list.
                    </td>
                  </tr>
                )}
                {(roster?.rows || []).map((r) => (
                  <tr key={r.user} className="border-t">
                    <td className="px-3 py-2 font-mono text-electric">{r.employee_id || "-"}</td>
                    <td className="px-3 py-2 font-semibold">{r.user_name}</td>
                    <td className="px-3 py-2">{r.department || "—"}</td>
                    <td className="px-3 py-2 capitalize">{r.user_role}</td>
                    <td className="px-3 py-2">
                      {formatTime(r.check_in)}
                      {r.morning_event && (
                        <button className="ml-1 text-xs text-electric" onClick={() => setDetail(r.morning_event)}>
                          map
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {formatTime(r.midday_at)}
                      {r.midday_event && (
                        <button className="ml-1 text-xs text-electric" onClick={() => setDetail(r.midday_event)}>
                          map
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {formatTime(r.check_out)}
                      {r.evening_event && (
                        <button className="ml-1 text-xs text-electric" onClick={() => setDetail(r.evening_event)}>
                          map
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-2">{r.process?.working_label || formatMinutes(r.working_minutes)}</td>
                    <td className="px-3 py-2">
                      <ProcessBadges process={r.process || processFromTimes(r.check_in, r.check_out, r.status)} />
                    </td>
                    <td className="px-3 py-2">
                      <Badge tone={statusTone[r.status] || "slate"}>{r.status.replace("_", " ")}</Badge>
                    </td>
                    <td className="px-3 py-2">
                      <Badge tone={statusTone[r.gps_status] || "slate"}>{r.gps_status || "—"}</Badge>
                    </td>
                    <td className="px-3 py-2">
                      {isConfig && (
                        <div className="flex flex-wrap gap-1">
                          <Button size="sm" variant="success" onClick={() => mark(r.user, "present")}>
                            Full day
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => mark(r.user, "half_day")}>
                            Half day
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => mark(r.user, "absent")}>
                            Absent
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => mark(r.user, "leave")}>
                            Leave
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "history" && (
        <div className="table-wrap">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Check-in</th>
                <th className="px-4 py-3">Midday</th>
                <th className="px-4 py-3">Check-out</th>
                <th className="px-4 py-3">Hours</th>
                <th className="px-4 py-3">Process</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {(history?.rows || []).map((r) => (
                <tr key={r.id} className="border-t">
                  <td className="px-4 py-2">{formatDate(r.date)}</td>
                  <td className="px-4 py-2">{formatTime(r.check_in)}</td>
                  <td className="px-4 py-2">{formatTime(r.midday_at)}</td>
                  <td className="px-4 py-2">{formatTime(r.check_out)}</td>
                  <td className="px-4 py-2">{r.process?.working_label || processFromTimes(r.check_in, r.check_out, r.status).working_label}</td>
                  <td className="px-4 py-2">
                    <ProcessBadges process={r.process || processFromTimes(r.check_in, r.check_out, r.status)} />
                  </td>
                  <td className="px-4 py-2">
                    <Badge tone={statusTone[r.status] || "slate"}>{r.status.replace("_", " ")}</Badge>
                  </td>
                </tr>
              ))}
              {!history?.rows?.length && (
                <tr>
                  <td className="px-4 py-6 text-center text-slate-400" colSpan={7}>
                    No attendance history yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "corrections" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form onSubmit={submitCorrection} className="space-y-3 rounded-2xl bg-white p-4 shadow-card">
            <h2 className="font-bold text-navy">Request correction</h2>
            <p className="text-xs text-slate-500">Use this if GPS failed, permission was denied, you forgot a punch, or you were on an approved field visit. Original GPS records are never overwritten.</p>
            <div>
              <Label>Date</Label>
              <Input type="date" value={corrForm.date} onChange={(e) => setCorrForm({ ...corrForm, date: e.target.value })} />
            </div>
            <div>
              <Label>Event</Label>
              <Select value={corrForm.event_type} onChange={(e) => setCorrForm({ ...corrForm, event_type: e.target.value })}>
                <option value="check_in">Morning check-in</option>
                <option value="midday">Midday verification</option>
                <option value="check_out">Evening check-out</option>
              </Select>
            </div>
            <div>
              <Label>Requested time</Label>
              <Input type="time" value={corrForm.requested_time} onChange={(e) => setCorrForm({ ...corrForm, requested_time: e.target.value })} />
            </div>
            <div>
              <Label>Reason</Label>
              <Input value={corrForm.reason} onChange={(e) => setCorrForm({ ...corrForm, reason: e.target.value })} required />
            </div>
            <Button type="submit">Submit request</Button>
          </form>
          <div className="table-wrap">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-3">Date</th>
                  <th className="px-3 py-3">Employee</th>
                  <th className="px-3 py-3">Event</th>
                  <th className="px-3 py-3">Status</th>
                  {isReviewer && <th className="px-3 py-3">Review</th>}
                </tr>
              </thead>
              <tbody>
                {corrections.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="px-3 py-2">{formatDate(c.date)}</td>
                    <td className="px-3 py-2">{c.user_name}</td>
                    <td className="px-3 py-2">{c.event_type.replace("_", " ")}</td>
                    <td className="px-3 py-2">
                      <Badge tone={c.status === "approved" ? "green" : c.status === "rejected" ? "rose" : "amber"}>{c.status}</Badge>
                    </td>
                    {isReviewer && (
                      <td className="px-3 py-2">
                        {c.status === "pending" && (
                          <div className="flex gap-1">
                            <Button size="sm" variant="success" onClick={() => reviewCorr(c.id, "approve")}>
                              Approve
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => reviewCorr(c.id, "reject")}>
                              Reject
                            </Button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "reports" && isReviewer && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              ["daily", "Daily"],
              ["monthly", "Monthly"],
              ["late", "Late arrival"],
              ["missing", "Missing punch"],
              ["gps", "GPS exception"],
              ["hours", "Working hours"],
            ].map(([kind, label]) => (
              <Button key={kind} variant="outline" onClick={() => downloadFile(`/api/attendance/export/?kind=${kind}&date=${date}&year=${year}&month=${month}`, `attendance-${kind}.csv`)}>
                Export {label}
              </Button>
            ))}
          </div>
          <div className="flex gap-2">
            <Select className="w-28" value={String(month)} onChange={(e) => setMonth(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {new Date(2000, i, 1).toLocaleString("en-IN", { month: "short" })}
                </option>
              ))}
            </Select>
            <Select className="w-28" value={String(year)} onChange={(e) => setYear(Number(e.target.value))}>
              {[year - 1, year, year + 1].map((y) => (
                <option key={y}>{y}</option>
              ))}
            </Select>
          </div>
          <div className="table-wrap">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Present</th>
                  <th className="px-4 py-3">Absent</th>
                  <th className="px-4 py-3">Leave</th>
                  <th className="px-4 py-3">Half day</th>
                  <th className="px-4 py-3">Late</th>
                </tr>
              </thead>
              <tbody>
                {(summary?.rows || []).map((r) => (
                  <tr key={r.user} className="border-t">
                    <td className="px-4 py-2 font-semibold">
                      {r.name} <span className="text-xs text-slate-400">{r.employee_id}</span>
                    </td>
                    <td className="px-4 py-2">{r.present}</td>
                    <td className="px-4 py-2">{r.absent}</td>
                    <td className="px-4 py-2">{r.leave}</td>
                    <td className="px-4 py-2">{r.half_day}</td>
                    <td className="px-4 py-2">{r.late ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "settings" && !isConfig && (
        <p className="rounded-2xl bg-white p-6 text-sm text-slate-500 shadow-card">Only Admin or HR can edit attendance settings.</p>
      )}

      {tab === "settings" && isConfig && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form onSubmit={saveSettings} className="space-y-3 rounded-2xl bg-white p-4 shadow-card">
            <h2 className="font-bold text-navy">Timings and rules</h2>
            <p className="text-xs text-slate-500">Office start, midday, closing, grace and half-day hours. Save after changing.</p>
            {(
              [
                ["morning_time", "Office start"],
                ["midday_time", "Midday verification"],
                ["evening_time", "Office closing"],
                ["morning_open", "Check-in window start"],
                ["morning_close", "Check-in window end"],
                ["midday_open", "Midday window start"],
                ["midday_close", "Midday window end"],
                ["evening_open", "Check-out window start"],
                ["evening_close", "Check-out window end"],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <Label>{label}</Label>
                <Input
                  type="time"
                  value={String(settings[key]).slice(0, 5)}
                  onChange={(e) => setSettings({ ...settings, [key]: e.target.value + ":00" })}
                />
              </div>
            ))}
            <div>
              <Label>Grace (minutes)</Label>
              <Input type="number" value={settings.grace_minutes} onChange={(e) => setSettings({ ...settings, grace_minutes: Number(e.target.value) })} />
            </div>
            <div>
              <Label>Max GPS accuracy (meters)</Label>
              <Input type="number" value={settings.max_accuracy_m} onChange={(e) => setSettings({ ...settings, max_accuracy_m: Number(e.target.value) })} />
            </div>
            <div>
              <Label>Half-day if working hours below</Label>
              <Input value={settings.half_day_hours} onChange={(e) => setSettings({ ...settings, half_day_hours: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={settings.require_gps} onChange={(e) => setSettings({ ...settings, require_gps: e.target.checked })} />
              Require GPS for employee punches
            </label>
            <Button type="submit">Save rules</Button>
          </form>
          <div className="space-y-3 rounded-2xl bg-white p-4 shadow-card">
            <h2 className="font-bold text-navy">Office locations</h2>
            <form onSubmit={saveOffice} className="space-y-2">
              <Input placeholder="Office name" value={officeForm.name} onChange={(e) => setOfficeForm({ ...officeForm, name: e.target.value })} />
              <Input placeholder="Address" value={officeForm.address} onChange={(e) => setOfficeForm({ ...officeForm, address: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <Input placeholder="Latitude" value={officeForm.latitude} onChange={(e) => setOfficeForm({ ...officeForm, latitude: e.target.value })} required />
                <Input placeholder="Longitude" value={officeForm.longitude} onChange={(e) => setOfficeForm({ ...officeForm, longitude: e.target.value })} required />
              </div>
              <Input placeholder="Radius metres" value={officeForm.radius_m} onChange={(e) => setOfficeForm({ ...officeForm, radius_m: e.target.value })} />
              <Button type="button" variant="outline" onClick={async () => {
                try {
                  const g = await captureGps();
                  setOfficeForm({ ...officeForm, latitude: String(g.latitude), longitude: String(g.longitude) });
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "GPS failed");
                }
              }}>
                Use my current GPS
              </Button>
              <Button type="submit">Add office</Button>
            </form>
            {offices.map((o) => (
              <div key={o.id} className="rounded-xl border border-slate-100 p-3 text-sm">
                <p className="font-semibold">{o.name} {o.is_active ? "" : "(inactive)"}</p>
                <p className="text-slate-500">{o.address || "No address"}</p>
                <p className="text-xs text-slate-400">
                  {o.latitude}, {o.longitude} · {o.radius_m} m
                </p>
                <GpsMap lat={o.latitude} lng={o.longitude} label={o.name} />
              </div>
            ))}
          </div>
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" onClick={() => setDetail(null)}>
          <div className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-2xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-2 font-bold text-navy">Attendance location</h3>
            <p className="text-sm capitalize">{detail.event_type.replace("_", " ")} · {formatDateTime(detail.marked_at)}</p>
            <p className="mt-1 text-sm">{detail.address || "Address unavailable"}</p>
            <p className="text-xs text-slate-500">
              {detail.inside_geofence ? "Inside geofence" : "Outside geofence"}
              {detail.distance_m != null ? ` · ${Math.round(Number(detail.distance_m))} m from ${detail.office_name || "office"}` : ""}
              {detail.accuracy_m != null ? ` · accuracy ±${Math.round(Number(detail.accuracy_m))} m` : ""}
            </p>
            {detail.flagged && <p className="mt-2 text-sm text-amber-700">{detail.flag_reason || "Flagged for admin review. GPS is not proof against spoofing."}</p>}
            <div className="mt-3">
              <GpsMap lat={detail.latitude} lng={detail.longitude} />
            </div>
            <Button className="mt-3" variant="outline" onClick={() => setDetail(null)}>
              Close
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
