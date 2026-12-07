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
