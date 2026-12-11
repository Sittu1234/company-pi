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
        className="hidden h-10 items-center rounded-full bg-white/90 px-3 text-[11px] font-semibold text-slate-500 shadow-sm sm:inline-flex"
      >
        Not checked in
      </Link>
    );
  }

  if (punch.checkOut) {
    return (
      <Link href="/attendance" className="hidden h-10 items-center rounded-full bg-slate-100 px-3 sm:inline-flex">
        <span className="font-mono text-xs font-bold text-navy">
          Out {punch.checkIn.slice(0, 5)}–{punch.checkOut.slice(0, 5)}
        </span>
      </Link>
    );
  }

  return (
    <Link href="/attendance" className="hidden h-10 items-center rounded-full bg-emerald-50 px-3 sm:inline-flex">
      <span className="font-mono text-xs font-bold text-emerald-800">
        In {punch.checkIn.slice(0, 5)} · {tick}
      </span>
    </Link>
  );
}
