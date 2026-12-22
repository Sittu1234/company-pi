"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { subscribeLoad } from "@/lib/loading";

export function NavigationProgress() {
  const pathname = usePathname();
  const [on, setOn] = useState(false);
  const [width, setWidth] = useState(0);
  const [apiBusy, setApiBusy] = useState(0);
  const [routeOn, setRouteOn] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pathRef = useRef(pathname);
  const active = useRef(false);

  function clearTimers() {
    if (timer.current) clearInterval(timer.current);
    if (hide.current) clearTimeout(hide.current);
    timer.current = null;
    hide.current = null;
  }

  function start() {
    clearTimers();
    active.current = true;
    setOn(true);
    setWidth((w) => (w > 8 && w < 100 ? w : 12));
    timer.current = setInterval(() => {
      setWidth((w) => (w >= 90 ? w : w + Math.max(1, (92 - w) * 0.08)));
    }, 160);
  }

  function finish() {
    if (!active.current) return;
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setWidth(100);
    if (hide.current) clearTimeout(hide.current);
    hide.current = setTimeout(() => {
      active.current = false;
      setOn(false);
      setWidth(0);
      hide.current = null;
    }, 320);
  }

  useEffect(() => subscribeLoad(setApiBusy), []);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const el = (e.target as HTMLElement | null)?.closest?.("a");
      if (!el) return;
      const href = el.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      if (el.target === "_blank" || el.hasAttribute("download")) return;
      try {
        const url = new URL(href, window.location.origin);
        if (url.origin !== window.location.origin) return;
        if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      } catch {
        return;
      }
      setRouteOn(true);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (pathRef.current !== pathname) {
      pathRef.current = pathname;
      setRouteOn(false);
    }
  }, [pathname]);

  const busy = routeOn || apiBusy > 0;

  useEffect(() => {
    if (busy) start();
    else if (active.current) finish();
  }, [busy]);

  useEffect(() => () => clearTimers(), []);

  if (!on && width === 0) return null;

  const shown = Math.min(100, Math.max(0, Math.round(width)));

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[200]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={shown} aria-label="Loading">
      <div className="h-1.5 w-full overflow-hidden bg-navy/15">
        <div
          className="h-full bg-gradient-to-r from-sky-400 via-electric to-navy shadow-[0_0_10px_rgba(37,99,235,0.75)] transition-[width] duration-200 ease-out"
          style={{ width: `${width}%` }}
        />
      </div>
      <div className="fixed bottom-4 right-4 rounded-full bg-navy px-3 py-1.5 text-[11px] font-semibold tracking-wide text-white shadow-soft">
        Loading {shown}%
      </div>
    </div>
  );
}
