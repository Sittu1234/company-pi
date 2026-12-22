"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, MessageCircle, Pencil, Plus, Printer, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { DealerPriceGenerator } from "@/components/products/dealer-price-generator";
import { ProductForm } from "@/components/products/product-form";
import { api, ApiError } from "@/lib/api";
import { canWriteProducts, getStoredUser } from "@/lib/auth";
import { formatINR } from "@/lib/utils";
import type { Category } from "@/lib/types";

type PriceRow = {
  id?: number;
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
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function parseSheetDate(value: string) {
  const [day, month, year] = value.split(" ");
  const monthIndex = MONTHS.indexOf(month);
  if (monthIndex < 0 || !day || !year) return null;
  return new Date(Number(year), monthIndex, Number(day));
}

function formatSheetDate(date: Date) {
  return `${String(date.getDate()).padStart(2, "0")} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function defaultCategoryId(sheet: string, categories: Category[]) {
  const name = (value: string) => value.toLowerCase();
  const found = categories.find((category) => {
    const label = name(category.name);
    if (sheet === "Scooty") return label.includes("scoot");
    return label.includes("lithium") || label.includes("cell") || label.includes("batter");
  });
  return found ? String(found.id) : "";
}

function fullPrice(price: string, gst: string) {
  const amount = Number(price);
  const tax = Number(gst);
  if (!Number.isFinite(amount) || !Number.isFinite(tax)) return "";
  return String(Math.round(amount * (1 + tax / 100) * 100) / 100);
}

export function PriceListBoard({ heading = true }: { heading?: boolean }) {
  const [data, setData] = useState<PriceList | null>(null);
  const [active, setActive] = useState<(typeof SHEETS)[number]>("Scooty");
  const [busy, setBusy] = useState(false);
  const [savingCode, setSavingCode] = useState("");
  const [selected, setSelected] = useState("");
  const [month, setMonth] = useState(() => new Date());
  const [drafts, setDrafts] = useState<Record<string, { price: string; gst: string }>>({});
  const [cats, setCats] = useState<Category[]>([]);
  const [editor, setEditor] = useState<"add" | number | null>(null);
  const canEdit = canWriteProducts(getStoredUser()?.role);

  useEffect(() => {
    if (!canEdit) return;
    api<Category[]>("/api/products/categories/").then(setCats).catch(() => setCats([]));
  }, [canEdit]);

  function load(moveCalendar = false) {
    return api<PriceList>("/api/products/price_list/").then((next) => {
      setData(next);
      setSelected((current) => current || next.date);
      if (moveCalendar) {
        const parsed = parseSheetDate(next.date);
        if (parsed) setMonth(parsed);
      }
    }).catch(() => setData(null));
  }

  useEffect(() => {
    load(true);
  }, []);

  const sheet = data?.sheets?.find((item) => item.name === active);
  const marked = useMemo(() => new Set((sheet?.items || []).map((row) => row.date)), [sheet]);
  const rows = useMemo(() => {
    const picked = parseSheetDate(selected);
    if (!picked) return [];
    const latest = new Map<string, PriceRow>();
    for (const item of sheet?.items || []) {
      const day = parseSheetDate(item.date);
      if (!day || day > picked) continue;
      const previous = latest.get(item.code);
      const previousDay = previous ? parseSheetDate(previous.date) : null;
      if (!previous || (previousDay && day >= previousDay)) latest.set(item.code, item);
    }
    return Array.from(latest.values()).sort((a, b) => a.product.localeCompare(b.product));
  }, [sheet, selected]);

  useEffect(() => {
    const next: Record<string, { price: string; gst: string }> = {};
    for (const row of rows) next[row.code] = { price: row.price, gst: row.gst };
    setDrafts(next);
  }, [rows]);

  const shareText = useMemo(() => {
    if (!data) return "";
    const lines = [`Kalpana Traders — Price List (${selected || data.date})`, ""];
    lines.push(`*${active}*`);
    for (const row of rows) {
      lines.push(`${row.product} — Full ${formatINR(Number(row.full_price))} (incl. GST ${row.gst}%)`);
    }
    return lines.join("\n");
  }, [active, data, rows, selected]);

  async function updateToday() {
    setBusy(true);
    try {
      const result = await api<{ date: string }>(
        "/api/products/update_today/",
        { method: "POST", body: "{}" },
      );
      toast.success(`Saved today's prices for ${result.date}`);
      setSelected(result.date);
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update the price list");
    } finally {
      setBusy(false);
    }
  }

  async function saveRow(row: PriceRow) {
    const draft = drafts[row.code] || { price: row.price, gst: row.gst };
    setSavingCode(row.code);
    try {
      const saved = await api<PriceRow>("/api/products/save_price/", {
        method: "POST",
        body: JSON.stringify({
          sheet: active,
          date: selected,
          code: row.code,
          product: row.product,
          price: draft.price,
          gst: draft.gst,
        }),
      });
      toast.success(`${row.product} saved for ${saved.date}`);
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not save this price");
    } finally {
      setSavingCode("");
    }
  }

  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstWeekday = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [
    ...Array.from({ length: firstWeekday }, () => 0),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {heading && <p className="text-xs font-semibold uppercase tracking-wide text-electric">Kalpana Traders</p>}
          <h1 className={heading ? "text-2xl font-extrabold text-navy" : "text-lg font-extrabold text-navy"}>Price List</h1>
          <p className="text-sm text-slate-500">Pick a date to see that day's Scooty or Cells price. Saving today also updates the website price.</p>
        </div>
        <div className="flex w-full flex-col items-stretch gap-2 print:hidden sm:w-auto sm:items-end">
          <div className="flex flex-wrap gap-2 sm:justify-end">
            {canEdit && (
              <Button variant="navy" onClick={() => setEditor("add")}>
                <Plus size={16} /> Add product
              </Button>
            )}
            <Button onClick={updateToday} disabled={busy}>
              <RefreshCw size={16} className={busy ? "animate-spin" : ""} /> {busy ? "Updating…" : "Update today"}
            </Button>
            <Button variant="success" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(shareText)}`, "_blank")} disabled={!rows.length}>
              <MessageCircle size={16} /> WhatsApp
            </Button>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer size={16} /> Print
            </Button>
          </div>
          <DealerPriceGenerator date={selected || data?.date || ""} />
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

      <div className="grid min-w-0 gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-card print:hidden">
          <div className="mb-3 flex items-center justify-between">
            <button type="button" className="rounded-full border border-slate-200 p-1.5" onClick={() => setMonth(new Date(year, monthIndex - 1, 1))} aria-label="Previous month">
              <ChevronLeft size={16} />
            </button>
            <p className="text-sm font-extrabold text-navy">{MONTHS[monthIndex]} {year}</p>
            <button type="button" className="rounded-full border border-slate-200 p-1.5" onClick={() => setMonth(new Date(year, monthIndex + 1, 1))} aria-label="Next month">
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-slate-400">
            {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1">
            {cells.map((day, index) => {
              if (!day) return <span key={`empty-${index}`} />;
              const label = formatSheetDate(new Date(year, monthIndex, day));
              const isSelected = label === selected;
              const hasPrice = marked.has(label);
              const isToday = label === data?.date;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setSelected(label)}
                  className={`relative flex h-9 items-center justify-center rounded-xl text-sm font-semibold ${
                    isSelected
                      ? active === "Scooty"
                        ? "bg-[#2f6fed] text-white"
                        : "bg-[#059669] text-white"
                      : isToday
                        ? "border border-[#2f6fed] text-navy"
                        : "text-navy hover:bg-slate-50"
                  }`}
                >
                  {day}
                  {hasPrice && !isSelected && <span className={`absolute bottom-1 h-1 w-1 rounded-full ${active === "Scooty" ? "bg-[#2f6fed]" : "bg-[#059669]"}`} />}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-500">A dot is a day the price changed. Any other day keeps the last price.</p>
        </div>

        <div className="min-w-0 space-y-3">
          {canEdit && editor !== null && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card print:hidden">
              <h2 className="mb-3 text-lg font-extrabold text-navy">{editor === "add" ? "Add product" : "Edit product"}</h2>
              <ProductForm
                key={editor === "add" ? `add-${active}` : `edit-${editor}`}
                embedded
                productId={editor === "add" ? undefined : editor}
                defaultCategory={defaultCategoryId(active, cats)}
                onCancel={() => setEditor(null)}
                onSaved={() => {
                  setEditor(null);
                  load();
                }}
              />
            </div>
          )}
          <div className="flex items-center gap-2">
            <h2 className="text-base font-extrabold text-navy">{selected || "Select a date"}</h2>
            <Badge tone={active === "Scooty" ? "blue" : "green"}>{rows.length} items</Badge>
          </div>
          {rows.length > 0 ? (
            <>
            <div className="space-y-3 md:hidden print:hidden">
              {rows.map((row) => {
                const draft = drafts[row.code] || { price: row.price, gst: row.gst };
                const nextFull = fullPrice(draft.price, draft.gst);
                return (
                  <div key={`card-${row.date}-${row.code}`} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-navy">{row.product}</p>
                        <p className="font-mono text-xs text-slate-500">{row.code}</p>
                        {row.date !== selected && <p className="text-xs font-medium text-slate-400">Since {row.date}</p>}
                      </div>
                      <p className="shrink-0 text-base font-extrabold text-electric">{formatINR(Number(canEdit ? nextFull : row.full_price))}</p>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="text-xs font-semibold text-slate-500">
                        GST
                        {canEdit ? (
                          <input
                            value={draft.gst}
                            onChange={(event) => setDrafts((current) => ({ ...current, [row.code]: { ...draft, gst: event.target.value } }))}
                            className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-2 text-sm text-navy"
                          />
                        ) : (
                          <p className="mt-1 text-sm font-semibold text-navy">{row.gst}%</p>
                        )}
                      </label>
                      <label className="text-xs font-semibold text-slate-500">
                        Price
                        {canEdit ? (
                          <input
                            value={draft.price}
                            onChange={(event) => setDrafts((current) => ({ ...current, [row.code]: { ...draft, price: event.target.value } }))}
                            className="mt-1 h-10 w-full rounded-lg border border-slate-200 px-2 text-sm text-navy"
                          />
                        ) : (
                          <p className="mt-1 text-sm font-semibold text-navy">{formatINR(Number(row.price))}</p>
                        )}
                      </label>
                    </div>
                    {canEdit && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" disabled={!row.id} onClick={() => row.id && setEditor(row.id)}>
                          <Pencil size={14} /> Edit
                        </Button>
                        <Button size="sm" variant="navy" disabled={savingCode === row.code} onClick={() => saveRow(row)}>
                          {savingCode === row.code ? "Updating…" : "Update"}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="table-wrap hidden md:block print:block">
              <table className="w-full text-sm">
                <thead className={active === "Scooty" ? "bg-[#2f6fed] text-left text-xs uppercase text-white" : "bg-[#059669] text-left text-xs uppercase text-white"}>
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">GST</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Full price</th>
                    {canEdit && <th className="px-4 py-3 print:hidden">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const draft = drafts[row.code] || { price: row.price, gst: row.gst };
                    const nextFull = fullPrice(draft.price, draft.gst);
                    return (
                      <tr key={`${row.date}-${row.code}`} className="border-t border-slate-100">
                        <td className="px-4 py-3 font-semibold text-navy">
                          {row.product}
                          {row.date !== selected && <p className="text-xs font-medium text-slate-400">Since {row.date}</p>}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">{row.code}</td>
                        <td className="px-4 py-3">
                          {canEdit ? (
                            <input
                              value={draft.gst}
                              onChange={(event) => setDrafts((current) => ({ ...current, [row.code]: { ...draft, gst: event.target.value } }))}
                              className="h-9 w-20 rounded-lg border border-slate-200 px-2"
                            />
                          ) : (
                            `${row.gst}%`
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {canEdit ? (
                            <input
                              value={draft.price}
                              onChange={(event) => setDrafts((current) => ({ ...current, [row.code]: { ...draft, price: event.target.value } }))}
                              className="h-9 w-28 rounded-lg border border-slate-200 px-2"
                            />
                          ) : (
                            formatINR(Number(row.price))
                          )}
                        </td>
                        <td className="px-4 py-3 text-base font-extrabold text-electric">
                          {formatINR(Number(canEdit ? nextFull : row.full_price))}
                        </td>
                        {canEdit && (
                          <td className="px-4 py-3 print:hidden">
                            <div className="flex flex-wrap gap-2">
                              <Button size="sm" variant="outline" disabled={!row.id} onClick={() => row.id && setEditor(row.id)}>
                                <Pencil size={14} /> Edit
                              </Button>
                              <Button size="sm" variant="navy" disabled={savingCode === row.code} onClick={() => saveRow(row)}>
                                {savingCode === row.code ? "Updating…" : "Update"}
                              </Button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          ) : (
            <p className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-slate-400 shadow-card">
              No {active} price was saved on or before {selected || "this date"}.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
