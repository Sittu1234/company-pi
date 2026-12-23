"use client";

import { clearSession, getAccess, getRefresh, setSession, getStoredUser } from "./auth";
import { beginLoad, endLoad } from "./loading";

export const LIVE_API = "https://backend-f870.onrender.com";

export function resolveApiUrl() {
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") {
      return LIVE_API;
    }
  }
  const envUrl = (process.env.NEXT_PUBLIC_API_URL || "").trim().replace(/\/$/, "");
  if (envUrl && !envUrl.includes("localhost")) return envUrl;
  return "http://localhost:8000";
}

export const API_URL = LIVE_API;

type Options = RequestInit & { auth?: boolean; raw?: boolean; quiet?: boolean };

let refreshInFlight: Promise<string | null> | null = null;

function loginPath() {
  if (typeof window === "undefined") return "/login";
  const path = window.location.pathname || "";
  if (path.startsWith("/portal") || path.startsWith("/dealer-login")) return "/dealer-login";
  return "/login";
}

async function refreshAccess(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    const refresh = getRefresh();
    if (!refresh) return null;
    const res = await fetch(`${resolveApiUrl()}/api/auth/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh }),
    });
    if (!res.ok) {
      clearSession();
      return null;
    }
    const data = await res.json();
    const user = getStoredUser();
    if (user) setSession(data.access, data.refresh || refresh, user);
    else localStorage.setItem("spars_access", data.access);
    return data.access as string;
  })().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

export class ApiError extends Error {
  status: number;
  payload: unknown;
  constructor(message: string, status: number, payload: unknown) {
    super(message);
    this.status = status;
    this.payload = payload;
  }
}

export async function api<T = unknown>(path: string, options: Options = {}): Promise<T> {
  const { auth = true, raw, quiet, headers, ...rest } = options;
  const h = new Headers(headers);
  if (!(rest.body instanceof FormData) && !h.has("Content-Type")) {
    h.set("Content-Type", "application/json");
  }
  let token = auth ? getAccess() : null;
  if (token) h.set("Authorization", `Bearer ${token}`);

  if (!quiet) beginLoad();
  try {
    const base = resolveApiUrl();
    let res = await fetch(`${base}${path}`, { ...rest, headers: h });
    if (res.status === 401 && auth) {
      token = await refreshAccess();
      if (token) {
        h.set("Authorization", `Bearer ${token}`);
        res = await fetch(`${base}${path}`, { ...rest, headers: h });
      } else if (typeof window !== "undefined") {
        window.location.href = loginPath();
      }
    }

    if (raw) return res as unknown as T;

    const text = await res.text();
    let data: { detail?: string; message?: string } | null = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        const lower = (text || "").toLowerCase();
        const hint =
          lower.includes("does not exist") || lower.includes("programmingerror")
            ? "Attendance GPS tables are missing. Run migrate attendance on the backend."
            : res.status === 502 || res.status === 503
              ? "Backend is restarting. Wait a few seconds and try again."
              : res.status === 404
                ? "This attendance API is not on the live server yet."
                : res.ok
                  ? "Unexpected response from server."
                  : `Server ${res.status}. Check-in ke liye pehle wala API try ho raha hai.`;
        throw new ApiError(hint, res.status, text);
      }
    }
    if (!res.ok) {
      const detail =
        (data && (data.detail || data.message)) ||
        (typeof data === "object" && data ? JSON.stringify(data) : "Request failed");
      throw new ApiError(String(detail), res.status, data);
    }
    return data as T;
  } finally {
    if (!quiet) endLoad();
  }
}

export async function downloadFile(path: string, filename: string) {
  const res = await api<Response>(path, { raw: true });
  if (!res.ok) {
    const text = await res.text();
    throw new ApiError(text || "Download failed", res.status, text);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function fetchPdfBlob(path: string): Promise<Blob> {
  const res = await api<Response>(path, { raw: true });
  if (!res.ok) {
    throw new ApiError("Could not load PDF", res.status, null);
  }
  return res.blob();
}

export async function openPdf(path: string) {
  const blob = await fetchPdfBlob(path);
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank");
}
