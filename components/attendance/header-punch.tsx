"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { elapsedLabel, readPunch, type PunchSession } from "@/lib/attendance";

export function HeaderPunch() {
  const [punch, setPunch] = useState<PunchSession | null>(null);
  const [tick, setTick] = useState("00:00:00");

  useEffect(() => {
    const load = () => setPunch(readPunch());
    load();
    window.addEventListener("spars-punch", load);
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

  if (!punch?.checkIn) {
    return (
      <Link
        href="/attendance"
        className="hidden rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-500 sm:block"
      >
        Not checked in
      </Link>
    );
  }

  if (punch.checkOut) {
    return (
      <Link href="/attendance" className="hidden rounded-lg bg-slate-100 px-2.5 py-1 sm:block">
        <p className="text-[10px] font-semibold uppercase text-slate-500">Checked out</p>
        <p className="font-mono text-xs font-bold text-navy">
          {punch.checkIn.slice(0, 5)}–{punch.checkOut.slice(0, 5)} · {tick}
        </p>
      </Link>
    );
  }

  return (
    <Link href="/attendance" className="hidden rounded-lg bg-emerald-50 px-2.5 py-1 sm:block">
      <p className="text-[10px] font-semibold uppercase text-emerald-700">Logged in</p>
      <p className="font-mono text-xs font-bold text-emerald-800">
        In {punch.checkIn.slice(0, 5)} · {tick}
      </p>
    </Link>
  );
}
