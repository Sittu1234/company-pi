"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { subscribeLoad } from "@/lib/loading";
import { cn } from "@/lib/utils";

export function PageRefreshButton({
  onRefresh,
  className,
}: {
  onRefresh?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const [spin, setSpin] = useState(false);

  useEffect(() => subscribeLoad((n) => setSpin(n > 0)), []);

  function refresh() {
    onRefresh?.();
    router.refresh();
    window.dispatchEvent(new Event("spars-page-refresh"));
  }

  return (
    <button
      type="button"
      onClick={refresh}
      title="Refresh page"
      className={cn(
        "inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-navy shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100",
        className
      )}
    >
      <RefreshCw size={15} className={spin ? "animate-spin" : ""} />
    </button>
  );
}
