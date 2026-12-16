"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/card";
import { api } from "@/lib/api";
import type { Lead } from "@/lib/enterprise";

type ChatMessage = { role: "user" | "assistant"; content: string };

const PROMPTS = [
  "Aaj kaun se follow-up due hain?",
  "Top leads kaun si hain?",
  "Kitna payment baaki hai?",
  "Kam stock kaun sa hai?",
];

export default function AiPage() {
  const [data, setData] = useState<{ top_leads: Lead[]; insights: string[] } | null>(null);
  const [picked, setPicked] = useState<{ score: number; suggestion: string; email_draft: string; whatsapp_draft: string } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: "Namaste. Main aapke leads, follow-up, payment, stock aur tickets se jawab deta hoon. Seedha sawal poochho.",
    },
  ]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<typeof data>("/api/erp/ai/").then(setData).catch(() => setData({ top_leads: [], insights: [] }));
  }, []);

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [messages, sending]);

  async function ask(raw: string) {
    const message = raw.trim();
    if (!message || sending) return;
    const history = messages.slice(-6);
    const next = [...messages, { role: "user" as const, content: message }];
    setMessages(next);
    setText("");
    setSending(true);
    try {
      const res = await api<{ reply: string }>("/api/erp/ai/chat/", {
        method: "POST",
        body: JSON.stringify({ message, history }),
      });
      setMessages([...next, { role: "assistant", content: res.reply }]);
    } catch (err) {
      setMessages([
        ...next,
        { role: "assistant", content: err instanceof Error ? err.message : "Assistant abhi jawab nahi de paya." },
      ]);
    } finally {
      setSending(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    ask(text);
  }

  async function draft(id: number) {
    const res = await api<NonNullable<typeof picked>>("/api/erp/ai/", { method: "POST", body: JSON.stringify({ lead: id }) });
    setPicked(res);
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-navy dark:text-white">AI Assistant</h1>
        <p className="text-sm text-slate-500">Company data se follow-up, leads, payment, stock aur tickets</p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div ref={box} className="max-h-[28rem] space-y-3 overflow-y-auto p-4">
          {messages.map((item, index) => (
            <div key={index} className={item.role === "user" ? "flex justify-end" : "flex justify-start"}>
              <p className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm ${item.role === "user" ? "bg-navy text-white" : "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100"}`}>
                {item.content}
              </p>
            </div>
          ))}
          {sending && <p className="text-xs text-slate-400">Jawab aa raha hai…</p>}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-slate-100 px-4 py-3 dark:border-slate-800">
          {PROMPTS.map((prompt) => (
            <button key={prompt} type="button" className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-200" onClick={() => ask(prompt)}>
              {prompt}
            </button>
          ))}
        </div>
        <form onSubmit={onSubmit} className="flex gap-2 border-t border-slate-100 p-3 dark:border-slate-800">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Sawal likho…"
            className="flex-1 rounded-xl border border-slate-200 bg-transparent px-3 py-2 text-sm outline-none dark:border-slate-700"
          />
          <Button disabled={sending || !text.trim()}>Send</Button>
        </form>
      </div>

      {(data?.insights || []).length > 0 && (
        <div className="grid gap-3 md:grid-cols-3">
          {(data?.insights || []).map((item) => (
            <div key={item} className="stat-card text-sm">{item}</div>
          ))}
        </div>
      )}

      <div className="table-wrap">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500 dark:bg-slate-800">
            <tr><th className="px-4 py-3">Lead</th><th className="px-4 py-3">Company</th><th className="px-4 py-3">Score</th><th className="px-4 py-3">Status</th><th className="px-4 py-3"></th></tr>
          </thead>
          <tbody>
            {(data?.top_leads || []).map((lead) => (
              <tr key={lead.id} className="border-t">
                <td className="px-4 py-2 font-mono">{lead.lead_number}</td>
                <td className="px-4 py-2">{lead.company_name}</td>
                <td className="px-4 py-2 font-bold">{lead.priority_score}</td>
                <td className="px-4 py-2"><Badge>{lead.status}</Badge></td>
                <td className="px-4 py-2"><Button size="sm" variant="outline" onClick={() => draft(lead.id)}>Drafts</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {picked && (
        <div className="space-y-3 rounded-2xl bg-white p-5 dark:bg-slate-900">
          <p className="font-bold">Score {picked.score}</p>
          <p className="text-sm">{picked.suggestion}</p>
          <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-800">{picked.email_draft}</pre>
          <pre className="whitespace-pre-wrap rounded-xl bg-emerald-50 p-3 text-xs dark:bg-slate-800">{picked.whatsapp_draft}</pre>
        </div>
      )}
    </div>
  );
}
