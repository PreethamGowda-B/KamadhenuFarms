'use client';
import { useEffect, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { Package, QrCode, CalendarDays, RefreshCw, ShieldCheck } from 'lucide-react';
import { PRODUCTS } from '@/lib/products';
import { PUBLIC_ORIGIN } from '@/lib/premium-experience';
import { adminJson } from '@/lib/admin-json';
import '../../retailer/retail.css';
type Batch = {code:string;productId:string;origin:string;harvestedOn:string;packedOn:string;published:boolean};
type Plan = {id:string;customerName:string;offerId:string;quantity:number;intervalDays:number;nextDate:string;status:string};
type AdminData = {batches:Batch[];plans:Plan[];writesEnabled:boolean};
export default function AdminExperience(){
 const [data,setData]=useState<AdminData|null>(null),[status,setStatus]=useState(''),[loading,setLoading]=useState(true),[good,setGood]=useState(false),[busy,setBusy]=useState(false);
 const [code,setCode]=useState(''),[productId,setProductId]=useState('p1'),[origin,setOrigin]=useState(''),[harvestedOn,setHarvestedOn]=useState(''),[packedOn,setPackedOn]=useState('');
 async function load(){
   setLoading(true);setStatus('');setGood(false);
   try{const json=await adminJson<AdminData>(await fetch('/api/premium?view=admin',{cache:'no-store'}));if(!Array.isArray(json.batches)||!Array.isArray(json.plans))throw Error('Invalid farm operations data.');setData(json);return true}
   catch(err){setData(null);setStatus(err instanceof Error?err.message:'Unable to load administration.');return false}
   finally{setLoading(false)}
 }
 useEffect(()=>{void load()},[]);
 async function submit(body:object){
   setBusy(true);setStatus('');setGood(false);
   try{await adminJson(await fetch('/api/premium',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));if(await load()){setGood(true);setStatus('Saved successfully.');return true}}
   catch(err){setStatus(err instanceof Error?err.message:'Failed to save.')}finally{setBusy(false)}return false
 }
 async function download(batch:Batch){
   if(!batch.published)return;
   try{const png=await QRCode.toDataURL(PUBLIC_ORIGIN+'/experience?view=trace&batch='+encodeURIComponent(batch.code),{width:600,margin:4,errorCorrectionLevel:'M'});const a=document.createElement('a');a.href=png;a.download='KHF-'+batch.code+'-QR.png';a.click()}
   catch{setGood(false);setStatus('The QR label could not be generated.')}
 }
 const createBatch=async(e:FormEvent)=>{e.preventDefault();if(await submit({action:'batch-save',code,productId,origin,harvestedOn,packedOn})){setCode('');setOrigin('');setHarvestedOn('');setPackedOn('')}};
 return <div className="rp rp-admin"><main className="rp-main">
  <section className="rp-hero"><div><div className="rp-kicker">Farm operations</div><h1>Batch QR &amp; deliveries</h1><p>Manage verified batch traceability, jar QR labels and customer delivery requests.</p></div><QrCode size={62}/></section>
  <div className="rp-section-title" style={{marginTop:20}}><div><h2>Operations overview</h2><p className="rp-muted">Record real harvest and packing details only.</p></div><button className="rp-btn secondary" disabled={loading||busy} onClick={()=>void load()}><RefreshCw size={16}/>Refresh</button></div>
  {status&&<div role="status" className={'rp-alert '+(good?'ok':'')}>{status}</div>}
  {loading?<div className="rp-card rp-empty">Loading farm records…</div>:!data?<section className="rp-card rp-empty"><h2>Unable to load farm records</h2><p>Check your administrator session and Honey Experience migration, then retry.</p><button className="rp-btn dark" style={{marginTop:14}} onClick={()=>void load()}>Try again</button></section>:<>
  <div className="rp-grid rp-stats"><div className="rp-card rp-stat"><Package color="#a77927"/><p>Recent batch records</p><strong>{data.batches.length}</strong></div><div className="rp-card rp-stat"><ShieldCheck color="#a77927"/><p>Published batches</p><strong>{data.batches.filter(b=>b.published).length}</strong></div><div className="rp-card rp-stat"><CalendarDays color="#a77927"/><p>Pending delivery requests</p><strong>{data.plans.filter(p=>p.status==='REQUESTED').length}</strong></div></div>
  {!data.writesEnabled&&<div className="rp-alert" style={{marginTop:14}}>Preview is read-only. No farm records will be changed.</div>}
  <div className="rp-split rp-section" style={{gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,310px),1fr))'}}>
   <form className="rp-card rp-form" onSubmit={createBatch}><h2>Record a honey batch</h2><p>Save a draft, verify the details, then publish the record.</p><label className="rp-field">Jar batch code<input required maxLength={40} value={code} placeholder="Enter actual batch code" onChange={e=>setCode(e.target.value.toUpperCase())}/></label><label className="rp-field">Product<select value={productId} onChange={e=>setProductId(e.target.value)}>{Object.values(PRODUCTS).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label className="rp-field">Actual farm origin<input required maxLength={160} value={origin} onChange={e=>setOrigin(e.target.value)}/></label><label className="rp-field">Harvest date<input required type="date" value={harvestedOn} onChange={e=>setHarvestedOn(e.target.value)}/></label><label className="rp-field">Pack date<input required type="date" min={harvestedOn} value={packedOn} onChange={e=>setPackedOn(e.target.value)}/></label><button className="rp-btn dark" disabled={busy||!data.writesEnabled}>Save unpublished record</button></form>
   <section className="rp-card"><h2>Batch records</h2><p>QR labels link to the production site. Print only once the traceability page is live.</p>{!data.batches.length?<div className="rp-empty"><QrCode size={32}/><p>No batch records entered yet.</p></div>:data.batches.map(b=><article className="rp-row" key={b.code}><div><strong>{b.code} · {PRODUCTS[b.productId]?.name??b.productId}</strong><p>{b.origin}</p><p>Harvested {b.harvestedOn} · Packed {b.packedOn}</p><span className={'rp-pill '+(!b.published?'warn':'')}>{b.published?'PUBLISHED':'DRAFT'}</span><div className="rp-actions" style={{marginTop:10}}><button className="rp-btn secondary" disabled={busy||!data.writesEnabled} onClick={()=>void submit({action:'batch-publish',code:b.code,published:!b.published})}>{b.published?'Unpublish':'Publish verified record'}</button>{b.published&&<button className="rp-btn dark" onClick={()=>void download(b)}><QrCode size={15}/>Download QR</button>}</div></div></article>)}</section>
  </div>
  <section className="rp-card rp-section"><h2>Delivery requests</h2>{data.plans.length?data.plans.map(p=><article key={p.id} className="rp-row"><div><strong>{p.customerName} · {p.offerId}</strong><p>{p.quantity} jar(s) every {p.intervalDays} days · Target {p.nextDate}</p><span className={'rp-pill '+(p.status==='REQUESTED'?'warn':'')}>{p.status}</span></div>{p.status==='REQUESTED'&&<button className="rp-btn dark" disabled={busy||!data.writesEnabled} onClick={()=>void submit({action:'plan-activate',id:p.id})}>Confirm after contacting customer</button>}</article>):<div className="rp-empty">No open delivery requests.</div>}<p>Confirming a request records the schedule only. Existing checkout handles payments; no automatic billing or dispatch occurs.</p></section>
  </>}
 </main></div>
}

