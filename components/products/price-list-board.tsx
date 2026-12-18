"use client";

import { useEffect, useMemo, useState } from "react";
import { MessageCircle, Printer, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { api, ApiError } from "@/lib/api";
import { formatINR } from "@/lib/utils";

type PriceRow = {
  date: string;
  code: string;
  product: string;
  gst: string;
  price: string;
  full_price: string;
};

type PriceSheet = {
  name: string;
  tab: string;
  items: PriceRow[];
};

type PriceList = {
  date: string;
  title: string;
  note: string;
  sheets: PriceSheet[];
};

const SHEETS = ["Scooty", "Cells"] as const;

export function PriceListBoard({ heading = true }: { heading?: boolean }) {
  const [data, setData] = useState<PriceList | null>(null);
  const [active, setActive] = useState<(typeof SHEETS)[number]>("Scooty");
  const [busy, setBusy] = useState(false);

  function load() {
    return api<PriceList>("/api/products/price_list/").then(setData).catch(() => setData(null));
  }

  useEffect(() => {
    load();
  }, []);

  const sheet = data?.sheets?.find((item) => item.name === active);
  const dates = useMemo(() => {
    const groups: { date: string; rows: PriceRow[] }[] = [];
    for (const row of sheet?.items || []) {
      const found = groups.find((group) => group.date === row.date);
      if (found) found.rows.push(row);
      else groups.push({ date: row.date, rows: [row] });
    }
    return groups;
  }, [sheet]);

  const shareText = useMemo(() => {
    if (!data) return "";
    const lines = [`Kalpana Traders — Price List (${data.date})`, ""];
    for (const item of data.sheets || []) {
      lines.push(`*${item.name}*`);
      for (const row of item.items.filter((entry) => entry.date === data.date)) {
        lines.push(`${row.product} — Full ${formatINR(Number(row.full_price))} (incl. GST ${row.gst}%)`);
      }
      lines.push("");
    }
    lines.push(data.note);
    return lines.join("\n");
  }, [data]);

  async function updateToday() {
    setBusy(true);
    try {
      const result = await api<{ date: string; saved: Record<string, { added: number; updated: number }> }>(
        "/api/products/update_today/",
        { method: "POST", body: "{}" },
      );
      const scooty = result.saved?.Scooty;
      const cells = result.saved?.Cells;
      toast.success(
        `Updated ${result.date}. Scooty ${scooty?.added || 0} new, Cells ${cells?.added || 0} new.`,
      );
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update the price list");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {heading && <p className="text-xs font-semibold uppercase tracking-wide text-electric">Kalpana Traders</p>}
          <h1 className={heading ? "text-2xl font-extrabold text-navy" : "text-lg font-extrabold text-navy"}>Price List</h1>
          <p className="text-sm text-slate-500">Scooty and Cells, date wise, with full price including GST.</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Button onClick={updateToday} disabled={busy}>
            <RefreshCw size={16} className={busy ? "animate-spin" : ""} /> {busy ? "Updating…" : "Update today"}
          </Button>
          <Button variant="success" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, "_blank")} disabled={!data}>
            <MessageCircle size={16} /> WhatsApp
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer size={16} /> Print
          </Button>
        </div>
      </div>

      <div className="flex gap-2 print:hidden">
        {SHEETS.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => setActive(name)}
            className={`rounded-full px-4 py-2 text-sm font-bold ${
              active === name
                ? name === "Scooty"
                  ? "bg-[#2f6fed] text-white"
                  : "bg-[#059669] text-white"
                : "border border-slate-200 bg-white text-navy"
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600 shadow-card">
        {data?.note || "Full price includes GST."} Sheet: {sheet?.tab || `Price · ${active}`}.
      </div>

      {dates.map((group) => (
        <div key={group.date} className="space-y-2">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-extrabold text-navy">{group.date}</h2>
            <Badge tone={active === "Scooty" ? "blue" : "green"}>{group.rows.length} items</Badge>
          </div>
          <div className="table-wrap">
            <table className="w-full text-sm">
              <thead className={active === "Scooty" ? "bg-[#2f6fed] text-left text-xs uppercase text-white" : "bg-[#059669] text-left text-xs uppercase text-white"}>
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">GST</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Full price</th>
                </tr>
              </thead>
              <tbody>
                {group.rows.map((row) => (
                  <tr key={`${row.date}-${row.code}`} className="border-t border-slate-100">
                    <td className="px-4 py-3 font-semibold text-navy">{row.product}</td>
                    <td className="px-4 py-3 font-mono text-xs">{row.code}</td>
                    <td className="px-4 py-3">{row.gst}%</td>
                    <td className="px-4 py-3">{formatINR(Number(row.price))}</td>
                    <td className="px-4 py-3 text-base font-extrabold text-electric">{formatINR(Number(row.full_price))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {data && !dates.length && (
        <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-400 shadow-card">
          No {active} prices yet. Click Update today.
        </p>
      )}
    </div>
  );
}
