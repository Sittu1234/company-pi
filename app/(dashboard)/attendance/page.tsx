"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BarChart3, Building2, Calendar, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Clock, Download, Eye, Mail, MapPin, MoreHorizontal, Phone, PieChart, Plus, RefreshCw, Search, Settings, User, Users } from "lucide-react";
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

function clock12(v?: string | null) {
  if (!v) return "—";
  const match = String(v).trim().match(/(\d{1,2}):(\d{2})/);
  if (!match) return "—";
  let hour = Number(match[1]);
  const ap = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;
  return `${String(hour).padStart(2, "0")}:${match[2]} ${ap}`;
}

function shortDay(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function statusText(status?: string) {
  if (status === "half_day") return "Half Day";
  if (status === "leave") return "On Leave";
  if (status === "present" || status === "full_day") return "Present";
  if (status === "absent") return "Absent";
  if (!status || status === "unmarked") return "—";
  return status.replaceAll("_", " ");
}

function statusClass(status?: string) {
  if (status === "present" || status === "full_day") return "font-semibold text-emerald-600";
  if (status === "half_day") return "font-semibold text-amber-500";
  if (status === "leave") return "font-semibold text-blue-500";
  if (status === "absent") return "font-semibold text-rose-500";
  return "text-slate-400";
}

function rosterBucket(row: { status?: string; check_in?: string | null; check_out?: string | null; process?: { day_type?: string } | null }) {
  const day = row.process?.day_type;
  if (row.status === "leave") return "leave";
  if (row.status === "half_day" || day === "half_day") return "half";
  if (row.status === "absent") return "absent";
  if (day === "in_progress" || (row.check_in && !row.check_out)) return "progress";
  if (row.check_in || row.status === "present" || day === "full_day") return "present";
  return "unmarked";
}

function checkInPlace(row: { check_in?: string | null; morning_event?: EventRow | null; office_name?: string }) {
  const spot = row.morning_event;
  const address = (spot?.address || "").trim();
  if (address && address !== "Address unavailable") return address;
  if (spot?.latitude != null && spot?.longitude != null && spot.latitude !== "" && spot.longitude !== "") {
    return `${spot.latitude}, ${spot.longitude}`;
  }
  if (row.check_in) return "Location not saved";
  return "—";
}

function rosterStatusPill(row: { status?: string; check_in?: string | null; check_out?: string | null; process?: { day_type?: string } | null }) {
  const bucket = rosterBucket(row);
  if (bucket === "progress") return { label: "In Progress", className: "bg-blue-50 text-blue-600" };
  if (bucket === "present") return { label: "Present", className: "bg-emerald-50 text-emerald-600" };
  if (bucket === "half") return { label: "Half Day", className: "bg-amber-50 text-amber-600" };
  if (bucket === "leave") return { label: "On Leave", className: "bg-sky-50 text-sky-600" };
  if (bucket === "absent") return { label: "Absent", className: "bg-rose-50 text-rose-600" };
  return { label: "Not Marked", className: "bg-slate-100 text-slate-500" };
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
  const isHrAdmin = role === "hr" || role === "admin";
  const [tab, setTab] = useState<"today" | "roster" | "history" | "corrections" | "settings" | "reports" | "productivity" | "sheet">("today");
  const [scope, setScope] = useState<"team" | "mine">("team");
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("tab");
    if (requested === "reports") {
      if (canReviewAttendance(getStoredUser()?.role)) {
        setTab("reports");
        setScope("team");
      } else {
        setTab("sheet");
      }
    } else if (requested === "sheet") {
      setTab("sheet");
    }
  }, []);
  const [showAllMine, setShowAllMine] = useState(false);
  const [teamQuery, setTeamQuery] = useState("");
  const [teamDept, setTeamDept] = useState("");
  const [teamStatus, setTeamStatus] = useState("");
  const [sheetView, setSheetView] = useState<"table" | "summary">("table");
  const [picked, setPicked] = useState<number[]>([]);
  const [actionFor, setActionFor] = useState<number | null>(null);
  const [trend, setTrend] = useState<{ label: string; pct: number }[]>([]);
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
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, router]);

  useEffect(() => {
    if (isReviewer && (tab === "roster" || tab === "today" || (isHrAdmin && scope === "team" && tab === "history"))) loadRoster();
    if (isHrAdmin && scope === "team" && tab === "history") loadTrend();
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

  async function loadTrend() {
    const days = Array.from({ length: 7 }, (_, index) => {
      const day = new Date(`${date}T00:00:00`);
      day.setDate(day.getDate() - (6 - index));
      const key = day.toLocaleDateString("en-CA");
      const label = day.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
      return { key, label };
    });
    const points = await Promise.all(
      days.map(async (day) => {
        try {
          const data = await api<{ rows?: RosterRow[] }>(`/api/attendance/roster/?date=${day.key}`);
          const rows = data.rows || [];
          const marked = rows.filter((row) => ["present", "progress", "half"].includes(rosterBucket(row))).length;
          return { label: day.label, pct: rows.length ? Math.round((marked / rows.length) * 100) : 0 };
        } catch {
          return { label: day.label, pct: 0 };
        }
      })
    );
    setTrend(points);
  }

  async function markSelected(status = "present") {
    if (!picked.length) {
      toast.error("Select at least one employee");
      return;
    }
    await Promise.all(picked.map((id) => api("/api/attendance/mark/", { method: "POST", body: JSON.stringify({ user: id, date, status }) })));
    toast.success("Attendance updated");
    setPicked([]);
    setActionFor(null);
    loadRoster();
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
      const g = await captureGps();
      setGpsPreview({ lat: g.latitude, lng: g.longitude, acc: g.accuracy });
      const gps = {
        event_type: eventType,
        latitude: g.latitude,
        longitude: g.longitude,
        accuracy: g.accuracy,
      };

      const path =
        eventType === "check_out"
          ? "/api/attendance/check_out/"
          : eventType === "midday"
            ? "/api/attendance/midday/"
            : "/api/attendance/check_in/";

      await api(path, { method: "POST", body: JSON.stringify(gps) });

      const clock = new Date().toLocaleTimeString("en-GB", { hour12: false, timeZone: "Asia/Kolkata" }).slice(0, 8);
      if (eventType === "check_in" || eventType === "check_out") {
        const prev = readPunch();
        writePunch(
          {
            date: kolkataDate(),
            checkIn: eventType === "check_in" ? clock : prev?.checkIn || clock,
            checkOut: eventType === "check_out" ? clock : prev?.checkOut,
            lat: g.latitude,
            lng: g.longitude,
            accuracy: g.accuracy,
          },
          true
        );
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
    { id: "today", label: isHrAdmin && scope === "team" ? "Attendance Overview" : "My Attendance" },
    { id: "history", label: "Attendance Sheet" },
    { id: "sheet", label: "Monthly Summary" },
    { id: "corrections", label: "Requests & Corrections" },
    { id: "productivity", label: "Working Hours" },
    { id: "roster", label: "Team", show: isReviewer && !isHrAdmin },
    { id: "settings", label: isHrAdmin ? "Attendance Settings" : "Settings", show: isConfig },
  ];

  const roleLabel: Record<string, string> = {
    admin: "Admin",
    md: "MD",
    sales: "Sales",
    accountant: "Accountant",
    hr: "HR Manager",
    manager: "Manager",
    technician: "Technician",
    digital_marketing: "Digital Marketing",
    counselling: "Counselling",
  };
  const monthKey = `${year}-${String(month).padStart(2, "0")}`;
  const monthRows = (history?.rows || []).filter((r) => String(r.date || "").startsWith(monthKey));
  const monthCounts = monthRows.reduce(
    (acc, r) => {
      if (r.status === "leave") acc.leave += 1;
      else if (r.status === "absent") acc.absent += 1;
      else if (r.status === "half_day" || r.process?.day_type === "half_day") acc.half += 1;
      else if (r.check_in) acc.present += 1;
      return acc;
    },
    { present: 0, half: 0, leave: 0, absent: 0 }
  );
  const markedDays = monthCounts.present + monthCounts.half + monthCounts.leave + monthCounts.absent;
  const workingDays = monthCounts.present + monthCounts.half + monthCounts.leave;
  const monthMinutes = monthRows.reduce((sum, row) => sum + Number(row.working_minutes || row.process?.working_minutes || 0), 0);
  const monthPct = markedDays ? Math.round((monthCounts.present / markedDays) * 100) : 0;
  const att = todayPayload?.attendance;
  const inProgress = Boolean(att?.check_in) && !att?.check_out;
  const first = (user?.name || "S").trim().charAt(0).toUpperCase();
  const deptName: Record<string, string> = {
    admin: "Admin",
    md: "Management",
    sales: "Sales",
    accountant: "Accounts",
    hr: "HR",
    manager: "Operations",
    technician: "Service",
    digital_marketing: "Marketing",
    counselling: "Counselling",
  };
  const phone = (() => {
    const raw = (user?.mobile || "").trim();
    if (!raw) return "—";
    if (raw.startsWith("+")) return raw;
    return `+91 ${raw.replace(/^0+/, "")}`;
  })();
  const monthTitle = new Date(year, month - 1, 1).toLocaleString("en-GB", { month: "long", year: "numeric" });
  const monthShort = new Date(year, month - 1, 1).toLocaleString("en-GB", { month: "short", year: "numeric" });
  const tabIcon: Record<string, typeof CalendarDays> = {
    today: CalendarDays,
    history: ClipboardList,
    sheet: PieChart,
    corrections: RefreshCw,
    productivity: Clock,
    roster: Users,
    reports: BarChart3,
    settings: Settings,
  };
  const calStart = new Date(year, month - 1, 1);
  const calDays = new Date(year, month, 0).getDate();
  const lead = calStart.getDay();
  const prevMonthDays = new Date(year, month - 1, 0).getDate();
  const calCells: { day: number; inMonth: boolean; key: string }[] = [];
  for (let i = 0; i < lead; i += 1) calCells.push({ day: prevMonthDays - lead + 1 + i, inMonth: false, key: `p-${i}` });
  for (let day = 1; day <= calDays; day += 1) calCells.push({ day, inMonth: true, key: `${monthKey}-${String(day).padStart(2, "0")}` });
  let nextDay = 1;
  while (calCells.length % 7 !== 0) {
    calCells.push({ day: nextDay, inMonth: false, key: `n-${nextDay}` });
    nextDay += 1;
  }
  const shiftMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth() + 1);
  };
  const byDate = new Map(monthRows.map((r) => [String(r.date).slice(0, 10), r]));
  const todayKey = kolkataDate();
  const deptOf = (row: RosterRow) => row.department || deptName[row.user_role] || "—";
  const teamStats = (roster?.rows || []).reduce(
    (acc, row) => {
      const bucket = rosterBucket(row);
      acc.total += 1;
      if (bucket === "present" || bucket === "progress") acc.present += 1;
      else if (bucket === "half") acc.half += 1;
      else if (bucket === "leave") acc.leave += 1;
      else if (bucket === "absent") acc.absent += 1;
      return acc;
    },
    { total: 0, present: 0, half: 0, leave: 0, absent: 0 }
  );
  const teamPct = (count: number) => (teamStats.total ? `${Math.round((count / teamStats.total) * 100)}% of total` : "0% of total");
  const deptOptions = Array.from(new Set((roster?.rows || []).map((row) => deptOf(row)).filter((name) => name && name !== "—"))).sort();
  const teamRows = (roster?.rows || []).filter((row) => {
    const q = teamQuery.trim().toLowerCase();
    if (teamDept && deptOf(row) !== teamDept) return false;
    if (teamStatus && rosterBucket(row) !== teamStatus) return false;
    if (!q) return true;
    return `${row.user_name} ${row.employee_id || ""}`.toLowerCase().includes(q);
  });
  const pickedDate = (() => {
    const d = new Date(`${date}T00:00:00`);
    if (Number.isNaN(d.getTime())) return date;
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  })();
  function shiftSheetDate(days: number) {
    const [y, m, d] = date.split("-").map(Number);
    if (!y || !m || !d) return;
    const next = new Date(y, m - 1, d + days);
    const yy = next.getFullYear();
    const mm = String(next.getMonth() + 1).padStart(2, "0");
    const dd = String(next.getDate()).padStart(2, "0");
    setDate(`${yy}-${mm}-${dd}`);
  }
  const avatarTone = ["bg-[#2f6fed]", "bg-[#7c3aed]", "bg-[#0f766e]", "bg-[#d97706]", "bg-[#e11d48]"];
  const recentMine = [...monthRows].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const nextPunch = !att?.check_in
    ? { key: "check_in" as const, label: "Mark Check-In" }
    : !att?.midday_at
      ? { key: "midday" as const, label: "Mark Midday Attendance" }
      : !att?.check_out
        ? { key: "check_out" as const, label: "Mark Check-Out" }
        : null;
  const monthHourLabel = `${Math.floor(monthMinutes / 60)}h ${String(monthMinutes % 60).padStart(2, "0")}m`;
  const scopeToggle = isHrAdmin ? (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600">
        <User className="h-4 w-4 text-[#2f6fed]" />
        {roleLabel[role || ""] || "Staff"}
      </span>
      <button type="button" onClick={() => { setScope("mine"); setTab("today"); }} className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold ${scope === "mine" ? "bg-[#2f6fed] text-white" : "border border-slate-200 bg-white text-slate-600"}`}>
        <User className="h-4 w-4" /> My Attendance
      </button>
      <button type="button" onClick={() => { setScope("team"); setTab("today"); }} className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold ${scope === "team" && tab !== "reports" ? "bg-[#2f6fed] text-white" : "border border-slate-200 bg-white text-slate-600"}`}>
        <Users className="h-4 w-4" /> All Employees
      </button>
      <button
        type="button"
        onClick={() => {
          if (isReviewer) {
            setScope("team");
            setTab("reports");
          } else {
            setTab("sheet");
          }
        }}
        className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold ${tab === "reports" || (!isReviewer && tab === "sheet") ? "bg-[#2f6fed] text-white" : "border border-slate-300 bg-white text-navy"}`}
      >
        <BarChart3 className="h-4 w-4" /> Reports
      </button>
    </div>
  ) : null;

  return (
    <div className="space-y-4">
      {isHrAdmin && scope === "team" ? (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-slate-500">
              Attendance <span className="mx-1.5 text-slate-300">›</span>
              <span className="font-medium text-slate-700">Attendance Management</span>
            </p>
            <h1 className="mt-2 text-2xl font-bold text-[#16324f]">Attendance Management</h1>
            <p className="text-sm text-slate-500">Manage your attendance and track team attendance in one place.</p>
          </div>
          {scopeToggle}
        </div>
      ) : isHrAdmin && scope === "mine" ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#16324f]">My Attendance</h1>
            <p className="text-sm text-slate-500">View and manage your attendance, check-in, check-out and working hours.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                title={monthTitle}
                className="h-11 appearance-none rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-sm font-semibold text-[#16324f] shadow-sm"
                value={`${year}-${month}`}
                onChange={(e) => {
                  const [y, m] = e.target.value.split("-").map(Number);
                  setYear(y);
                  setMonth(m);
                }}
              >
                {Array.from({ length: 6 }, (_, i) => {
                  const d = new Date();
                  d.setMonth(d.getMonth() - i);
                  const y = d.getFullYear();
                  const m = d.getMonth() + 1;
                  return <option key={`${y}-${m}`} value={`${y}-${m}`}>{d.toLocaleString("en-GB", { month: "long", year: "numeric" })}</option>;
                })}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            </div>
            {scopeToggle}
          </div>
        </div>
      ) : (
        <p className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-500">
          <span>
            Attendance <span className="mx-1.5 text-slate-300">›</span>
            <span className="font-medium text-slate-700">Employee Attendance</span>
          </span>
          {scopeToggle}
        </p>
      )}

      {!isHrAdmin && <div className="relative overflow-hidden rounded-3xl border border-slate-100 bg-white px-5 py-5 shadow-sm">
        <svg viewBox="0 0 420 160" className="pointer-events-none absolute -right-4 top-0 h-full w-[46%] text-sky-200" fill="none" aria-hidden>
          <path d="M30 28c50 34 90 8 140 32s80 48 160 16" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
          <path d="M10 78c70 24 100-16 170 18s90 36 180 8" stroke="currentColor" strokeWidth="12" strokeLinecap="round" opacity="0.7" />
          <path d="M50 122c60 18 110-6 170 16s80 24 140-4" stroke="currentColor" strokeWidth="10" strokeLinecap="round" opacity="0.45" />
        </svg>
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#1d4f92] text-2xl font-bold text-white shadow-md">{first}</div>
            <div>
              <p className="text-2xl font-bold text-[#16324f]">{user?.name || "Employee"}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-slate-500">
                <span>{user?.employee_id || "—"}</span>
                <span className="text-slate-300">|</span>
                <span>{roleLabel[role || ""] || "Staff"}</span>
                <span className="text-slate-300">|</span>
                <span>{deptName[role || ""] || "Staff"} Department</span>
              </p>
            </div>
          </div>
          <div className="space-y-1.5 text-sm text-slate-600">
            <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-slate-400" />{user?.email || "—"}</p>
            <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-slate-400" />{phone}</p>
          </div>
        </div>
      </div>}

      {isHrAdmin && scope === "mine" ? (
        <>
          <div className="relative overflow-hidden rounded-3xl border border-slate-100 bg-white px-5 py-5 shadow-sm">
            <svg viewBox="0 0 420 160" className="pointer-events-none absolute -right-4 top-0 h-full w-[42%] text-sky-200" fill="none" aria-hidden>
              <path d="M30 28c50 34 90 8 140 32s80 48 160 16" stroke="currentColor" strokeWidth="16" strokeLinecap="round" />
              <path d="M10 78c70 24 100-16 170 18s90 36 180 8" stroke="currentColor" strokeWidth="12" strokeLinecap="round" opacity="0.7" />
            </svg>
            <div className="relative flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#1d4f92] text-2xl font-bold text-white">{first}</div>
                <div>
                  <p className="text-xl font-bold text-[#16324f]">{user?.name || "Employee"}</p>
                  <p className="mt-0.5 text-sm text-slate-500">{user?.employee_id || "—"} <span className="px-1 text-slate-300">|</span> {roleLabel[role || ""] || "Staff"}</p>
                  <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-emerald-600"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Active</p>
                </div>
              </div>
              <div className="space-y-1.5 text-sm text-slate-600">
                <p className="flex items-center gap-2"><Building2 className="h-4 w-4 text-slate-400" />{deptName[role || ""] || "Staff"} Department</p>
                <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-slate-400" />{phone}</p>
                <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-slate-400" />{user?.email || "—"}</p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.35fr_1fr]">
            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <p className="flex items-center gap-2 text-base font-bold text-[#16324f]"><CalendarDays className="h-5 w-5 text-[#2f6fed]" />Today&apos;s Attendance</p>
                <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${inProgress ? "bg-emerald-50 text-emerald-600" : att?.check_out ? "bg-blue-50 text-blue-600" : "bg-slate-100 text-slate-500"}`}>
                  <span className={`h-2 w-2 rounded-full ${inProgress ? "bg-emerald-500" : "bg-slate-300"}`} />
                  {inProgress ? "In Progress" : att?.check_out ? "Completed" : "Not marked"}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                {cards.map((c) => {
                  const time = c.key === "check_in" ? att?.check_in : c.key === "midday" ? att?.midday_at : att?.check_out;
                  const label = c.key === "check_in" ? "Check-In" : c.key === "midday" ? "Midday" : "Check-Out";
                  const tone = c.key === "check_in" ? "bg-[#e9f8ef]" : c.key === "midday" ? "bg-[#f3f6fb]" : "bg-[#f7f8fb]";
                  const verified = Boolean(c.event && (c.event.inside_geofence || c.event.gps_status === "ok"));
                  return (
                    <div key={c.key} className={`rounded-2xl p-3 ${tone}`}>
                      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        {c.key === "check_in" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Clock className="h-3.5 w-3.5 text-slate-400" />}
                        {label}
                      </p>
                      <p className="mt-2 text-xl font-bold text-[#16324f]">{clock12(time)}</p>
                      {c.key === "check_in" && c.event ? (
                        <button type="button" onClick={() => setDetail(c.event!)} className={`mt-1 flex items-center gap-1 text-xs font-medium ${verified ? "text-emerald-600" : "text-slate-500"}`}>
                          <MapPin className="h-3.5 w-3.5" />{verified ? "Office (GPS ✓)" : "GPS recorded"}
                        </button>
                      ) : (
                        <p className="mt-1 text-xs text-slate-400">{time ? "Marked" : `Due: ${clock12(c.scheduled)}`}</p>
                      )}
                    </div>
                  );
                })}
                <div className="rounded-2xl bg-[#f4f0ff] p-3">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><Clock className="h-3.5 w-3.5 text-violet-400" />Working Hours</p>
                  <p className="mt-2 text-xl font-bold text-[#16324f]">{att?.process?.working_label || formatMinutes(att?.working_minutes) || "—"}</p>
                  <p className="mt-1 text-xs text-slate-400">/ 8h 00m</p>
                </div>
              </div>
              {nextPunch ? (
                <button type="button" disabled={Boolean(busy)} onClick={() => punch(nextPunch.key)} className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#2f6fed] px-3 text-sm font-semibold text-white disabled:opacity-60">
                  <MapPin className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">{busy === nextPunch.key ? "Reading GPS…" : nextPunch.label}</span>
                  <ChevronRight className="h-4 w-4 shrink-0" />
                </button>
              ) : null}
            </div>

            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <p className="flex items-center gap-2 text-base font-bold text-[#16324f]"><BarChart3 className="h-5 w-5 text-[#2f6fed]" />This Month Summary ({monthShort})</p>
              <div className="mt-4 grid grid-cols-4 gap-2">
                {[
                  ["Present", monthCounts.present, "bg-[#e9f8ef] text-emerald-700"],
                  ["Half Day", monthCounts.half, "bg-[#fff6e4] text-amber-700"],
                  ["On Leave", monthCounts.leave, "bg-[#e8f1ff] text-blue-700"],
                  ["Absent", monthCounts.absent, "bg-[#fdecec] text-rose-600"],
                ].map(([label, value, tone]) => (
                  <div key={String(label)} className={`rounded-2xl p-3 text-center ${tone}`}>
                    <Calendar className="mx-auto h-4 w-4" />
                    <p className="mt-1 text-[11px] font-medium">{label}</p>
                    <p className="text-2xl font-bold">{value}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center text-sm">
                <div>
                  <p className="text-xs text-slate-400">Attendance</p>
                  <p className="font-bold text-[#16324f]">{monthPct}%</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Working Days</p>
                  <p className="font-bold text-[#16324f]">{workingDays}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Total Hours</p>
                  <p className="font-bold text-[#16324f]">{monthHourLabel}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <p className="flex items-center gap-2 text-base font-bold text-[#16324f]"><CalendarDays className="h-5 w-5 text-[#2f6fed]" />Attendance Calendar</p>
                <div className="flex items-center gap-1 text-sm font-semibold text-slate-600">
                  <button type="button" aria-label="Previous month" onClick={() => shiftMonth(-1)} className="rounded-full p-1 hover:bg-slate-100"><ChevronLeft className="h-4 w-4" /></button>
                  <span className="min-w-[5.5rem] text-center">{monthShort}</span>
                  <button type="button" aria-label="Next month" onClick={() => shiftMonth(1)} className="rounded-full p-1 hover:bg-slate-100"><ChevronRight className="h-4 w-4" /></button>
                </div>
              </div>
              <div className="grid grid-cols-7 text-center text-[11px] font-medium text-slate-400">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d} className="py-1">{d}</span>)}
              </div>
              <div className="grid grid-cols-7 text-center text-sm">
                {calCells.map((cell) => {
                  const rec = cell.inMonth ? byDate.get(cell.key) : undefined;
                  const isToday = cell.inMonth && cell.key === todayKey;
                  const dot = rec?.status === "leave" ? "bg-sky-500" : rec?.status === "absent" ? "bg-rose-500" : rec?.status === "half_day" || rec?.process?.day_type === "half_day" ? "bg-amber-400" : rec?.check_in ? "bg-emerald-500" : "";
                  return (
                    <span key={cell.key} className={`relative mx-auto flex h-9 w-9 items-center justify-center rounded-full ${isToday ? "bg-[#2f6fed] font-semibold text-white" : cell.inMonth ? "text-[#16324f]" : "text-slate-300"}`}>
                      {cell.day}
                      {dot && <span className={`absolute bottom-1 h-1.5 w-1.5 rounded-full ${isToday ? "bg-white" : dot}`} />}
                    </span>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-500" />Present</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" />Half Day</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-sky-500" />On Leave</span>
                <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-rose-500" />Absent</span>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <p className="flex items-center gap-2 text-base font-bold text-[#16324f]"><Clock className="h-5 w-5 text-[#2f6fed]" />Recent Attendance</p>
                <button type="button" className="text-sm font-semibold text-[#2f6fed]" onClick={() => setShowAllMine((v) => !v)}>{showAllMine ? "Show less" : "View All →"}</button>
              </div>
              <table className="w-full text-sm">
                <thead className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="py-2 font-semibold">Date</th>
                    <th className="font-semibold">Check-In</th>
                    <th className="font-semibold">Midday</th>
                    <th className="font-semibold">Check-Out</th>
                    <th className="font-semibold">Hours</th>
                    <th className="font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(showAllMine ? recentMine : recentMine.slice(0, 5)).map((row) => (
                    <tr key={`${row.id}-${row.date}`} className="border-t border-slate-100">
                      <td className="py-2.5 text-slate-600">{shortDay(row.date)}</td>
                      <td>{clock12(row.check_in)}</td>
                      <td>{clock12(row.midday_at)}</td>
                      <td>{clock12(row.check_out)}</td>
                      <td>{row.process?.working_label || formatMinutes(row.working_minutes)}</td>
                      <td><span className={`rounded-full px-2 py-0.5 text-xs ${statusClass(row.status)} bg-slate-50`}>{statusText(row.status)}</span></td>
                    </tr>
                  ))}
                  {!recentMine.length && <tr><td colSpan={6} className="py-6 text-slate-400">No attendance this month.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
      <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
          {tabs
            .filter((t) => t.show !== false)
            .map((t) => {
              const Icon = tabIcon[t.id] || CalendarDays;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex max-w-full items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold ${tab === t.id ? "bg-[#2f6fed] text-white shadow-sm" : "border border-slate-200 text-slate-600 hover:bg-slate-50"}`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
        {!isHrAdmin && (
        <button
          type="button"
          onClick={() => {
            if (isReviewer) {
              setScope("team");
              setTab("reports");
            } else {
              setTab("sheet");
            }
          }}
          className={`inline-flex h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold ${tab === "reports" || (!isReviewer && tab === "sheet") ? "border-[#2f6fed] bg-[#2f6fed] text-white" : "border-slate-300 bg-white text-navy"}`}
        >
          <BarChart3 className="h-4 w-4" />
          Reports
        </button>
        )}
        {!(isHrAdmin && scope === "team" && tab === "today") && <div className="relative">
          <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <select
            title={monthTitle}
            className="h-11 appearance-none rounded-full border border-slate-200 bg-white pl-10 pr-9 text-sm font-semibold text-[#16324f] shadow-sm"
            value={`${year}-${month}`}
            onChange={(e) => {
              const [y, m] = e.target.value.split("-").map(Number);
              setYear(y);
              setMonth(m);
            }}
          >
            {Array.from({ length: 6 }, (_, i) => {
              const d = new Date();
              d.setMonth(d.getMonth() - i);
              const y = d.getFullYear();
              const m = d.getMonth() + 1;
              const label = d.toLocaleString("en-GB", { month: "long", year: "numeric" });
              return <option key={`${y}-${m}`} value={`${y}-${m}`}>{label}</option>;
            })}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        </div>}
        </div>
      </div>

      {tab === "productivity" && <AttendanceProductivityTab />}
      {tab === "sheet" && isReviewer && <AttendanceMonthSheetTab />}
      {tab === "sheet" && !isReviewer && (
        <div className="grid gap-4 lg:grid-cols-3">
          {[
            ["Present", monthCounts.present, "bg-emerald-50 text-emerald-700"],
            ["Half day", monthCounts.half, "bg-amber-50 text-amber-700"],
            ["On leave", monthCounts.leave, "bg-sky-50 text-sky-700"],
            ["Absent", monthCounts.absent, "bg-rose-50 text-rose-700"],
          ].map(([label, value, tone]) => (
            <div key={String(label)} className={`rounded-2xl p-4 ${tone}`}>
              <p className="text-xs font-semibold">{label}</p>
              <p className="mt-1 text-2xl font-bold">{value}</p>
            </div>
          ))}
        </div>
      )}

      {tab === "today" && isHrAdmin && scope === "team" && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between">
                <p className="text-sm font-medium text-slate-500">Total Employees</p>
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-[#2f6fed]"><Users className="h-5 w-5" /></span>
              </div>
              <p className="mt-3 text-3xl font-bold text-[#16324f]">{teamStats.total}</p>
            </div>
            {[
              ["Present Today", teamStats.present, "bg-[#e9f8ef] text-emerald-700", "bg-white/80 text-emerald-600"],
              ["Half Day", teamStats.half, "bg-[#fff6e4] text-amber-700", "bg-white/80 text-amber-500"],
              ["On Leave", teamStats.leave, "bg-[#e8f1ff] text-blue-700", "bg-white/80 text-blue-500"],
              ["Absent", teamStats.absent, "bg-[#fdecec] text-rose-600", "bg-white/80 text-rose-500"],
            ].map(([label, value, tone, iconTone]) => (
              <div key={String(label)} className={`rounded-2xl p-4 ${tone}`}>
                <div className="flex items-start justify-between">
                  <p className="text-sm font-medium">{label}</p>
                  <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconTone}`}><Calendar className="h-5 w-5" /></span>
                </div>
                <p className="mt-3 text-3xl font-bold leading-none">{value}</p>
                <p className="mt-1 text-xs font-medium opacity-80">{teamPct(Number(value))}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
            <label className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={teamQuery} onChange={(e) => setTeamQuery(e.target.value)} placeholder="Search employee (name / ID / mobile)..." className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-[#2f6fed]" />
            </label>
            <select value={teamDept} onChange={(e) => setTeamDept(e.target.value)} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-[#16324f]">
              <option value="">All Departments</option>
              {deptOptions.map((name) => <option key={name}>{name}</option>)}
            </select>
            <select value={teamStatus} onChange={(e) => setTeamStatus(e.target.value)} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-[#16324f]">
              <option value="">All Status</option>
              <option value="present">Present</option>
              <option value="progress">In Progress</option>
              <option value="half">Half Day</option>
              <option value="leave">On Leave</option>
              <option value="absent">Absent</option>
              <option value="unmarked">Not Marked</option>
            </select>
            <label className="relative inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-[#16324f]">
              <Calendar className="h-4 w-4 text-slate-400" />
              <span>{pickedDate}</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
            </label>
            <button type="button" onClick={() => downloadFile(`/api/attendance/export/?kind=daily&date=${date}`, `attendance-${date}.csv`)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-[#16324f]">
              <Download className="h-4 w-4" /> Export
            </button>
          </div>

          <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-base font-bold text-[#16324f]">All Employees Attendance (Today)</p>
                <button type="button" className="text-sm font-semibold text-[#2f6fed]" onClick={() => setTab("sheet")}>View Team Summary →</button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="py-2 pr-2 font-semibold">#</th>
                      <th className="py-2 pr-2 font-semibold">Employee</th>
                      <th className="py-2 pr-2 font-semibold">Department</th>
                      <th className="py-2 pr-2 font-semibold">Check-in</th>
                      <th className="py-2 pr-2 font-semibold">Midday</th>
                      <th className="py-2 pr-2 font-semibold">Check-Out</th>
                      <th className="py-2 pr-2 font-semibold">Hours</th>
                      <th className="py-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {teamRows.map((row, index) => {
                      const pill = rosterStatusPill(row);
                      const initial = (row.user_name || "?").trim().charAt(0).toUpperCase();
                      return (
                        <tr key={row.user} className="border-t border-slate-100">
                          <td className="py-3 pr-2 text-slate-400">{index + 1}</td>
                          <td className="py-3 pr-2">
                            <div className="flex items-center gap-2">
                              <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white ${avatarTone[index % avatarTone.length]}`}>{initial}</span>
                              <span>
                                <span className="block font-semibold text-[#16324f]">{row.user_name}</span>
                                <span className="text-xs text-slate-400">{row.employee_id || "—"}</span>
                              </span>
                            </div>
                          </td>
                          <td className="py-3 pr-2 text-slate-600">{deptOf(row)}</td>
                          <td className="py-3 pr-2">{clock12(row.check_in)}</td>
                          <td className="py-3 pr-2">{clock12(row.midday_at)}</td>
                          <td className="py-3 pr-2">{clock12(row.check_out)}</td>
                          <td className="py-3 pr-2">{row.process?.working_label || formatMinutes(row.working_minutes)}</td>
                          <td className="py-3">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${pill.className}`}>
                              {pill.label === "Present" && <Check className="h-3 w-3" />}
                              {pill.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {!teamRows.length && (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-400">No employees for this filter.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
        </>
      )}

      {tab === "today" && !(isHrAdmin && scope === "team") && (
        <>
          <div className="grid gap-4 xl:grid-cols-[1.65fr_1fr]">
            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2">
                  <CalendarDays className="mt-0.5 h-5 w-5 text-[#2f6fed]" />
                  <div>
                    <p className="text-base font-bold text-[#16324f]">Today&apos;s Attendance</p>
                    <p className="text-xs text-slate-400">{clock.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}</p>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${inProgress ? "bg-emerald-50 text-emerald-600" : att?.check_out ? "bg-blue-50 text-blue-600" : "bg-slate-100 text-slate-500"}`}>
                  {inProgress && <Check className="h-3.5 w-3.5" />}
                  {inProgress ? "In Progress" : att?.check_out ? "Completed" : "Not marked"}
                </span>
              </div>
              <div className="grid divide-y divide-slate-100 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                {cards.map((c) => {
                  const time = c.key === "check_in" ? att?.check_in : c.key === "midday" ? att?.midday_at : att?.check_out;
                  const label = c.key === "check_in" ? "Check-In" : c.key === "midday" ? "Midday" : "Check-Out";
                  const verified = Boolean(c.event && (c.event.inside_geofence || c.event.gps_status === "ok"));
                  return (
                    <div key={c.key} className="px-3 py-2">
                      <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        {c.key === "check_in" ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Clock className="h-3.5 w-3.5 text-slate-400" />}
                        {label}
                      </p>
                      <p className="mt-2 text-[26px] font-bold leading-none tracking-tight text-[#16324f]">{clock12(time)}</p>
                      {c.event ? (
                        <button type="button" onClick={() => setDetail(c.event!)} className={`mt-2 flex items-center gap-1 text-left text-xs font-medium ${verified ? "text-emerald-600" : "text-slate-500"}`}>
                          <MapPin className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{verified ? "Office (GPS Verified)" : c.event.address || "GPS recorded"}</span>
                        </button>
                      ) : (
                        <div className="mt-2">
                          <p className="text-xs text-slate-400">Due: {clock12(c.scheduled)}</p>
                          <button type="button" disabled={Boolean(busy)} onClick={() => punch(c.key)} className="mt-1 text-xs font-semibold text-[#2f6fed] disabled:opacity-50">
                            {busy === c.key ? "Reading GPS…" : "Mark now"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                <div className="px-3 py-2">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    Working Hours
                  </p>
                  <p className="mt-2 text-[26px] font-bold leading-none tracking-tight text-[#16324f]">{att?.process?.working_label || formatMinutes(att?.working_minutes) || "—"}</p>
                  <p className="mt-2 text-xs text-slate-400">Target: 8h 00m</p>
                </div>
              </div>
              {!offices.length && <p className="mt-3 text-xs text-amber-700">Office GPS pin is not saved yet. Check-in still records your time.</p>}
            </div>
            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <p className="flex items-center gap-2 text-base font-bold text-[#16324f]">
                <BarChart3 className="h-5 w-5 text-[#2f6fed]" />
                This Month Overview ({monthShort})
              </p>
              <div className="mt-4 grid grid-cols-2 gap-3">
                {[
                  ["Present", monthCounts.present, "bg-[#e9f8ef] text-emerald-700", "text-emerald-500"],
                  ["Half Day", monthCounts.half, "bg-[#fff6e4] text-amber-700", "text-amber-500"],
                  ["On Leave", monthCounts.leave, "bg-[#e8f1ff] text-blue-700", "text-blue-500"],
                  ["Absent", monthCounts.absent, "bg-[#fdecec] text-rose-600", "text-rose-500"],
                ].map(([label, value, tone, iconTone]) => (
                  <div key={String(label)} className={`rounded-2xl p-4 ${tone}`}>
                    <Calendar className={`h-4 w-4 ${iconTone}`} />
                    <p className="mt-2 text-xs font-medium">{label}</p>
                    <p className="text-3xl font-bold leading-none">{value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-base font-bold text-[#16324f]">
                  <CalendarDays className="h-5 w-5 text-[#2f6fed]" />
                  Attendance Calendar
                </p>
                <div className="flex items-center gap-1 text-sm font-semibold text-slate-600">
                  <button type="button" aria-label="Previous month" onClick={() => shiftMonth(-1)} className="rounded-full p-1 hover:bg-slate-100"><ChevronLeft className="h-4 w-4" /></button>
                  <span className="min-w-[5.5rem] text-center">{monthShort}</span>
                  <button type="button" aria-label="Next month" onClick={() => shiftMonth(1)} className="rounded-full p-1 hover:bg-slate-100"><ChevronRight className="h-4 w-4" /></button>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-400">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <span key={d} className="py-1">{d}</span>)}
              </div>
              <div className="mt-1 grid grid-cols-7 gap-y-1 text-center text-sm">
                {calCells.map((cell) => {
                  const rec = cell.inMonth ? byDate.get(cell.key) : undefined;
                  const isToday = cell.inMonth && cell.key === todayKey;
                  const dot = rec?.status === "leave" ? "bg-sky-500" : rec?.status === "absent" ? "bg-rose-500" : rec?.status === "half_day" || rec?.process?.day_type === "half_day" ? "bg-amber-400" : rec?.check_in ? "bg-emerald-500" : "";
                  return (
                    <span key={cell.key} className={`relative mx-auto flex h-9 w-9 items-center justify-center rounded-full ${isToday ? "bg-[#2f6fed] font-semibold text-white" : cell.inMonth ? "text-[#16324f]" : "text-slate-300"}`}>
                      {cell.day}
                      {dot && <span className={`absolute bottom-1 h-1.5 w-1.5 rounded-full ${isToday ? "bg-white" : dot}`} />}
                    </span>
                  );
                })}
              </div>
            </div>
            <div className="flex flex-col rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <p className="flex items-center gap-2 text-base font-bold text-[#16324f]">
                <CalendarDays className="h-5 w-5 text-[#2f6fed]" />
                Monthly Summary
              </p>
              <div className="mt-5 flex flex-1 items-center gap-5">
                <div className="relative h-36 w-36 shrink-0">
                  <div className="absolute inset-0 rounded-full" style={{ background: `conic-gradient(#22c55e ${monthPct * 3.6}deg, #e7eef6 0)` }} />
                  <div className="absolute inset-[14px] flex flex-col items-center justify-center rounded-full bg-white">
                    <p className="text-3xl font-bold text-[#16324f]">{monthPct}%</p>
                    <p className="text-[11px] text-slate-400">Attendance</p>
                  </div>
                </div>
                <ul className="space-y-2.5 text-sm text-slate-600">
                  {[
                    ["bg-emerald-500", "Present", monthCounts.present],
                    ["bg-amber-400", "Half Day", monthCounts.half],
                    ["bg-blue-500", "On Leave", monthCounts.leave],
                    ["bg-rose-500", "Absent", monthCounts.absent],
                  ].map(([dot, label, value]) => (
                    <li key={String(label)} className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
                      <span className="min-w-[4.5rem]">{label}</span>
                      <span className="font-semibold text-[#16324f]">{value}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm text-slate-500">
                <span className="flex items-center gap-2"><Calendar className="h-4 w-4 text-slate-400" />Total Working Days</span>
                <span className="font-bold text-[#16324f]">{workingDays}</span>
              </div>
            </div>
            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <p className="flex items-center gap-2 text-base font-bold text-[#16324f]">
                  <Clock className="h-5 w-5 text-[#2f6fed]" />
                  Recent Attendance
                </p>
                <button type="button" className="text-sm font-semibold text-[#2f6fed]" onClick={() => setTab("history")}>View All →</button>
              </div>
              <table className="w-full text-sm">
                <thead className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="py-2 font-semibold">Date</th>
                    <th className="font-semibold">Check-In</th>
                    <th className="font-semibold">Check-Out</th>
                    <th className="font-semibold">Hours</th>
                    <th className="font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(history?.rows || []).slice(0, 5).map((r) => (
                    <tr key={`${r.id}-${r.date}`} className="border-t border-slate-100">
                      <td className="py-2.5 text-slate-600">{shortDay(r.date)}</td>
                      <td>{clock12(r.check_in)}</td>
                      <td>{clock12(r.check_out)}</td>
                      <td>{r.process?.working_label || formatMinutes(r.working_minutes)}</td>
                      <td className={statusClass(r.status)}>{statusText(r.status)}</td>
                    </tr>
                  ))}
                  {!history?.rows?.length && <tr><td colSpan={5} className="py-6 text-slate-400">No attendance yet.</td></tr>}
                </tbody>
              </table>
            </div>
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

      {tab === "history" && isHrAdmin && scope === "team" && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between">
                <p className="text-sm font-medium text-slate-500">Total Employees</p>
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-50 text-[#2f6fed]"><Users className="h-5 w-5" /></span>
              </div>
              <p className="mt-3 text-3xl font-bold text-[#16324f]">{teamStats.total}</p>
            </div>
            {[
              ["Present Today", teamStats.present, teamPct(teamStats.present), "bg-[#e9f8ef] text-emerald-700"],
              ["Half Day", teamStats.half, teamPct(teamStats.half), "bg-[#fff6e4] text-amber-700"],
              ["On Leave", teamStats.leave, teamPct(teamStats.leave), "bg-[#e8f1ff] text-blue-700"],
              ["Absent", teamStats.absent, teamPct(teamStats.absent), "bg-[#fdecec] text-rose-600"],
            ].map(([label, value, share, tone]) => (
              <div key={String(label)} className={`rounded-2xl p-4 ${tone}`}>
                <p className="text-sm font-medium">{label}</p>
                <p className="mt-2 text-3xl font-bold leading-none">{value}</p>
                <p className="mt-1 text-xs font-medium opacity-80">{share}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-100 bg-white p-3 shadow-sm">
            <label className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={teamQuery} onChange={(e) => setTeamQuery(e.target.value)} placeholder="Search employee (name / ID / mobile)..." className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-[#2f6fed]" />
            </label>
            <select value={teamDept} onChange={(e) => setTeamDept(e.target.value)} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-[#16324f]">
              <option value="">All Departments</option>
              {deptOptions.map((name) => <option key={name}>{name}</option>)}
            </select>
            <select value={teamStatus} onChange={(e) => setTeamStatus(e.target.value)} className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-[#16324f]">
              <option value="">All Status</option>
              <option value="present">Present</option>
              <option value="progress">In Progress</option>
              <option value="half">Half Day</option>
              <option value="leave">On Leave</option>
              <option value="absent">Absent</option>
              <option value="unmarked">Not Marked</option>
            </select>
            <label className="relative inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-[#16324f]">
              <Calendar className="h-4 w-4 text-slate-400" />
              <span>{pickedDate}</span>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
            </label>
            <button type="button" onClick={() => downloadFile(`/api/attendance/export/?kind=daily&date=${date}`, `attendance-${date}.csv`)} className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-[#16324f]">
              <Download className="h-4 w-4" /> Export
            </button>
            <button type="button" onClick={() => markSelected("present")} className="inline-flex h-11 items-center gap-1 rounded-xl bg-[#2f6fed] px-4 text-sm font-semibold text-white">
              <Plus className="h-4 w-4" /> Mark Attendance
            </button>
          </div>

          <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1">
                <button type="button" aria-label="Previous day" onClick={() => shiftSheetDate(-1)} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-[#16324f] hover:bg-slate-50">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <label className="relative inline-flex min-w-0 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold text-[#16324f] hover:bg-slate-50 sm:px-3 sm:text-base">
                  <CalendarDays className="h-5 w-5 shrink-0 text-[#2f6fed]" />
                  <span className="whitespace-nowrap">Attendance Sheet – {pickedDate}</span>
                  <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Choose attendance date" className="absolute inset-0 cursor-pointer opacity-0" />
                </label>
                <button type="button" aria-label="Next day" onClick={() => shiftSheetDate(1)} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-[#16324f] hover:bg-slate-50">
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
              <div className="flex rounded-full bg-slate-100 p-1 text-sm font-semibold">
                <button type="button" onClick={() => setSheetView("table")} className={`rounded-full px-3 py-1 ${sheetView === "table" ? "bg-[#2f6fed] text-white" : "text-slate-500"}`}>Table</button>
                <button type="button" onClick={() => setSheetView("summary")} className={`rounded-full px-3 py-1 ${sheetView === "summary" ? "bg-[#2f6fed] text-white" : "text-slate-500"}`}>Summary</button>
              </div>
            </div>
            {sheetView === "summary" ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ["Present", teamRows.filter((row) => rosterBucket(row) === "present").length],
                  ["In Progress", teamRows.filter((row) => rosterBucket(row) === "progress").length],
                  ["Half Day", teamRows.filter((row) => rosterBucket(row) === "half").length],
                  ["On Leave", teamRows.filter((row) => rosterBucket(row) === "leave").length],
                  ["Absent", teamRows.filter((row) => rosterBucket(row) === "absent").length],
                  ["Not Marked", teamRows.filter((row) => rosterBucket(row) === "unmarked").length],
                ].map(([label, value]) => (
                  <div key={String(label)} className="rounded-2xl bg-slate-50 p-4">
                    <p className="text-xs font-medium text-slate-500">{label}</p>
                    <p className="mt-1 text-2xl font-bold text-[#16324f]">{value}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    <tr>
                      <th className="py-2 pr-2"><input type="checkbox" checked={teamRows.length > 0 && teamRows.every((row) => picked.includes(row.user))} onChange={(e) => setPicked(e.target.checked ? teamRows.map((row) => row.user) : [])} /></th>
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2 pr-2">Employee</th>
                      <th className="py-2 pr-2">Department</th>
                      <th className="py-2 pr-2">Check-In</th>
                      <th className="py-2 pr-2">Midday</th>
                      <th className="py-2 pr-2">Check-Out</th>
                      <th className="py-2 pr-2">Hours</th>
                      <th className="py-2 pr-2">Status</th>
                      <th className="py-2 pr-2">Location</th>
                      <th className="py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {teamRows.map((row, index) => {
                      const pill = rosterStatusPill(row);
                      const spot = row.morning_event;
                      const place = checkInPlace(row);
                      const initial = (row.user_name || "?").trim().charAt(0).toUpperCase();
                      return (
                        <tr key={row.user} className="border-t border-slate-100">
                          <td className="py-3 pr-2"><input type="checkbox" checked={picked.includes(row.user)} onChange={(e) => setPicked(e.target.checked ? [...picked, row.user] : picked.filter((id) => id !== row.user))} /></td>
                          <td className="py-3 pr-2 text-slate-400">{index + 1}</td>
                          <td className="py-3 pr-2">
                            <div className="flex items-center gap-2">
                              <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white ${avatarTone[index % avatarTone.length]}`}>{initial}</span>
                              <span>
                                <span className="block font-semibold text-[#16324f]">
                                  {row.user_name}
                                  {row.user === user?.id && <span className="ml-2 rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-[#2f6fed]">You</span>}
                                </span>
                                <span className="text-xs text-slate-400">{row.employee_id || "—"}</span>
                              </span>
                            </div>
                          </td>
                          <td className="py-3 pr-2 text-slate-600">{deptOf(row)}</td>
                          <td className="py-3 pr-2">{clock12(row.check_in)}</td>
                          <td className="py-3 pr-2">{clock12(row.midday_at)}</td>
                          <td className="py-3 pr-2">{clock12(row.check_out)}</td>
                          <td className="py-3 pr-2">{row.process?.working_label || formatMinutes(row.working_minutes)}</td>
                          <td className="py-3 pr-2"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${pill.className}`}>{pill.label}</span></td>
                          <td className="max-w-[220px] py-3 pr-2 text-slate-600">
                            <span className="inline-flex max-w-full items-start gap-1" title={place}><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2f6fed]" /><span className="line-clamp-2">{place}</span></span>
                          </td>
                          <td className="relative py-3">
                            <div className="flex items-center gap-1">
                              <button type="button" aria-label="View location" disabled={!spot?.latitude} onClick={() => spot && setDetail(spot)} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"><Eye className="h-4 w-4" /></button>
                              <button type="button" aria-label="Attendance actions" onClick={() => setActionFor(actionFor === row.user ? null : row.user)} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"><MoreHorizontal className="h-4 w-4" /></button>
                            </div>
                            {actionFor === row.user && (
                              <div className="absolute right-0 z-20 mt-1 w-36 rounded-xl border border-slate-100 bg-white p-1 text-left shadow-lg">
                                {[
                                  ["present", "Present"],
                                  ["half_day", "Half day"],
                                  ["leave", "On leave"],
                                  ["absent", "Absent"],
                                ].map(([status, label]) => (
                                  <button key={status} type="button" className="block w-full rounded-lg px-3 py-1.5 text-left text-sm hover:bg-slate-50" onClick={() => { setPicked([row.user]); mark(row.user, status); setActionFor(null); }}>
                                    {label}
                                  </button>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                    {!teamRows.length && <tr><td colSpan={11} className="py-8 text-center text-slate-400">No employees for this filter.</td></tr>}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <p className="mb-4 flex items-center gap-2 text-base font-bold text-[#16324f]"><BarChart3 className="h-5 w-5 text-[#2f6fed]" />Attendance Trend (Last 7 Days)</p>
              <div className="flex h-48 items-end gap-3">
                {(trend.length ? trend : Array.from({ length: 7 }, () => ({ label: "—", pct: 0 }))).map((point, index) => (
                  <div key={`${point.label}-${index}`} className="flex flex-1 flex-col items-center gap-2">
                    <span className="text-[11px] font-semibold text-slate-500">{point.pct}%</span>
                    <div className="flex h-36 w-full items-end rounded-t-lg bg-slate-50">
                      <div className="w-full rounded-t-lg bg-[#7eb6ff]" style={{ height: `${Math.max(point.pct, 4)}%` }} />
                    </div>
                    <span className="text-[11px] text-slate-400">{point.label}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-3xl border border-slate-100 bg-white p-5 shadow-sm">
              <p className="mb-3 flex items-center gap-2 text-base font-bold text-[#16324f]"><MapPin className="h-5 w-5 text-[#2f6fed]" />Team Location</p>
              {(() => {
                const pins = teamRows
                  .map((row) => {
                    const spot = row.morning_event;
                    const lat = Number(spot?.latitude);
                    const lng = Number(spot?.longitude);
                    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
                    return { row, spot, lat, lng };
                  })
                  .filter((pin): pin is NonNullable<typeof pin> => Boolean(pin));
                if (!pins.length) return <div className="flex h-56 items-center justify-center rounded-2xl bg-slate-50 text-sm text-slate-400">No GPS pins for this date.</div>;
                const lats = pins.map((pin) => pin.lat);
                const lngs = pins.map((pin) => pin.lng);
                const pad = 0.02;
                const src = `https://www.openstreetmap.org/export/embed.html?bbox=${Math.min(...lngs) - pad}%2C${Math.min(...lats) - pad}%2C${Math.max(...lngs) + pad}%2C${Math.max(...lats) + pad}&layer=mapnik&marker=${pins[0].lat}%2C${pins[0].lng}`;
                return (
                  <div className="grid gap-3 lg:grid-cols-[1.4fr_0.8fr]">
                    <iframe title="Team location" src={src} className="h-56 w-full rounded-2xl border border-slate-100" loading="lazy" />
                    <div className="space-y-2">
                      {pins.slice(0, 4).map((pin) => (
                        <button key={pin.row.user} type="button" onClick={() => pin.spot && setDetail(pin.spot)} className="block w-full rounded-xl border border-slate-100 px-3 py-2 text-left hover:bg-slate-50">
                          <p className="text-sm font-semibold text-[#16324f]">{pin.row.user_name} ({pin.row.employee_id || "—"})</p>
                          <p className="text-xs text-slate-500">{checkInPlace(pin.row)} · {clock12(pin.row.check_in)}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </>
      )}

      {tab === "history" && !(isHrAdmin && scope === "team") && (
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

      </>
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
