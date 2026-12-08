"use client";

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getStoredUser } from "@/lib/auth";
import type { PunchSession } from "@/lib/attendance";

export function AttendanceVerifyModal() {
  const [punch, setPunch] = useState<PunchSession | null>(null);
  const user = getStoredUser();

  useEffect(() => {
    const onVerify = (e: Event) => {
      const detail = (e as CustomEvent<PunchSession>).detail;
      if (detail) setPunch(detail);
    };
    window.addEventListener("spars-punch-verify", onVerify as EventListener);
    return () => window.removeEventListener("spars-punch-verify", onVerify as EventListener);
  }, []);

  if (!punch) return null;

  const isOut = Boolean(punch.checkOut);

  return (
    <div className="fixed inset-0 z-[220] flex items-end justify-center bg-black/45 p-4 sm:items-center" onClick={() => setPunch(null)}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center gap-3">
          <div className="rounded-full bg-emerald-50 p-2 text-emerald-600">
            <CheckCircle2 size={28} />
          </div>
          <div>
            <p className="text-lg font-extrabold text-navy">{isOut ? "Check-out verified" : "Check-in verified"}</p>
            <p className="text-sm text-slate-500">Asia/Kolkata · {punch.date}</p>
          </div>
        </div>
        <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm">
          <p>
            <span className="text-slate-500">Employee</span>
            <span className="ml-2 font-semibold text-navy">
              {user?.name} {user?.employee_id ? `· ${user.employee_id}` : ""}
            </span>
          </p>
          <p>
            <span className="text-slate-500">Login time</span>
            <span className="ml-2 font-mono font-bold text-navy">{punch.checkIn.slice(0, 8)}</span>
          </p>
          {punch.checkOut && (
            <p>
              <span className="text-slate-500">Logout time</span>
              <span className="ml-2 font-mono font-bold text-navy">{punch.checkOut.slice(0, 8)}</span>
            </p>
          )}
          {punch.lat != null && punch.lng != null ? (
            <p>
              <span className="text-slate-500">GPS</span>
              <span className="ml-2 font-mono text-navy">
                {punch.lat.toFixed(5)}, {punch.lng.toFixed(5)}
                {punch.accuracy != null ? ` · ±${Math.round(punch.accuracy)} m` : ""}
              </span>
            </p>
          ) : (
            <p className="text-slate-500">GPS not captured · time recorded</p>
          )}
        </div>
        <Button className="mt-5 w-full" onClick={() => setPunch(null)}>
          OK
        </Button>
      </div>
    </div>
  );
}
