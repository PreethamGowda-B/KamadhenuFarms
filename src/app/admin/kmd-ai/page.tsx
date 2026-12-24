'use client';

import { useEffect, useState } from 'react';
type Config = { enabled: boolean; knowledge: string; monthlyLimit: number };
type Message = { id: string; phone: string; text: string; reply: string | null; status: string; receivedAt: string };
type Conversation = { phone: string; paused: boolean };
type Data = { config: Config; attempted: number; messages: Message[]; conversations: Conversation[]; configured: boolean; environmentEnabled: boolean };
const endpoint = '/api/admin/kmd-ai';
const card = 'rounded-2xl border border-[#E6DED0] bg-white p-5 shadow-sm';
const button = 'rounded-lg bg-[#254B36] px-4 py-2 text-sm font-medium text-white disabled:opacity-50';
export default function KmdAiPage() {
  const [data, setData] = useState<Data | null>(null);
  const [form, setForm] = useState<Config | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function load() {
    try {
      const res = await fetch(endpoint, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Unable to load');
      setData(json); setForm(json.config); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load'); }
  }
  useEffect(() => { void load(); }, []);
  async function save(payload: object) {
    setBusy(true); setError('');
    try {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Unable to save');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save'); }
    finally { setBusy(false); }
  }
  return <div className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-8 text-[#233C2D]">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div><p className="text-sm text-[#796750]">Customer support / WhatsApp</p><h1 className="mt-1 text-3xl font-semibold">KMD AI</h1>
        <p className="mt-2 text-sm text-slate-600">Test-number pilot. No production customers or paid templates are enabled.</p></div>
      <button className={button} onClick={() => void load()} disabled={busy}>Refresh</button>
    </header>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">{error}</p>}
    {!data || !form ? <p>{error ? 'Check configuration and refresh.' : 'Loading…'}</p> : <>
      <div className="grid gap-4 sm:grid-cols-3">
        <section className={card}><p className="text-sm text-slate-500">Automatic replies</p><p className="mt-2 text-xl font-semibold">{data.config.enabled && data.configured && data.environmentEnabled ? 'Test mode active' : 'Disabled'}</p></section>
        <section className={card}><p className="text-sm text-slate-500">AI requests this month</p><p className="mt-2 text-xl font-semibold">{data.attempted} / {data.config.monthlyLimit}</p><p className="text-xs text-slate-500">Request limit, not a rupee cap</p></section>
        <section className={card}><p className="text-sm text-slate-500">API configuration</p><p className="mt-2 text-xl font-semibold">{data.configured ? 'Configured' : 'Setup required'}</p></section>
      </div>
      <section className={card}>
        <h2 className="text-xl font-semibold">Assistant settings</h2>
        <form className="mt-4 space-y-4" onSubmit={e => {e.preventDefault(); void save({ action: 'settings', ...form });}}>
          <label className="flex items-center gap-3"><input type="checkbox" checked={form.enabled} onChange={e => setForm({...form,enabled:e.target.checked})} disabled={!data.configured || !data.environmentEnabled} /> Enable automatic replies to allowlisted test numbers</label>
          <div><label className="block text-sm font-medium" htmlFor="monthly-limit">Monthly AI request limit (0–1000)</label>
            <input className="mt-2 rounded-lg border border-slate-300 p-2" id="monthly-limit" type="number" min={0} max={1000} required value={form.monthlyLimit} onChange={e=>setForm({...form,monthlyLimit:e.target.valueAsNumber})}/></div>
          <div><label className="block text-sm font-medium" htmlFor="faq">Approved business FAQs</label>
            <textarea className="mt-2 w-full rounded-lg border border-slate-300 p-3 text-sm" id="faq" rows={6} maxLength={4000} placeholder="Add approved delivery, retailer and customer support information. Do not enter secrets or customer data." value={form.knowledge} onChange={e=>setForm({...form,knowledge:e.target.value})}/><p className="text-xs text-slate-500">Product prices come from the website catalogue; stock is checked against inventory.</p></div>
          <button type="submit" className={button} disabled={busy}>Save settings</button>
        </form>
      </section>
      <section className={card}><h2 className="text-xl font-semibold">Test conversations</h2>
        {!data.conversations.length && <p className="mt-4 text-sm text-slate-500">No incoming test messages yet.</p>}
        {data.conversations.map(c => <div key={c.phone} className="mt-3 flex flex-wrap items-center justify-between gap-3 border-b pb-3"><span>+{c.phone} · {c.paused ? 'Paused for human' : 'AI permitted'}</span><button className="rounded-lg border px-3 py-1 text-sm" disabled={busy} onClick={()=>void save({action:'pause',phone:c.phone,paused:!c.paused})}>{c.paused?'Resume AI':'Pause AI'}</button></div>)}
        <p className="mt-2 text-xs text-slate-500">Pause before responding manually in the connected WhatsApp setup.</p>
      </section>
      <section className={card}><h2 className="text-xl font-semibold">Recent messages</h2>
        {!data.messages.length && <p className="mt-4 text-sm text-slate-500">No messages received.</p>}
        {data.messages.map(m=><article key={m.id} className="mt-4 border-t pt-4 text-sm"><div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500"><span>+{m.phone} · {new Date(m.receivedAt).toLocaleString()}</span><span>{m.status}</span></div>
          <p className="mt-2 whitespace-pre-wrap break-words">{m.text}</p>{m.reply&&<p className="mt-2 rounded-lg bg-[#F1F6EE] p-3 whitespace-pre-wrap break-words">{m.reply}</p>}</article>)}
      </section>
    </>}
  </div>;
}
