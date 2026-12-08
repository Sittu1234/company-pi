export type PunchSession = {
  date: string;
  checkIn: string;
  checkOut?: string;
  lat?: number;
  lng?: number;
  accuracy?: number;
};

const PUNCH_KEY = "spars_punch_today";

export function kolkataDate() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export function kolkataClock() {
  return new Date().toLocaleTimeString("en-GB", { hour12: false, timeZone: "Asia/Kolkata" }).slice(0, 8);
}

export function readPunch(): PunchSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(PUNCH_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as PunchSession;
    if (p.date !== kolkataDate()) return null;
    return p;
  } catch {
    return null;
  }
}

export function writePunch(p: PunchSession, verify = false) {
  localStorage.setItem(PUNCH_KEY, JSON.stringify(p));
  window.dispatchEvent(new Event("spars-punch"));
  if (verify) window.dispatchEvent(new CustomEvent("spars-punch-verify", { detail: p }));
}

export type DayProcess = {
  day_type: string;
  label: string;
  working_label: string;
  flags: { code: string; label: string }[];
};

export function processFromTimes(
  checkIn?: string | null,
  checkOut?: string | null,
  status?: string | null,
  halfDayHours = 4
): DayProcess {
  const st = (status || "").toLowerCase();
  if (st === "leave" || st === "absent" || st === "holiday" || st === "weekly_off") {
    return { day_type: st, label: st.replace("_", " "), working_label: "—", flags: [] as { code: string; label: string }[] };
  }
  const flags: { code: string; label: string }[] = [];
  const toMin = (t?: string | null) => {
    if (!t) return null;
    const [h, m] = String(t).split(":").map(Number);
    return h * 60 + (m || 0);
  };
  const inM = toMin(checkIn);
  const outM = toMin(checkOut);
  if (inM != null && inM > 9 * 60 + 15) flags.push({ code: "late", label: `Late ${inM - (9 * 60 + 15)} min` });
  if (inM == null) return { day_type: "unmarked", label: "Not marked", working_label: "—", flags };
  if (outM == null) return { day_type: "in_progress", label: "In progress", working_label: "—", flags };
  let mins = outM - inM;
  if (mins < 0) mins += 24 * 60;
  if (outM < 17 * 60 - 15) flags.push({ code: "early_checkout", label: "Early checkout" });
  const hours = mins / 60;
  const working_label = `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m`;
  if (hours < halfDayHours) return { day_type: "half_day", label: flags.some((f) => f.code === "late") ? "Half day · Late" : "Half day", working_label, flags };
  return { day_type: "full_day", label: flags.some((f) => f.code === "late") ? "Full day · Late" : "Full day", working_label, flags };
}

export function elapsedLabel(checkIn: string, checkOut?: string) {
  const [h, m, s] = checkIn.split(":").map(Number);
  const start = new Date();
  start.setHours(h || 0, m || 0, s || 0, 0);
  const end = checkOut
    ? (() => {
        const d = new Date();
        const [oh, om, os] = checkOut.split(":").map(Number);
        d.setHours(oh || 0, om || 0, os || 0, 0);
        return d;
      })()
    : new Date();
  let sec = Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000));
  const hh = Math.floor(sec / 3600);
  const mm = Math.floor((sec % 3600) / 60);
  const ss = sec % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

export type GpsFix = {
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: number;
};

export async function captureGps(): Promise<GpsFix> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    throw new Error("GPS is unavailable on this device or browser.");
  }
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: Number(pos.coords.latitude.toFixed(7)),
          longitude: Number(pos.coords.longitude.toFixed(7)),
          accuracy: pos.coords.accuracy,
          timestamp: pos.timestamp,
        });
      },
      (err) => {
        if (err.code === 1) reject(new Error("Location permission was denied."));
        else if (err.code === 2) reject(new Error("GPS is unavailable. Turn on location services and retry."));
        else if (err.code === 3) reject(new Error("GPS timed out. Move outdoors and retry."));
        else reject(new Error(err.message || "Could not read GPS location."));
      },
      { enableHighAccuracy: true, timeout: 25000, maximumAge: 0 }
    );
  });
}

const RULES_KEY = "spars_attendance_rules";

export function loadLocalAttendanceRules<T>(fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(RULES_KEY);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export function saveLocalAttendanceRules(rules: unknown) {
  if (typeof window === "undefined") return;
  localStorage.setItem(RULES_KEY, JSON.stringify(rules));
}

export function formatMinutes(mins?: number | null) {
  const m = Number(mins || 0);
  if (!m) return "—";
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r} min`;
  return `${h}h ${r}m`;
}

export function osmEmbed(lat?: number | string | null, lng?: number | string | null) {
  const a = Number(lat);
  const b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return "";
  const pad = 0.008;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${b - pad}%2C${a - pad}%2C${b + pad}%2C${a + pad}&layer=mapnik&marker=${a}%2C${b}`;
}

export function osmLink(lat?: number | string | null, lng?: number | string | null) {
  const a = Number(lat);
  const b = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return "";
  return `https://www.openstreetmap.org/?mlat=${a}&mlon=${b}#map=17/${a}/${b}`;
}
