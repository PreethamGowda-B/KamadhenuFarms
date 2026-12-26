'use client';
import { useCallback, useEffect, useState } from 'react';
type Review = { id: string; author: string; productId: string; size: string; rating: number; comment: string; status: string; createdAt: string; hasPhoto: boolean };
const names: Record<string, string> = { p1: 'Pure Raw Honey', p2: 'Dry Fruits Honey', p3: 'Bee-Crafted Honey Comb Jar', p4: 'Honey Cake' };
export default function AdminProductReviews() {
  const [status, setStatus] = useState('PENDING');
  const [reviews, setReviews] = useState<Review[]>([]);
  const [message, setMessage] = useState('Loading…');
  const [busy, setBusy] = useState('');
  const load = useCallback(async () => {
    setReviews([]); setMessage('Loading…');
    try { const res = await fetch('/api/admin/product-reviews?status=' + status, { cache: 'no-store' }); const data = await res.json(); if (!res.ok) throw new Error(data.message); setReviews(data.reviews); setMessage(data.reviews.length ? '' : 'No reviews in this category.'); }
    catch(e) {setMessage(e instanceof Error ? e.message : 'Unable to load reviews.');}
  }, [status]);
  useEffect(() => { void load(); }, [load]);
  async function moderate(id: string, next: string) {
    if (busy) return; setBusy(id); setMessage('');
    try { const res = await fetch('/api/admin/product-reviews', { method: 'PATCH', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ id, status: next }) }); const data = await res.json(); if (!res.ok) throw new Error(data.message); await load(); }
    catch(e) {setMessage(e instanceof Error ? e.message : 'Unable to update.');} finally {setBusy('');}
  }
  return <main className="mx-auto max-w-5xl p-4 sm:p-8">
    <h1 className="text-3xl font-bold text-[#29241c]">Product reviews</h1>
    <p className="mt-2 text-sm text-[#655b4d]">Moderate for spam, abuse, privacy and relevance only. Publish authentic positive and negative reviews equally.</p>
    <div className="my-5 flex flex-wrap gap-2">{['PENDING','PUBLISHED','HIDDEN'].map(s => <button key={s} onClick={() => setStatus(s)} aria-pressed={status === s} className={'rounded-full border border-[#805b18] px-4 py-2 text-sm font-semibold ' + (status === s ? 'bg-[#805b18] text-white' : 'bg-white text-[#805b18]')}>{s === 'PENDING' ? 'Awaiting review' : s === 'PUBLISHED' ? 'Published' : 'Hidden'}</button>)}</div>
    {message && <p role="status" className="rounded-xl bg-white p-4 text-sm">{message}</p>}
    <div className="space-y-4">{reviews.map(r => <article key={r.id} className="rounded-2xl border border-[#e8ddc4] bg-white p-5">
      <h2 className="font-bold">{names[r.productId] || r.productId} · {r.size}</h2><p className="mt-1 text-sm text-[#655b4d]">{r.author} · {new Date(r.createdAt).toLocaleDateString('en-IN')} · Verified purchase</p>
      <p className="my-2 text-lg text-[#99651b]" aria-label={r.rating + ' stars'}>{'★'.repeat(r.rating)}{'☆'.repeat(5-r.rating)}</p><p className="whitespace-pre-wrap break-words">{r.comment}</p>
      {r.hasPhoto && <img src={'/api/product-reviews/photo/' + r.id} alt="Customer review photo" width={130} height={130} className="mt-3 rounded-xl object-contain"/>}
      <div className="mt-4 flex gap-2">{r.status !== 'PUBLISHED' && <button disabled={!!busy} onClick={() => moderate(r.id,'PUBLISHED')} className="rounded-lg bg-green-800 px-4 py-2 text-sm font-semibold text-white">Publish</button>}{r.status !== 'HIDDEN' && <button disabled={!!busy} onClick={() => moderate(r.id,'HIDDEN')} className="rounded-lg border border-[#947238] px-4 py-2 text-sm font-semibold">Hide</button>}</div>
    </article>)}</div>
  </main>;
}
