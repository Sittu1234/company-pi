"use client";

import { BusinessCategory } from "@/lib/crm";
import { cn } from "@/lib/utils";

export function CategoryFilter({
  categories,
  value,
  onChange,
}: {
  categories: BusinessCategory[];
  value: string;
  onChange: (slug: string) => void;
}) {
  const items = [{ slug: "all", name: "All Categories" }, ...categories.filter((c) => c.is_active)];
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((c) => (
        <button
          key={c.slug}
          type="button"
          onClick={() => onChange(c.slug)}
          className={cn(
            "rounded-full px-3 py-1.5 text-xs font-semibold",
            value === c.slug ? "bg-navy text-white" : "bg-white text-muted ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:ring-slate-700"
          )}
        >
          {c.name}
        </button>
      ))}
    </div>
  );
}
