"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

export function NavigationProgress() {
  const pathname = usePathname();
  const [on, setOn] = useState(false);
  const [width, setWidth] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pathRef = useRef(pathname);

  function clearTimers() {
    if (timer.current) clearInterval(timer.current);
    if (hide.current) clearTimeout(hide.current);
    timer.current = null;
    hide.current = null;
  }

  function start() {
    clearTimers();
    setOn(true);
    setWidth(12);
    timer.current = setInterval(() => {
      setWidth((w) => (w >= 88 ? w : w + Math.max(1, (90 - w) * 0.08)));
    }, 180);
  }

  function finish() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setWidth(100);
    hide.current = setTimeout(() => {
      setOn(false);
      setWidth(0);
    }, 280);
  }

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
      start();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (pathRef.current !== pathname) {
      pathRef.current = pathname;
      finish();
    }
  }, [pathname]);

  useEffect(() => () => clearTimers(), []);

  if (!on && width === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[200] h-[3px] overflow-hidden bg-transparent">
      <div
        className="h-full bg-[#2F80ED] shadow-[0_0_8px_rgba(47,128,237,0.7)] transition-[width] duration-200 ease-out"
        style={{ width: `${width}%` }}
      />
    </div>
  );
}
