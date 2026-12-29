'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Plus, Trash2, X } from 'lucide-react';
import type { WholesaleCatalogItem } from '@/lib/retailer-policy';

type Line = {sku: string; quantity: number};
type Props = {shop: {id: string; shopName: string; shopCode?: string}; onClose: () => void; onCreated: () => void};
const money = (paise: number) => (paise / 100).toLocaleString('en-IN', {style:'currency', currency:'INR'});

export default function WholesaleOrderModal({shop,onClose,onCreated}: Props) {
  const [products,setProducts]=useState<WholesaleCatalogItem[]>([]);
  const [lines,setLines]=useState<Line[]>([]);
  const [notes,setNotes]=useState('');
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [result,setResult]=useState<{totalPaise:number;status:string}|null>(null);
  const requestId=useRef<string | null>(null);
  const inFlight=useRef(false);

  async function refresh() {
    setLoading(true); setError('');
    try {
      const response=await fetch('/api/shops/wholesale-catalog',{cache:'no-store'});
      const data=await response.json();
      if (!response.ok || !data.success || !Array.isArray(data.products)) throw new Error(data.message || 'Catalogue unavailable.');
      setProducts(data.products);
    } catch(e) {
      setProducts([]); setError(e instanceof Error ? e.message : 'Catalogue unavailable.');
    } finally {setLoading(false);}
  }
  useEffect(()=>{void refresh();},[]);
  const available=products.filter(p=>p.available);
  const product=(sku:string)=>products.find(p=>p.sku===sku);
  const eligible=!loading && lines.length>0 && lines.every(line=>{
    const p=product(line.sku);
    return p?.available && Number.isSafeInteger(line.quantity) && line.quantity>=p.minimumQty && line.quantity<=1000;
  }) && new Set(lines.map(x=>x.sku)).size===lines.length;
  const total=lines.reduce((n,line)=>n+(product(line.sku)?.pricePaise??0)*line.quantity,0);
  const add=()=>setLines(prev=>[...prev,{sku:'',quantity:0}]);

  async function submit(e:React.FormEvent) {
    e.preventDefault();
    if (!eligible || inFlight.current) return;
    inFlight.current=true; setSaving(true); setError('');
    try {
      requestId.current ??= crypto.randomUUID();
      const response=await fetch('/api/shops/'+encodeURIComponent(shop.id)+'/orders',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({requestId:requestId.current,notes,items:lines.map(line=>({
          sku:line.sku,quantity:line.quantity,expectedPricePaise:product(line.sku)?.pricePaise
        }))})
      });
      const data=await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || 'Unable to confirm request. Check Retail Partners before retrying.');
      setResult({totalPaise:data.totalPaise,status:data.status}); onCreated();
    } catch(e) {setError(e instanceof Error ? e.message : 'Unable to confirm request. Retry this same request.');}
    finally {inFlight.current=false;setSaving(false);}
  }
  return <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
    <div role="dialog" aria-modal="true" aria-label="Request wholesale order" className="bg-white rounded-3xl max-w-xl w-full max-h-full overflow-y-auto p-6 shadow-2xl border border-amber-300 space-y-4">
      <div className="flex justify-between items-center">
        <div><h3 className="font-serif font-bold text-lg text-stone-900">Request wholesale order</h3><p className="text-xs text-stone-500">{shop.shopName} {shop.shopCode}</p></div>
        <button type="button" onClick={onClose} disabled={saving} aria-label="Close order request"><X className="w-5 h-5"/></button>
      </div>
      {result ? <div role="status" className="bg-emerald-50 p-4 rounded-xl space-y-3"><p className="font-bold">Request saved: {money(result.totalPaise)}</p><p>Status: {result.status}. Confirm, dispatch and mark delivered in Retail Partners. Record actual collections separately.</p><Link className="underline text-emerald-800" href="/admin/retailers">Open Retail Partners</Link><button type="button" onClick={onClose} className="block w-full py-2 bg-emerald-800 text-white rounded-xl">Done</button></div> :
      <form onSubmit={submit} className="space-y-3 text-xs">
        <p className="bg-amber-50 p-3 rounded-xl text-stone-700">Prices and 1kg-per-size minimums come from the approved wholesale catalogue. The order is not delivered or paid until recorded separately.</p>
        {loading ? <p>Loading approved prices…</p> : <button type="button" disabled={saving} className="text-amber-800 underline" onClick={()=>void refresh()}>Refresh prices</button>}
        {!loading&&!available.length&&<p role="status">No wholesale products are currently available. Configure prices or stock in Retail Partners.</p>}
        {lines.map((line,i)=>{const selected=product(line.sku);return <div key={i} className="grid grid-cols-12 items-center gap-2 p-3 rounded-xl border border-stone-200">
          <div className="col-span-6">
            <label className="sr-only" htmlFor={'wholesale-sku-'+i}>Product {i+1}</label>
            <select id={'wholesale-sku-'+i} value={line.sku} required disabled={saving} className="w-full p-2 border rounded-lg" onChange={e=>{
              const p=product(e.target.value);setLines(prev=>prev.map((x,j)=>j===i?{sku:e.target.value,quantity:p?.minimumQty??0}:x));
            }}><option value="">Choose product</option>{line.sku&&!selected?.available&&<option value={line.sku} disabled>Unavailable</option>}{available.map(p=><option key={p.sku} value={p.sku} disabled={lines.some((x,j)=>i!==j&&x.sku===p.sku)}>{p.name}</option>)}</select>
          </div>
          <div className="col-span-2"><label className="sr-only" htmlFor={'wholesale-qty-'+i}>Jars {i+1}</label><input id={'wholesale-qty-'+i} type="number" min={selected?.minimumQty??1} max={1000} step={1} required value={line.quantity||''} disabled={saving||!selected?.available} onChange={e=>setLines(prev=>prev.map((x,j)=>j===i?{...x,quantity:Number(e.target.value)}:x))} className="w-full p-2 border rounded-lg"/><p className="text-[10px]">Min {selected?.minimumQty??'—'}</p></div>
          <p className="col-span-3 font-bold">{selected?money(selected.pricePaise):'—'} / jar</p>
          <button type="button" aria-label="Remove product" disabled={saving} onClick={()=>setLines(prev=>prev.filter((_,j)=>j!==i))} className="col-span-1 text-stone-500"><Trash2 className="w-4 h-4"/></button>
        </div>;})}
        <button type="button" onClick={add} disabled={saving||loading||lines.length>=available.length} className="w-full p-2 border rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50"><Plus className="w-4 h-4"/> Add wholesale product</button>
        <label className="block">Order notes (optional)<textarea value={notes} maxLength={500} onChange={e=>setNotes(e.target.value)} disabled={saving} className="w-full p-2 border rounded-xl"/></label>
        <div className="bg-emerald-50 p-3 rounded-xl flex justify-between font-bold"><span>Estimated order total</span><span>{money(total)}</span></div>
        {error&&<p role="alert" className="bg-red-50 text-red-800 p-3 rounded-xl">{error}</p>}
        <button type="submit" disabled={!eligible||saving} className="w-full py-3 bg-amber-800 text-white font-bold rounded-xl disabled:opacity-50">{saving?'Submitting…':'Request order'}</button>
      </form>}
    </div>
  </div>;
}
