"use client";

import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type SplitMenuItem = {
  id: string;
  label: string;
  onClick?: () => void;
  href?: string;
};

export function SplitMenu({
  label,
  items,
  activeId,
  tone = "outline",
}: {
  label: string;
  items: SplitMenuItem[];
  activeId?: string;
  tone?: "outline" | "solid";
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function close(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold shadow-sm",
          tone === "solid" ? "bg-electric text-white" : "bg-white text-navy ring-1 ring-slate-200 hover:bg-slate-50"
        )}
      >
        {label}
        <ChevronDown size={14} className={cn("transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-1 min-w-[200px] overflow-hidden rounded-2xl border border-slate-100 bg-white py-1 shadow-lg dark:border-slate-800 dark:bg-slate-900">
          {items.map((item) => {
            const cls = cn(
              "block w-full px-3 py-2 text-left text-sm hover:bg-sky-50",
              activeId === item.id ? "font-bold text-navy bg-sky-50" : "text-slate-600"
            );
            if (item.href) {
              return (
                <Link key={item.id} href={item.href} className={cls} onClick={() => setOpen(false)}>
                  {item.label}
                </Link>
              );
            }
            return (
              <button
                key={item.id}
                type="button"
                className={cls}
                onClick={() => {
                  item.onClick?.();
                  setOpen(false);
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
