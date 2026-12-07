"use client";

import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { api } from "@/lib/api";
import { BusinessCategory, LeadSource } from "@/lib/crm";

export default function LeadSettingsPage() {
  const [cats, setCats] = useState<BusinessCategory[]>([]);
  const [sources, setSources] = useState<LeadSource[]>([]);
  const [catForm, setCatForm] = useState({ name: "", slug: "", description: "" });
  const [srcForm, setSrcForm] = useState({ name: "", code: "" });
  const [field, setField] = useState({ category: "", key: "", label: "", field_type: "text" });

  function load() {
    api<BusinessCategory[]>("/api/erp/crm-categories/").then(setCats);
    api<LeadSource[]>("/api/erp/lead-sources/").then(setSources);
  }

  useEffect(() => { load(); }, []);

  async function addCat(e: FormEvent) {
    e.preventDefault();
    await api("/api/erp/crm-categories/", { method: "POST", body: JSON.stringify({ ...catForm, is_active: true, field_schema: [] }) });
    toast.success("Category saved");
    setCatForm({ name: "", slug: "", description: "" });
    load();
  }

  async function toggleCat(c: BusinessCategory) {
    await api(`/api/erp/crm-categories/${c.id}/`, { method: "PATCH", body: JSON.stringify({ is_active: !c.is_active }) });
    load();
  }

  async function addSource(e: FormEvent) {
    e.preventDefault();
    await api("/api/erp/lead-sources/", { method: "POST", body: JSON.stringify({ ...srcForm, is_active: true }) });
    toast.success("Source saved");
    setSrcForm({ name: "", code: "" });
    load();
  }

  async function addField(e: FormEvent) {
    e.preventDefault();
    await api("/api/erp/lead-fields/", { method: "POST", body: JSON.stringify({ ...field, category: Number(field.category) }) });
    toast.success("Custom field added");
    setField({ category: "", key: "", label: "", field_type: "text" });
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-navy dark:text-white">Lead Settings</h1>
      <form onSubmit={addCat} className="grid gap-3 rounded-2xl bg-white p-5 shadow-card md:grid-cols-4">
        <h2 className="md:col-span-4 font-bold">Business categories</h2>
        <div><Label>Name</Label><Input value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} required /></div>
        <div><Label>Slug</Label><Input value={catForm.slug} onChange={(e) => setCatForm({ ...catForm, slug: e.target.value.toLowerCase() })} required /></div>
        <div className="md:col-span-2"><Label>Description</Label><Input value={catForm.description} onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} /></div>
        <div className="md:col-span-4"><Button>Add category</Button></div>
        <ul className="md:col-span-4 space-y-2">
          {cats.map((c) => (
            <li key={c.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <span className="font-semibold">{c.name} <span className="font-mono text-xs text-slate-500">{c.slug}</span></span>
              <Button size="sm" variant="outline" type="button" onClick={() => toggleCat(c)}>
                {c.is_active ? "Deactivate" : "Activate"}
              </Button>
            </li>
          ))}
        </ul>
      </form>
      <form onSubmit={addSource} className="grid gap-3 rounded-2xl bg-white p-5 shadow-card md:grid-cols-3">
        <h2 className="md:col-span-3 font-bold">Lead sources</h2>
        <div><Label>Name</Label><Input value={srcForm.name} onChange={(e) => setSrcForm({ ...srcForm, name: e.target.value })} required /></div>
        <div><Label>Code</Label><Input value={srcForm.code} onChange={(e) => setSrcForm({ ...srcForm, code: e.target.value.toLowerCase() })} required /></div>
        <div className="flex items-end"><Button>Add source</Button></div>
        <div className="md:col-span-3 flex flex-wrap gap-2">
          {sources.map((s) => <Badge key={s.id}>{s.name}</Badge>)}
        </div>
      </form>
      <form onSubmit={addField} className="grid gap-3 rounded-2xl bg-white p-5 shadow-card md:grid-cols-4">
        <h2 className="md:col-span-4 font-bold">Custom fields</h2>
        <div><Label>Category</Label><Select value={field.category} onChange={(e) => setField({ ...field, category: e.target.value })} required><option value="">Select</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
        <div><Label>Key</Label><Input value={field.key} onChange={(e) => setField({ ...field, key: e.target.value })} required /></div>
        <div><Label>Label</Label><Input value={field.label} onChange={(e) => setField({ ...field, label: e.target.value })} required /></div>
        <div><Label>Type</Label><Select value={field.field_type} onChange={(e) => setField({ ...field, field_type: e.target.value })}><option value="text">Text</option><option value="number">Number</option><option value="select">Select</option><option value="date">Date</option><option value="textarea">Textarea</option></Select></div>
        <div className="md:col-span-4"><Button variant="outline">Add field</Button></div>
      </form>
    </div>
  );
}
