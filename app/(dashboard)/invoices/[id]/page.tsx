"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Download, Eye, Mail, MessageCircle, Pencil, Printer, Receipt, SlidersHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { ApiError, api, downloadFile, openPdf } from "@/lib/api";
import { canManageUsers, canWriteInvoices, getStoredUser } from "@/lib/auth";
import { formatDate, formatDateTime, formatINR, todayISO } from "@/lib/utils";
import type { Invoice } from "@/lib/types";
import { InvoicePdfPreview } from "@/components/invoices/invoice-pdf-preview";

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [inv, setInv] = useState<Invoice | null>(null);
  const [loadError, setLoadError] = useState("");
  const [emailTo, setEmailTo] = useState("");
  const [message, setMessage] = useState("");
  const [taxNo, setTaxNo] = useState("");
  const [taxDate, setTaxDate] = useState("");
  const [advance, setAdvance] = useState("0");
  const [showConvert, setShowConvert] = useState(false);
  const [savingTax, setSavingTax] = useState(false);
  const [previewKind, setPreviewKind] = useState<"pi" | "tax" | null>(null);
  const role = getStoredUser()?.role;
  const canWrite = canWriteInvoices(role);

  function load() {
    setLoadError("");
    api<Invoice>(`/api/invoices/${id}/`)
      .then((d) => {
        setInv(d);
        setEmailTo(d.customer_detail?.email || "");
        setTaxNo(d.tax_invoice_number || "");
        setTaxDate(d.tax_invoice_date || "");
        setAdvance(String(d.advance_received ?? "0"));
      })
      .catch((err) => {
        setInv(null);
        setLoadError(err instanceof Error ? err.message : "Could not load this PI");
      });
  }

  useEffect(() => {
    load();
  }, [id]);

  if (loadError) return <p className="text-sm text-rose-600">{loadError}</p>;
  if (!inv) return <p className="text-slate-500">Loading PI…</p>;
  const c = inv.customer_detail;

  async function sendEmail() {
    await api(`/api/invoices/${id}/email/`, {
      method: "POST",
      body: JSON.stringify({ to: emailTo, message }),
    });
    toast.success("Email sent");
    load();
  }

  async function sendWhatsApp() {
    const data = await api<{ url: string }>(`/api/invoices/${id}/whatsapp/`);
    window.open(data.url, "_blank");
    load();
  }

  async function remove() {
    if (!confirm("Delete this PI?")) return;
    await api(`/api/invoices/${id}/`, { method: "DELETE" });
    toast.success("Deleted");
    router.push("/invoices");
  }

  async function convertTax() {
    const number = taxNo.trim();
    if (!number) {
      toast.error("Enter a tax invoice number");
      return;
    }
    if (Number(advance || 0) < 0) {
      toast.error("Advance cannot be negative");
      return;
    }
    if (Number(advance || 0) > Number(inv?.grand_total || 0)) {
      toast.error("Advance cannot be more than the invoice amount");
      return;
    }
    setSavingTax(true);
    try {
      const saved = await api<Invoice>(`/api/invoices/${id}/convert_tax/`, {
        method: "POST",
        body: JSON.stringify({
          tax_invoice_number: number,
          tax_invoice_date: taxDate || undefined,
          advance_received: Number(advance || 0),
        }),
      });
      toast.success(`Tax Invoice ${saved.tax_invoice_number} saved`);
      setShowConvert(false);
      setInv(saved);
      setTaxNo(saved.tax_invoice_number || "");
      setTaxDate(saved.tax_invoice_date || "");
      setAdvance(String(saved.advance_received ?? "0"));
      setPreviewKind("tax");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Convert failed");
    } finally {
      setSavingTax(false);
    }
  }

  async function saveTaxNumber() {
    const number = taxNo.trim();
    if (!number) {
      toast.error("Enter a tax invoice number");
      return;
    }
    setSavingTax(true);
    try {
      await api<Invoice>(`/api/invoices/${id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          tax_invoice_number: number,
          tax_invoice_date: taxDate || null,
          advance_received: Number(advance || 0),
        }),
      });
      toast.success("Tax invoice updated");
      load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Update failed");
    } finally {
      setSavingTax(false);
    }
  }

  async function openConvert() {
    setShowConvert(true);
    if (!taxNo) {
      try {
        const d = await api<{ tax_invoice_number: string }>("/api/invoices/next_tax_number/");
        setTaxNo(d.tax_invoice_number);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not get the next tax invoice number");
      }
    }
    if (!taxDate) setTaxDate(todayISO());
  }

  const hasTax = Boolean(inv.tax_invoice_number);
  const invoiceAmount = Number(inv.grand_total || 0);
  const remainingAmount = Math.max(0, invoiceAmount - Number(advance || 0));
  const canConvert =
    inv.can_convert_tax ??
    (!hasTax &&
      inv.items.length > 0 &&
      inv.status !== "cancelled" &&
      inv.status !== "expired");

  return (
    <>
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-electric">
            {hasTax ? "Proforma Invoice · Tax Invoice" : "Proforma Invoice"}
          </p>
          <h1 className="text-2xl font-extrabold text-navy">{inv.pi_number}</h1>
          {hasTax && (
            <p className="text-lg font-extrabold text-electric">{inv.tax_invoice_number}</p>
          )}
          <p className="text-sm text-slate-500">
            {formatDate(inv.pi_date)} · Valid till {formatDate(inv.valid_till)}
            {hasTax && inv.tax_invoice_date ? ` · Tax invoice ${formatDate(inv.tax_invoice_date)}` : ""}
          </p>
          {!canWrite && (
            <p className="mt-1 text-xs font-semibold text-amber-700">
              Accounts view — print, PDF, WhatsApp or email. Cannot edit this PI.
            </p>
          )}
          <p className="mt-1 text-sm text-slate-600">
            Created by <span className="font-semibold">{inv.created_by_name || "—"}</span>
            {inv.created_by_employee_id ? ` (${inv.created_by_employee_id})` : ""} · {formatDateTime(inv.created_at)}
            {inv.pi_kind ? (
              <span className="ml-2 rounded-full bg-electric-50 px-2 py-0.5 text-xs font-semibold capitalize text-electric">
                {inv.pi_kind === "ev_scooter" ? "EV Scooter" : inv.pi_kind === "both" ? "Battery + EV Scooter" : "Battery"}
              </span>
            ) : null}
            {inv.include_proposal ? (
              <span className="ml-2 rounded-full bg-navy/10 px-2 py-0.5 text-xs font-semibold text-navy">
                Business proposal included
              </span>
            ) : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canWrite && canConvert && (
            <Button onClick={openConvert}>
              <Receipt size={16} /> Convert to Tax Invoice
            </Button>
          )}
          {hasTax && (
            <>
              <Button variant="navy" onClick={() => setPreviewKind("tax")}>
                <SlidersHorizontal size={16} /> Customise Tax Invoice
              </Button>
              <Button variant="outline" onClick={() => setPreviewKind("tax")}>
                <Eye size={16} /> Preview Tax Invoice
              </Button>
              <Button
                variant="outline"
                onClick={() => downloadFile(`/api/invoices/${id}/pdf/?kind=tax`, `${inv.tax_invoice_number}.pdf`)}
              >
                <Download size={16} /> Tax Invoice PDF
              </Button>
              <Button variant="outline" onClick={() => openPdf(`/api/invoices/${id}/pdf/?kind=tax&inline=1`)}>
                <Printer size={16} /> Print Tax Invoice
              </Button>
            </>
          )}
          <Button variant="navy" onClick={() => setPreviewKind("pi")}>
            <SlidersHorizontal size={16} /> Customise PDF
          </Button>
          <Button variant="outline" onClick={() => setPreviewKind("pi")}>
            <Eye size={16} /> Preview PDF
          </Button>
          <Button variant="outline" onClick={() => downloadFile(`/api/invoices/${id}/pdf/`, `${inv.pi_number}.pdf`)}>
            <Download size={16} /> Download PDF
          </Button>
          <Button variant="outline" onClick={() => openPdf(`/api/invoices/${id}/pdf/?inline=1`)}>
            <Printer size={16} /> Print PDF
          </Button>
          <Button variant="success" onClick={sendWhatsApp}>
            <MessageCircle size={16} /> WhatsApp
          </Button>
          {canWrite && (
            <Link href={`/invoices/${id}/edit`}>
              <Button variant="navy">
                <Pencil size={16} /> Edit
              </Button>
            </Link>
          )}
          {canManageUsers(role) && (
            <Button variant="danger" onClick={remove}>
              <Trash2 size={16} /> Delete
            </Button>
          )}
        </div>
      </div>

      {canWrite && (showConvert || hasTax) && (
        <div className="rounded-2xl border border-electric/30 bg-white p-5 shadow-card">
          <h3 className="font-extrabold text-navy">{hasTax ? "Customise tax invoice" : "Convert to tax invoice"}</h3>
          <p className="mt-1 text-sm text-slate-500">
            Enter the invoice number, then fill how much advance is received. Remaining is calculated automatically.
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <div>
              <Label>Invoice Amount</Label>
              <Input value={formatINR(invoiceAmount)} readOnly className="bg-slate-50 font-semibold" />
            </div>
            <div>
              <Label>Advance Received</Label>
              <Input
                type="number"
                min={0}
                max={invoiceAmount}
                step="0.01"
                value={advance}
                onChange={(e) => setAdvance(e.target.value)}
              />
            </div>
            <div>
              <Label>Remaining / Balance Due</Label>
              <Input value={formatINR(remainingAmount)} readOnly className="bg-slate-50 font-semibold" />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1">
              <Label>Tax Invoice Number *</Label>
              <Input
                value={taxNo}
                onChange={(e) => setTaxNo(e.target.value)}
                placeholder="INV-2026-0004"
                className="font-semibold"
              />
            </div>
            <div>
              <Label>Tax Invoice Date</Label>
              <Input type="date" value={taxDate} onChange={(e) => setTaxDate(e.target.value)} />
            </div>
            {hasTax ? (
              <Button type="button" onClick={saveTaxNumber} disabled={savingTax}>
                {savingTax ? "Saving…" : "Update invoice"}
              </Button>
            ) : (
              <>
                <Button type="button" onClick={convertTax} disabled={savingTax}>
                  {savingTax ? "Saving…" : "Convert"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowConvert(false)}>
                  Cancel
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl bg-white p-5 shadow-card lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-bold">Dealer</h2>
            <Badge tone={inv.status === "invoiced" ? "green" : undefined}>{inv.status}</Badge>
          </div>
          <p className="mt-2 font-semibold">{c?.customer_name}</p>
          <p className="text-sm text-slate-600">{c?.company_name}</p>
          <p className="text-sm">{c?.billing_address}</p>
          <p className="text-sm">
            {c?.city}, {c?.state} – {c?.pincode}
          </p>
          <p className="text-sm">GSTIN: {c?.gst_no || "—"} · {c?.mobile}</p>
          {c?.mobile && (
            <a
              className="mt-2 inline-flex text-sm font-semibold text-emerald-600"
              href={`https://wa.me/91${c.mobile.replace(/\D/g, "").slice(-10)}`}
              target="_blank"
            >
              Customer WhatsApp
            </a>
          )}
        </div>
        <div className="rounded-2xl bg-navy p-5 text-white shadow-card">
          <p className="text-sm text-blue-100">Grand Total</p>
          <p className="text-3xl font-extrabold">{formatINR(invoiceAmount)}</p>
          {hasTax && (
            <div className="mt-3 space-y-1 text-sm text-blue-100">
              <p>Advance received: <span className="font-semibold text-white">{formatINR(Number(inv.advance_received || 0))}</span></p>
              <p>Remaining: <span className="font-semibold text-white">{formatINR(Number(inv.balance_due ?? remainingAmount))}</span></p>
            </div>
          )}
          <p className="mt-2 text-xs text-blue-200">{inv.is_interstate ? "IGST applied" : "CGST + SGST applied"}</p>
        </div>
      </div>

      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-3">Sr</th>
              <th className="px-3 py-3">Product</th>
              <th className="px-3 py-3">HSN</th>
              <th className="px-3 py-3">Qty</th>
              <th className="px-3 py-3">Rate</th>
              <th className="px-3 py-3">Amount</th>
              <th className="px-3 py-3">GST</th>
              <th className="px-3 py-3">Total</th>
            </tr>
          </thead>
          <tbody>
            {inv.items.map((it, i) => (
              <tr key={i} className="border-t">
                <td className="px-3 py-2">{i + 1}</td>
                <td className="px-3 py-2 font-medium">
                  {it.product_name}
                  {it.remark ? <p className="text-xs font-normal italic text-slate-500">{it.remark}</p> : null}
                </td>
                <td className="px-3 py-2">{it.hsn_code}</td>
                <td className="px-3 py-2">
                  {it.qty} {it.unit}
                </td>
                <td className="px-3 py-2">{formatINR(Number(it.rate))}</td>
                <td className="px-3 py-2">{formatINR(Number(it.amount))}</td>
                <td className="px-3 py-2">{it.gst}%</td>
                <td className="px-3 py-2 font-semibold">{formatINR(Number(it.total_amount))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-white p-5 shadow-card">
          <h3 className="mb-3 font-bold">Send Email</h3>
          <Label>To</Label>
          <Input value={emailTo} onChange={(e) => setEmailTo(e.target.value)} />
          <Label className="mt-3">Message / template</Label>
          <Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Leave blank to use company email template" />
          <Button className="mt-3" onClick={sendEmail}>
            <Mail size={16} /> Send PI PDF
          </Button>
        </div>
        <div className="rounded-2xl bg-white p-5 shadow-card text-sm">
          <h3 className="mb-3 font-bold">Tax Summary</h3>
          <p>Sub Total: {formatINR(Number(inv.subtotal))}</p>
          <p>Freight: {formatINR(Number(inv.freight_charges))}</p>
          <p>Packing: {formatINR(Number(inv.packing_charges))}</p>
          <p>Discount: {Number(inv.discount_percent || 0)}% ({formatINR(Number(inv.discount))})</p>
          <p>CGST: {formatINR(Number(inv.cgst_amount))}</p>
          <p>SGST: {formatINR(Number(inv.sgst_amount))}</p>
          <p>IGST: {formatINR(Number(inv.igst_amount))}</p>
          {hasTax && (
            <>
              <p className="mt-3 font-semibold text-navy">Payment</p>
              <p>Invoice amount: {formatINR(invoiceAmount)}</p>
              <p>Advance received: {formatINR(Number(inv.advance_received || 0))}</p>
              <p>Remaining: {formatINR(Number(inv.balance_due ?? remainingAmount))}</p>
            </>
          )}
          {inv.notes && <p className="mt-3 text-slate-500">Notes: {inv.notes}</p>}
        </div>
      </div>

      {inv.terms && (
        <div className="rounded-2xl bg-white p-5 shadow-card">
          <h3 className="mb-3 font-bold text-navy">Terms and Conditions</h3>
          <pre className="whitespace-pre-wrap font-sans text-sm leading-6 text-slate-700">{inv.terms}</pre>
        </div>
      )}

      <div className="table-wrap">
        <div className="px-5 py-4">
          <h3 className="font-bold text-navy">Send history</h3>
          <p className="text-xs text-slate-500">Who sent this PI, to whom, and when</p>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3">Time</th>
              <th className="px-5 py-3">Channel</th>
              <th className="px-5 py-3">Sent to</th>
              <th className="px-5 py-3">Sent by</th>
            </tr>
          </thead>
          <tbody>
            {(inv.dispatches || []).map((d) => (
              <tr key={d.id} className="border-t">
                <td className="px-5 py-2">{formatDateTime(d.sent_at)}</td>
                <td className="px-5 py-2 capitalize">{d.channel}</td>
                <td className="px-5 py-2">{d.recipient || "—"}</td>
                <td className="px-5 py-2">{d.sent_by_name || "—"}</td>
              </tr>
            ))}
            {!inv.dispatches?.length && (
              <tr>
                <td className="px-5 py-4 text-slate-400" colSpan={4}>
                  Not sent yet
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
    {previewKind && (
      <InvoicePdfPreview
        invoice={inv}
        kind={previewKind}
        canCustomize={canWrite}
        onClose={() => setPreviewKind(null)}
        onUpdated={(saved) => {
          setInv(saved);
          setTaxNo(saved.tax_invoice_number || "");
          setTaxDate(saved.tax_invoice_date || "");
          setAdvance(String(saved.advance_received ?? "0"));
        }}
      />
    )}
    </>
  );
}
