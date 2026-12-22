"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { elapsedLabel, kolkataDate, readPunch, writePunch, type PunchSession } from "@/lib/attendance";
import { cn } from "@/lib/utils";

function asClock(value?: string | null) {
  if (!value) return "";
  return String(value).slice(0, 8);
}

export function useLivePunch() {
  const [punch, setPunch] = useState<PunchSession | null>(null);
  const [tick, setTick] = useState("00:00:00");

  useEffect(() => {
    const load = () => setPunch(readPunch());
    load();
    window.addEventListener("spars-punch", load);
    api<{ attendance?: { check_in?: string | null; check_out?: string | null } | null }>("/api/attendance/today/", { quiet: true })
      .then((d) => {
        const att = d?.attendance;
        const cin = asClock(att?.check_in);
        if (!cin) return;
        const local = readPunch();
        const cout = asClock(att?.check_out) || local?.checkOut || "";
        if (local?.checkIn === cin && (local.checkOut || "") === cout) return;
        writePunch({
          date: kolkataDate(),
          checkIn: cin,
          checkOut: cout || undefined,
          lat: local?.lat,
          lng: local?.lng,
          accuracy: local?.accuracy,
        });
      })
      .catch(() => {});
    return () => window.removeEventListener("spars-punch", load);
  }, []);

  useEffect(() => {
    if (!punch?.checkIn) return;
    const run = () => setTick(elapsedLabel(punch.checkIn, punch.checkOut));
    run();
    if (punch.checkOut) return;
    const id = setInterval(run, 1000);
    return () => clearInterval(id);
  }, [punch]);

  return { punch, tick };
}

export function LivePunchChip({ className }: { className?: string }) {
  const { punch, tick } = useLivePunch();

  if (!punch?.checkIn) {
    return (
      <Link
        href="/attendance"
        className={cn(
          "inline-flex h-10 items-center rounded-full border border-slate-200 bg-white px-3 text-[11px] font-semibold text-slate-500 shadow-sm",
          className
        )}
      >
        <span className="sm:hidden">Punch</span>
        <span className="hidden sm:inline">Not checked in</span>
      </Link>
    );
  }

  if (punch.checkOut) {
    return (
      <Link
        href="/attendance"
        className={cn("inline-flex h-10 items-center rounded-full border border-slate-200 bg-slate-100 px-3", className)}
      >
        <span className="font-mono text-xs font-bold text-navy">
          Out {punch.checkIn.slice(0, 5)}–{punch.checkOut.slice(0, 5)}
        </span>
      </Link>
    );
  }

  return (
    <Link
      href="/attendance"
      className={cn("inline-flex h-10 items-center rounded-full border border-emerald-200 bg-emerald-50 px-3", className)}
    >
      <span className="font-mono text-xs font-bold text-emerald-800">
        In {punch.checkIn.slice(0, 5)} · {tick}
      </span>
    </Link>
  );
}

export function LivePunchCard() {
  const { punch, tick } = useLivePunch();
  const running = Boolean(punch?.checkIn && !punch.checkOut);
  return (
    <Link href="/attendance" className="stat-card flex items-center justify-between gap-3 no-underline">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Attendance timer</p>
        <p className="mt-0.5 font-mono text-xl font-extrabold text-navy">
          {punch?.checkOut ? `${punch.checkIn.slice(0, 5)}–${punch.checkOut.slice(0, 5)}` : running ? tick : "00:00:00"}
        </p>
        <p className="text-xs text-slate-500">
          {punch?.checkOut ? "Checked out" : punch?.checkIn ? `In since ${punch.checkIn.slice(0, 5)}` : "Not checked in"}
        </p>
      </div>
      <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${running ? "bg-emerald-100 text-emerald-800" : punch?.checkOut ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-700"}`}>
        {running ? "Live" : punch?.checkOut ? "Out" : "Open attendance"}
      </span>
    </Link>
  );
}
