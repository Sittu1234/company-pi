"use client";

import { osmEmbed, osmLink } from "@/lib/attendance";

export function GpsMap({
  lat,
  lng,
  label,
}: {
  lat?: number | string | null;
  lng?: number | string | null;
  label?: string;
}) {
  const src = osmEmbed(lat, lng);
  if (!src) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl bg-slate-50 text-sm text-slate-400">
        No GPS coordinates for this event
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      <iframe title={label || "Attendance location"} src={src} className="h-56 w-full" loading="lazy" />
      <div className="flex items-center justify-between bg-white px-3 py-2 text-xs text-slate-500">
        <span>
          {Number(lat).toFixed(6)}, {Number(lng).toFixed(6)}
        </span>
        <a className="font-semibold text-electric" href={osmLink(lat, lng)} target="_blank" rel="noreferrer">
          Open map
        </a>
      </div>
    </div>
  );
}
