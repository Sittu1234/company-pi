"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function ImportsRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/crm/upload");
  }, [router]);
  return <p className="text-slate-500">Excel uploads khul rahe hain…</p>;
}
