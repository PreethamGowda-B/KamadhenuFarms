'use client';
import { useEffect, useState } from 'react';
type Eligible = { id: string; size: string; title: string; path: string; status: string | null };
export default function ReviewOrdersPage() {
  const [items, setItems] = useState<Eligible[] | null>(null);
  const [message, setMessage] = useState('Checking your purchases…');
  useEffect(() => {
    let cancelled = false;
    fetch('/api/customer/me', { cache: 'no-store' })
      .then(async (meRes) => {
        const me = meRes.ok ? await meRes.json() : null;
        if (!me?.authenticated) {
          if (!cancelled) setMessage('Open My Orders and sign in to review your delivered purchases.');
          return;
        }
        const r = await fetch('/api/product-reviews', { cache: 'no-store' });
        const data = await r.json();
        if (cancelled) return;
        if (r.ok) { setItems(data.eligibility); setMessage(''); } else setMessage(data.message || 'Unable to load your purchases.');
      })
      .catch(() => { if (!cancelled) setMessage('Please try again later.'); });
    return () => { cancelled = true; };
  }, []);
  return <main className="min-h-screen bg-[#faf6ed] px-4 py-10 text-[#29241c]"><div className="mx-auto max-w-2xl">
    <a href="/" className="text-sm font-semibold text-[#805b18] underline">← Kamadhenu Honey Farms</a>
    <h1 className="mt-5 text-3xl font-bold" style={{ fontFamily: 'var(--font-playfair), Georgia, serif' }}>Review your honey</h1>
    <p className="mt-2 text-sm text-[#655b4d]">Share an honest review of your delivered, fully paid purchases.</p>
    <div className="mt-6 space-y-3">
    {message && <p role="status" className="rounded-xl bg-white p-4">{message}</p>}
    {items?.length === 0 && <p className="rounded-xl bg-white p-4">Your delivered purchases will appear here once eligible.</p>}
    {items?.map(item => <a key={item.id + item.size} href={item.path + '#product-reviews'} className="flex items-center justify-between gap-4 rounded-2xl border border-[#e8ddc4] bg-white p-4"><span className="font-semibold">{item.title}</span><span className="text-sm text-[#805b18]">{item.status === 'PENDING' ? 'Pending moderation' : item.status === 'PUBLISHED' ? 'Published' : item.status === 'HIDDEN' ? 'Not published' : 'Write review →'}</span></a>)}
    <div className="rounded-2xl border border-[#e8ddc4] bg-white p-4">
      <h2 className="font-bold">Browse product reviews</h2>
      <ul className="mt-3 space-y-2 text-sm text-[#805b18]">
        <li><a href="/products/pure-raw-honey/250g#product-reviews" className="underline">Pure Raw Honey · 250g</a></li>
        <li><a href="/products/pure-raw-honey/500g#product-reviews" className="underline">Pure Raw Honey · 500g</a></li>
        <li><a href="/products/pure-raw-honey/1kg#product-reviews" className="underline">Pure Raw Honey · 1kg</a></li>
        <li><a href="/products/dry-fruits-honey/250g#product-reviews" className="underline">Dry Fruits Honey · 250g</a></li>
        <li><a href="/products/dry-fruits-honey/500g#product-reviews" className="underline">Dry Fruits Honey · 500g</a></li>
        <li><a href="/products/dry-fruits-honey/1kg#product-reviews" className="underline">Dry Fruits Honey · 1kg</a></li>
        <li><a href="/products/bee-crafted-honeycomb-jar/500g#product-reviews" className="underline">Bee-Crafted Honey Comb Jar · 500g</a></li>
        <li><a href="/products/raw-honeycomb/500g#product-reviews" className="underline">Honey Cake · 500g</a></li>
      </ul>
    </div>
    <a href="/#products" className="inline-block rounded-full border border-[#805b18] px-5 py-3 text-sm font-semibold text-[#805b18]">Return to shop / My Orders</a>
    </div></div></main>;
}
