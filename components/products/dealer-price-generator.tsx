"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, MessageCircle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { api } from "@/lib/api";
import { buildDealerPricePdf, downloadBlob, type DealerPriceColumn, type DealerPricePdfRow } from "@/lib/dealer-price-pdf";
import type { CompanySettings } from "@/lib/types";

type ListKind = "without" | "lead-acid-scooter" | "lithium" | "combo" | "lead-acid-battery";

type ListOption = {
  id: ListKind;
  label: string;
  batteryLabel: string;
  showModel: boolean;
  showBattery: boolean;
};

const LISTS: ListOption[] = [
  { id: "without", label: "Without Battery Price", batteryLabel: "", showModel: true, showBattery: false },
  { id: "lead-acid-scooter", label: "With Lead Acid Battery Price", batteryLabel: "Lead Acid Battery", showModel: true, showBattery: true },
  { id: "lithium", label: "Lithium Battery Price", batteryLabel: "Lithium Battery", showModel: false, showBattery: true },
  { id: "combo", label: "Combo Price List", batteryLabel: "Battery", showModel: true, showBattery: true },
  { id: "lead-acid-battery", label: "Lead Acid Battery Price List", batteryLabel: "Lead Acid Battery", showModel: false, showBattery: true },
];

function emptyRow(): DealerPricePdfRow {
  return { model: "", battery: "", price: "", gst: "", fullPrice: "" };
}

function fullPrice(price: string, gst: string) {
  const amount = Number(price);
  const tax = Number(gst);
  if (!Number.isFinite(amount) || !Number.isFinite(tax) || price.trim() === "" || gst.trim() === "") return "";
  return String(Math.round(amount * (1 + tax / 100) * 100) / 100);
}

function todayLabel() {
  return new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function columnsFor(option: ListOption): DealerPriceColumn[] {
  const columns: DealerPriceColumn[] = [];
  if (option.showModel) columns.push({ key: "model", label: "Model", width: option.showBattery ? 130 : 190 });
  if (option.showBattery) columns.push({ key: "battery", label: option.batteryLabel, width: option.showModel ? 140 : 210 });
  columns.push(
    { key: "price", label: "Price", width: 90 },
    { key: "gst", label: "GST", width: 55 },
    { key: "fullPrice", label: "Full Price", width: 100 },
  );
  return columns;
}

function rowReady(row: DealerPricePdfRow, option: ListOption) {
  const named = option.showModel ? row.model.trim() : row.battery.trim();
  return Boolean(named && row.price.trim());
}

export function DealerPriceGenerator({ date }: { date: string }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ListKind | "">("");
  const [dealerName, setDealerName] = useState("");
  const [dealerMobile, setDealerMobile] = useState("");
  const [listDate, setListDate] = useState(date || todayLabel());
  const [dateEdited, setDateEdited] = useState(false);
  const [validUntil, setValidUntil] = useState("");
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<DealerPricePdfRow[]>([emptyRow()]);
  const [company, setCompany] = useState<CompanySettings | null>(null);

  useEffect(() => {
    if (date && !dateEdited) setListDate(date);
  }, [date, dateEdited]);

  const option = LISTS.find((item) => item.id === kind) || null;
  const readyRows = useMemo(() => (option ? rows.filter((row) => rowReady(row, option)) : []), [option, rows]);

  function openGenerator() {
    setOpen(true);
    setListDate((current) => current || date || todayLabel());
    if (!company) {
      api<CompanySettings>("/api/company/settings/", { quiet: true }).then(setCompany).catch(() => setCompany(null));
    }
  }

  function choose(next: ListKind) {
    setKind(next);
    setRows([emptyRow()]);
  }

  function updateRow(index: number, patch: Partial<DealerPricePdfRow>) {
    setRows((current) =>
      current.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const next = { ...row, ...patch };
        if (patch.price !== undefined || patch.gst !== undefined) next.fullPrice = fullPrice(next.price, next.gst);
        return next;
      }),
    );
  }

  function pdfInput() {
    if (!option) return null;
    const address = [company?.address, company?.city, company?.state, company?.pincode].filter(Boolean).join(", ");
    return {
      title: option.label,
      date: listDate,
      dealerName,
      validUntil,
      note,
      columns: columnsFor(option),
      rows: readyRows,
      companyName: company?.company_name || "Kalpana Traders",
      companyLines: [
        address,
        company?.gst_number ? `GST: ${company.gst_number}` : "",
        [company?.phone, company?.email].filter(Boolean).join("  "),
      ],
    };
  }

  function filename() {
    const stamp = (listDate || todayLabel()).replace(/\s+/g, "-");
    const name = (option?.label || "Dealer-Price-List").replace(/\s+/g, "-");
    return `Kalpana-Traders-${name}-${stamp}.pdf`;
  }

  function downloadPdf() {
    const input = pdfInput();
    if (!input || !readyRows.length) {
      toast.error("Add at least one row with a name and price.");
      return null;
    }
    const blob = buildDealerPricePdf(input);
    downloadBlob(blob, filename());
    toast.success("PDF downloaded");
    return blob;
  }

  async function sendToDealer() {
    const blob = downloadPdf();
    if (!blob || !option) return;
    const digits = dealerMobile.replace(/\D/g, "");
    const phone = digits.length === 10 ? `91${digits}` : digits;
    const message = [
      `${company?.company_name || "Kalpana Traders"} — ${option.label}`,
      `Date: ${listDate}`,
      dealerName.trim() ? `Dealer: ${dealerName.trim()}` : "",
      "The price list PDF is downloaded. Please attach that PDF in this chat.",
    ]
      .filter(Boolean)
      .join("\n");
    const file = new File([blob], filename(), { type: "application/pdf" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: option.label, text: message });
        return;
      } catch {
        // Fall through to WhatsApp when the share sheet is closed or unavailable.
      }
    }
    const link = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(link, "_blank");
  }

  return (
    <div className="w-full print:hidden">
      <div className="flex justify-stretch sm:justify-end">
        <Button variant="navy" type="button" className="h-auto min-h-10 w-full whitespace-normal px-4 py-2 text-center sm:w-auto" onClick={() => (open ? setOpen(false) : openGenerator())}>
          Universal Dealer Price List Generator
        </Button>
      </div>
      {open && (
        <div className="mt-3 w-full max-w-full rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-card">
          <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-navy">Universal Dealer Price List Generator</h2>
              <p className="text-sm text-slate-500">Choose a price list, fill every value yourself, then download the PDF or send it to the dealer.</p>
            </div>
            <Button variant="outline" size="sm" type="button" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>

          <div className="flex flex-wrap gap-2">
            {LISTS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => choose(item.id)}
                className={`rounded-full px-3 py-2 text-sm font-bold ${
                  kind === item.id ? "bg-[#2f6fed] text-white" : "border border-slate-200 bg-white text-navy"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {option && (
            <div className="mt-4 space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <div>
                  <Label>Dealer name</Label>
                  <Input value={dealerName} onChange={(event) => setDealerName(event.target.value)} placeholder="Dealer name" />
                </div>
                <div>
                  <Label>Dealer mobile</Label>
                  <Input value={dealerMobile} onChange={(event) => setDealerMobile(event.target.value)} placeholder="10 digit mobile" />
                </div>
                <div>
                  <Label>Date</Label>
                  <Input
                    value={listDate}
                    onChange={(event) => {
                      setDateEdited(true);
                      setListDate(event.target.value);
                    }}
                  />
                </div>
                <div>
                  <Label>Valid until</Label>
                  <Input value={validUntil} onChange={(event) => setValidUntil(event.target.value)} placeholder="Optional" />
                </div>
              </div>

              <div className="space-y-3 md:hidden">
                {rows.map((row, index) => (
                  <div key={index} className="rounded-xl border border-slate-200 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Row {index + 1}</p>
                      <Button variant="ghost" size="sm" type="button" onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} disabled={rows.length === 1}>
                        <Trash2 size={14} />
                      </Button>
                    </div>
                    <div className="grid gap-3">
                      {option.showModel && (
                        <div>
                          <Label>Model</Label>
                          <Input value={row.model} onChange={(event) => updateRow(index, { model: event.target.value })} placeholder="Model" />
                        </div>
                      )}
                      {option.showBattery && (
                        <div>
                          <Label>{option.batteryLabel}</Label>
                          <Input value={row.battery} onChange={(event) => updateRow(index, { battery: event.target.value })} placeholder={option.batteryLabel} />
                        </div>
                      )}
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Label>Price</Label>
                          <Input value={row.price} onChange={(event) => updateRow(index, { price: event.target.value })} placeholder="Price" />
                        </div>
                        <div>
                          <Label>GST %</Label>
                          <Input value={row.gst} onChange={(event) => updateRow(index, { gst: event.target.value })} placeholder="GST" />
                        </div>
                      </div>
                      <div>
                        <Label>Full Price</Label>
                        <Input value={row.fullPrice} onChange={(event) => updateRow(index, { fullPrice: event.target.value })} placeholder="Full price" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
                <table className="w-full text-sm">
                  <thead className="bg-[#16324f] text-left text-xs uppercase text-white">
                    <tr>
                      {option.showModel && <th className="px-3 py-2">Model</th>}
                      {option.showBattery && <th className="px-3 py-2">{option.batteryLabel}</th>}
                      <th className="px-3 py-2">Price</th>
                      <th className="px-3 py-2">GST %</th>
                      <th className="px-3 py-2">Full Price</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row, index) => (
                      <tr key={index} className="border-t border-slate-100">
                        {option.showModel && (
                          <td className="px-2 py-2">
                            <Input value={row.model} onChange={(event) => updateRow(index, { model: event.target.value })} placeholder="Model" />
                          </td>
                        )}
                        {option.showBattery && (
                          <td className="px-2 py-2">
                            <Input value={row.battery} onChange={(event) => updateRow(index, { battery: event.target.value })} placeholder={option.batteryLabel} />
                          </td>
                        )}
                        <td className="px-2 py-2">
                          <Input value={row.price} onChange={(event) => updateRow(index, { price: event.target.value })} placeholder="Price" />
                        </td>
                        <td className="px-2 py-2">
                          <Input value={row.gst} onChange={(event) => updateRow(index, { gst: event.target.value })} placeholder="GST" />
                        </td>
                        <td className="px-2 py-2">
                          <Input value={row.fullPrice} onChange={(event) => updateRow(index, { fullPrice: event.target.value })} placeholder="Full price" />
                        </td>
                        <td className="px-2 py-2">
                          <Button variant="ghost" size="sm" type="button" onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} disabled={rows.length === 1}>
                            <Trash2 size={14} />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <Label>Note</Label>
                <Textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Optional note for the dealer" />
              </div>

              <div className="flex flex-wrap gap-2">
                <Button variant="outline" type="button" onClick={() => setRows((current) => [...current, emptyRow()])}>
                  <Plus size={16} /> Add row
                </Button>
                <Button type="button" onClick={downloadPdf}>
                  <Download size={16} /> Download PDF
                </Button>
                <Button variant="success" type="button" onClick={sendToDealer}>
                  <MessageCircle size={16} /> Send to dealer
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
