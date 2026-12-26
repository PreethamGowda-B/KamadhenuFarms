'use client';
import { useEffect, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { PRODUCTS } from '@/lib/products';
import { PUBLIC_ORIGIN } from '@/lib/premium-experience';
import '../../experience/experience.css';

type Batch = { code:string;productId:string;origin:string;harvestedOn:string;packedOn:string;published:boolean };
type Plan = {id:string;customerName:string;offerId:string;quantity:number;intervalDays:number;nextDate:string;status:string};
type AdminData = {batches:Batch[];plans:Plan[];writesEnabled:boolean};
export default function AdminExperience(){
  const [data,setData]=useState<AdminData|null>(null);
  const [status,setStatus]=useState('Loading…');
  const [code,setCode]=useState('');
  const [productId,setProductId]=useState('p1');
  const [origin,setOrigin]=useState('');
  const [harvestedOn,setHarvestedOn]=useState('');
  const [packedOn,setPackedOn]=useState('');
  const [busy,setBusy]=useState(false);
  async function load(){
    try{const res=await fetch('/api/premium?view=admin',{cache:'no-store'});const json=await res.json();if(!res.ok)throw new Error(json.message);setData(json);setStatus('');}
    catch(err){setData(null);setStatus(err instanceof Error?err.message:'Unable to load administration.');}
  }
  useEffect(()=>{void load();},[]);
  async function submit(body:object){
    setBusy(true);setStatus('');
    try{const res=await fetch('/api/premium',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const json=await res.json();if(!res.ok)throw new Error(json.message);await load();setStatus('Saved successfully.');}
    catch(err){setStatus(err instanceof Error?err.message:'Failed to save.');}finally{setBusy(false);}
  }
  async function download(batch:Batch){
    if(!batch.published)return;
    try{const url=PUBLIC_ORIGIN+'/experience?view=trace&batch='+encodeURIComponent(batch.code);
      const png=await QRCode.toDataURL(url,{width:600,margin:4,errorCorrectionLevel:'M'});
      const a=document.createElement('a');a.href=png;a.download='KHF-'+batch.code+'-QR.png';a.click();
    }catch{setStatus('The QR label could not be generated.');}
  }
  return <main className="hx"><div className="hx-wrap"><header className="hx-section-head"><p className="hx-eyebrow">FARM OPERATIONS</p><h1 style={{fontSize:'2.5rem'}}>Honey experience</h1><p>Publish real batch records and manage customer delivery requests. QR codes point to the production store; print only after the feature is deployed there.</p><a className="hx-link" href="/admin">Back to admin</a></header>
    {status&&<p className="hx-status" role="status">{status}</p>}
    {!data?<p>Batch and delivery management requires an administrator session and the additive database migration.</p>:<>
      {!data.writesEnabled&&<p className="hx-status">Preview is read-only; no production data will be changed.</p>}
      <div className="hx-gift-grid"><form className="hx-summary" onSubmit={(e:FormEvent)=>{e.preventDefault();void submit({action:'batch-save',code,productId,origin,harvestedOn,packedOn});}}><h3>Record a honey batch</h3><label>Jar batch code<input required maxLength={40} value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/></label><label>Product<select value={productId} onChange={e=>setProductId(e.target.value)}>{Object.values(PRODUCTS).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>Actual farm origin<input required maxLength={160} value={origin} onChange={e=>setOrigin(e.target.value)}/></label><label>Harvest date<input required type="date" value={harvestedOn} onChange={e=>setHarvestedOn(e.target.value)}/></label><label>Pack date<input required type="date" min={harvestedOn} value={packedOn} onChange={e=>setPackedOn(e.target.value)}/></label><button className="hx-primary" disabled={busy||!data.writesEnabled}>Save unpublished record</button></form>
      <div className="hx-summary"><h3>Batch records</h3>{data.batches.length?data.batches.map(b=><article className="hx-plan" key={b.code}><strong>{b.code} · {PRODUCTS[b.productId]?.name}</strong><p>{b.origin} · Harvested {b.harvestedOn} · Packed {b.packedOn}</p><p>{b.published?'Published':'Unpublished'}</p><div className="hx-actions"><button className="hx-secondary" disabled={busy||!data.writesEnabled} onClick={()=>void submit({action:'batch-publish',code:b.code,published:!b.published})}>{b.published?'Unpublish':'Publish verified record'}</button>{b.published&&<button className="hx-secondary" onClick={()=>void download(b)}>Download QR</button>}</div></article>):<p>No batch records entered.</p>}</div></div>
      <div className="hx-summary" style={{marginTop:20}}><h3>Delivery requests</h3>{data.plans.length?data.plans.map(p=><article key={p.id} className="hx-plan"><strong>{p.customerName} · {p.offerId}</strong><p>{p.quantity} jar(s) every {p.intervalDays} days · Target {p.nextDate} · {p.status}</p>{p.status==='REQUESTED'&&<button className="hx-secondary" disabled={busy||!data.writesEnabled} onClick={()=>void submit({action:'plan-activate',id:p.id})}>Confirm after contacting customer</button>}</article>):<p>No open delivery requests.</p>}<p className="hx-note">Confirmation records the agreed schedule only. Collect payment through the normal checkout after contacting the customer. No automatic order, billing or dispatch occurs.</p></div>
    </>}
  </div></main>;
}
