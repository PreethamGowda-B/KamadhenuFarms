'use client';
import { useEffect, useState } from 'react';
import { Store, Link2, ChartColumn, BadgeCheck, Copy, MessageCircle } from 'lucide-react';
import { money, SalesReport, type Report } from './SalesReport';
import type { WholesaleCatalogItem } from '@/lib/retailer-policy';

type Collection={id:string;number:string;shopId:string;name:string;due:number};
type Data = {collections:Collection[];summary:Report; shops:{id:string;shopName:string;shopCode:string;city:string}[];
  catalog: WholesaleCatalogItem[]|null;requests:{id:string;shop:{shopName:string};totalPaise:number;status:string}[]};
type Agent={fullName:string;applicationNo:string;workingTerritory:string};
const tabs=[['Field',Store],['Online',Link2],['Income',ChartColumn],['My ID',BadgeCheck]] as const;
const button='inline-flex items-center justify-center gap-2 text-sm px-4 py-3 rounded-xl font-bold bg-[#153c30] text-white disabled:opacity-50';
export default function PartnerPanel({agent,order}:{agent:Agent;order?:{shopId:string}}){
  const [data,setData]=useState<Data>();
  const [tab,setTab]=useState('Field');
  const [shop,setShop]=useState('');
  const [qty,setQty]=useState<Record<string,number>>({});
  const [request,setRequest]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,notify]=useState('');
  const [revision,reload]=useState(0);
  const [qr,setQr]=useState('');
  const [link,setLink]=useState('');
  useEffect(()=>{
    if(order){setTab('Field');setShop(order.shopId);document.getElementById('partner')?.scrollIntoView();}
  },[order]);
  useEffect(()=>{
    let active=true;
    fetch('/api/sales/partner',{cache:'no-store'}).then(async r=>{
      if(r.status===401){window.location.replace('/sales/login');return;}
      const result=await r.json();
      if(!active)return;
      if(!r.ok) return setError(result.message);
      setData(result);setError('');
      const publicOrigin=location.hostname.endsWith('.kamadhenuhoneyfarms.in')?'https://www.kamadhenuhoneyfarms.in':location.origin;
      setLink(publicOrigin+'/r/'+result.summary.code);
    }).catch(()=>{if(active)setError('Could not load sales. Please try again.');});
    return ()=>{active=false;};
  },[revision]);
  useEffect(()=>{
    if(tab!=='Online'||!link||qr)return;
    import('qrcode').then(module=>module.default.toDataURL(link,{width:360,margin:4,color:{dark:'#12382b'}}))
      .then(setQr).catch(()=>notify('QR unavailable. You can still copy the link.'));
  },[tab,link,qr]);
  if(error)return <p role="alert">{error} <button onClick={()=>reload(n=>n+1)} className="underline">Retry</button></p>;
  if(!data)return <p>Loading sales…</p>;
  const {summary:s,catalog,shops,requests}=data;
  const items=(catalog||[]).filter(p=>qty[p.sku]>0).map(p=>({sku:p.sku,quantity:qty[p.sku],expectedPricePaise:p.pricePaise}));
  const total=items.reduce((n,p)=>n+p.quantity*p.expectedPricePaise,0)/100;
  async function collect(c:Collection){
    const amount=Number(prompt('Amount collected in rupees for '+c.number+' (maximum '+money(c.due/100)+')'));
    if(!amount)return;
    if(!Number.isFinite(amount)||amount<0.01||amount*100>c.due+0.0001)return notify('Check the amount collected.');
    const method=prompt('Enter CASH or UPI')?.trim().toUpperCase();
    if(method!=='CASH'&&method!=='UPI')return;
    const reference=method==='UPI'?prompt('Enter UPI payment reference')?.trim():'';
    if(method==='UPI'&&!reference)return;
    if(!confirm('Record '+money(amount)+' already collected from '+c.name+' via '+method+'?'))return;
    setBusy(true);
    try{
      const res=await fetch('/api/shops/'+encodeURIComponent(c.shopId)+'/payments',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({orderId:c.id,amount,paymentMethod:method,reference})});
      if(res.ok)window.location.reload();
      else notify((await res.json()).message||'Could not record collection.');
    }catch{notify('Refresh to check the payment before retrying.');}
    finally{setBusy(false);}
  }
  async function submit(){
    if(!shop||!items.length||busy)return;
    if(!confirm('Send this '+money(total)+' order to the farm for confirmation?'))return;
    const requestId=request||crypto.randomUUID();setRequest(requestId);setBusy(true);notify('');
    try{
      const response=await fetch('/api/sales/partner',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({requestId,items,shopId:shop})});
      const result=await response.json();
      if(!response.ok)return notify(result.message);
      setRequest('');setQty({});setShop('');notify('Sent to the farm for confirmation.');reload(n=>n+1);
    } catch {notify('Connection interrupted. Retry the same request to check it.');}
    finally{setBusy(false);}
  }
  return <section id="partner" className="bg-white border rounded-3xl overflow-hidden shadow-sm scroll-mt-32">
    <div className="bg-[#123b2f] text-white p-5 sm:p-7">
      <div className="flex flex-wrap justify-between gap-4 items-end">
        <div><p className="uppercase text-[11px] font-bold tracking-[.17em] text-[#f2d899]">Field & online · This month</p>
          <p className="font-serif text-4xl mt-2">{s.monthly} kg</p></div>
        <div><p className="text-xs text-[#f2d899]">Approved for payout</p><p className="text-2xl font-bold">{money(s.approved/100)}</p></div>
      </div>
      <div className="grid sm:grid-cols-2 gap-4 mt-5">
        {([['Today',s.daily,s.dailyKg],['This month',s.monthly,s.monthlyKg]] as const).map(([label,n,goal])=>
          <div key={label}><p className="flex justify-between gap-2 text-xs">{label}<span>{n}{goal?' / '+goal:''} kg</span></p>
            {goal>0&&<div className="mt-2 rounded-full h-1.5 bg-white/15"><div className="h-full rounded-full bg-[#f1cc7a]" style={{width:Math.min(100,n/goal*100)+'%'}}/></div>}</div>)}
      </div>
    </div>
    <div className="grid grid-cols-4 border-b">{tabs.map(([name,Icon])=>
      <button key={name} aria-pressed={tab===name} onClick={()=>{setTab(name);notify('');}} className={'flex items-center gap-1 flex-col sm:flex-row justify-center py-4 font-bold text-xs sm:text-sm '+(name===tab?'bg-[#f9efd8] text-amber-900':'text-stone-600')}>
        <Icon size={18}/>{name}</button>)}</div>
    <div className="p-4 sm:p-6 space-y-4 text-sm">
      {notice&&<p role="status" className="bg-amber-50 p-3 rounded-xl">{notice}</p>}
      {tab==='Field'&&<>
        <div className="flex justify-between items-center flex-wrap gap-2">
          <h2 className="text-xl font-serif">Wholesale orders</h2>
          <a href="/shop-form" className="underline font-semibold text-emerald-900">Register a shop</a>
        </div>
        <label className="block">Order for an existing shop
          <select disabled={busy} className="block border rounded-xl p-3 mt-2 w-full text-base" value={shop} onChange={e=>{setShop(e.target.value);setQty({});setRequest('');notify('');}}>
            <option value="">Choose a shop</option>{shops.map(x=><option key={x.id} value={x.id}>{x.shopName} · {x.city} · {x.shopCode}</option>)}
          </select></label>
        <details open={!!shop||undefined}><summary className="font-semibold cursor-pointer py-2">Wholesale price list</summary>
          {!catalog?.length&&<p>Ask the farm to check wholesale availability.</p>}
          <form onSubmit={e=>{e.preventDefault();void submit();}}>
            {catalog?.map(p=><label key={p.sku} className="flex items-center gap-3 border-t py-3">
              <img alt="" loading="lazy" src={p.image} className="object-contain h-12 w-12 rounded-lg"/>
              <span className="flex-1 min-w-0">{p.name}<br/><b>{money(p.pricePaise/100)}</b> · {p.available?'Min '+p.minimumQty:'Unavailable'}</span>
              {shop&&p.available&&<input type="number" aria-label={p.name+' quantity'} disabled={busy} inputMode="numeric" placeholder="Qty"
                className="border rounded-lg p-2 w-20 text-base" min={p.minimumQty} max={1000} value={qty[p.sku]||''}
                onChange={e=>{setRequest('');setQty({...qty,[p.sku]:Number(e.target.value)});}}/>}
            </label>)}
            {shop&&<button disabled={busy||!total} className={button+' w-full'}>Request order · {money(total)}</button>}
          </form>
        </details>
        {data.collections.length>0&&<details><summary className="py-2 cursor-pointer font-semibold">Record a collection ({data.collections.length})</summary>
          {data.collections.map(c=><div key={c.id} className="border-t py-3 flex flex-wrap gap-2 justify-between items-center">
            <p>{c.name} · {c.number}<br/>Due {money(c.due/100)}</p>
            <button disabled={busy} className={button} onClick={()=>collect(c)}>Record collection</button>
          </div>)}
        </details>}
        {requests.map(r=><p key={r.id} className="border-t pt-2">{r.shop.shopName} · {money(r.totalPaise/100)} · {r.status}</p>)}
      </>}
      {tab==='Online'&&<div className="flex flex-wrap gap-5 items-center">
        <div className="flex-1 min-w-0 basis-56 space-y-3"><h2 className="text-2xl font-serif">Your honey shop link</h2>
          <p>Share this link with customers. Orders in the same browser within seven days count toward your sales unless another agent’s link is opened. Customers can still use eligible coupons.</p>
          <input aria-label="Personal shopping link" readOnly value={link} onFocus={e=>e.target.select()} className="border p-3 rounded-xl w-full text-base"/>
          <div className="flex flex-wrap gap-2">
            <button className={button} onClick={async()=>{try{await navigator.clipboard.writeText(link);notify('Link copied.');}catch{notify('Select and copy the link above.');}}}><Copy size={15}/>Copy</button>
            <a className={button} target="_blank" rel="noreferrer" href={'https://wa.me/?text='+encodeURIComponent('Shop Kamadhenu Honey Farms '+link)}><MessageCircle size={16}/>WhatsApp</a>
          </div></div>
        {qr&&<a download="kamadhenu-honey.png" href={qr} className="text-center mx-auto underline"><img className="w-44" src={qr} alt="Personal shop QR code"/>Download QR code</a>}
      </div>}
      {tab==='Income'&&<><p>Field {money(s.fieldPaise/100)}/kg · Online {money(s.onlinePaise/100)}/kg</p><SalesReport data={s}/></>}
      {tab==='My ID'&&<div className="bg-[#133a30] text-white rounded-2xl max-w-md mx-auto p-6 break-words">
        <p className="text-amber-200 uppercase tracking-widest text-xs">Kamadhenu Honey Farms</p>
        <p className="text-2xl font-serif mt-6">{agent.fullName}</p><p>{agent.applicationNo}</p>
        <p className="mt-4">Sales partner · {agent.workingTerritory}</p>
        <a className="inline-block underline mt-4" href={'/verify/'+encodeURIComponent(agent.applicationNo)}>Verify authorization ↗</a>
      </div>}
    </div>
  </section>;
}
