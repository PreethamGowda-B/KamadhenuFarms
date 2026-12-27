'use client';
import {useCallback,useEffect,useState} from 'react';
import {Star,MessageSquare,RefreshCw,ShieldCheck} from 'lucide-react';
import {adminJson} from '@/lib/admin-json';
import '../../retailer/retail.css';
type Review={id:string;author:string;productId:string;size:string;rating:number;comment:string;status:string;createdAt:string;hasPhoto:boolean};
const names:Record<string,string>={p1:'Pure Raw Honey',p2:'Dry Fruits Honey',p3:'Bee-Crafted Honey Comb Jar',p4:'Honey Cake'};
const tabs=[['PENDING','Awaiting review'],['PUBLISHED','Published'],['HIDDEN','Hidden']];
export default function AdminProductReviews(){
 const [status,setStatus]=useState('PENDING'),[reviews,setReviews]=useState<Review[]>([]),[message,setMessage]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState('');
 const load=useCallback(async()=>{
  setLoading(true);setReviews([]);setMessage('');
  try{const data=await adminJson<{reviews:Review[]}>(await fetch('/api/admin/product-reviews?status='+status,{cache:'no-store'}));if(!Array.isArray(data.reviews))throw Error('Invalid review data.');setReviews(data.reviews)}
  catch(e){setMessage(e instanceof Error?e.message:'Unable to load reviews.')}finally{setLoading(false)}
 },[status]);
 useEffect(()=>{void load()},[load]);
 async function moderate(id:string,next:string){
  if(busy)return;setBusy(id);setMessage('');
  try{await adminJson(await fetch('/api/admin/product-reviews',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,status:next})}));await load()}
  catch(e){setMessage(e instanceof Error?e.message:'Unable to update.')}finally{setBusy('')}
 }
 return <div className="rp rp-admin"><main className="rp-main">
  <section className="rp-hero"><div><div className="rp-kicker">Customer trust</div><h1>Product reviews</h1><p>Manage genuine purchase feedback and share authentic customer experiences.</p></div><Star size={62}/></section>
  <div className="rp-card rp-section" style={{display:'flex',gap:12,alignItems:'flex-start'}}><ShieldCheck color="#a77927" size={25}/><div><h3>Fair review moderation</h3><p>Moderate for spam, abuse, privacy and relevance only. Publish authentic positive and negative reviews equally.</p></div></div>
  <div className="rp-section-title" style={{marginTop:28}}><h2>Review inbox</h2><button className="rp-btn secondary" disabled={loading||!!busy} onClick={()=>void load()}><RefreshCw size={16}/>Refresh</button></div>
  <nav className="rp-tabs" role="tablist" style={{marginTop:0}}>{tabs.map(([s,label])=><button key={s} role="tab" aria-selected={status===s} disabled={!!busy} onClick={()=>setStatus(s)}>{label}{status===s&&!loading&&!message?' ('+reviews.length+')':''}</button>)}</nav>
  {message&&<div className="rp-alert" role="alert">{message}</div>}
  {loading?<div className="rp-card rp-empty">Loading reviews…</div>:!message&&!reviews.length?<div className="rp-card rp-empty"><MessageSquare size={36} color="#a77927"/><h2 style={{marginTop:12}}>No {status==='PENDING'?'pending':status.toLowerCase()} reviews</h2><p>{status==='PENDING'?'New reviews from eligible customer purchases will appear here.':'Reviews in this category will appear here.'}</p></div>:<div style={{display:'grid',gap:14}}>{reviews.map(r=><article className="rp-card" key={r.id}><div className="rp-section-title"><div><h3>{names[r.productId]||r.productId} · {r.size}</h3><p>{r.author} · {new Date(r.createdAt).toLocaleDateString('en-IN')} · Verified purchase</p></div><span className={'rp-pill '+(r.status==='PENDING'?'warn':r.status==='HIDDEN'?'cancel':'')}>{r.status}</span></div><div aria-label={r.rating+' stars'} style={{color:'#a77927',display:'flex',gap:3,marginBottom:12}}>{Array.from({length:5},(_,i)=><Star key={i} size={18} fill={i<r.rating?'currentColor':'none'}/>)}</div><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',fontSize:15,color:'#25372d'}}>{r.comment}</p>{r.hasPhoto&&<img src={'/api/product-reviews/photo/'+r.id} alt="Customer review photo" width={145} height={145} style={{marginTop:12,borderRadius:12,objectFit:'contain'}}/>}<div className="rp-actions" style={{marginTop:17}}>{r.status!=='PUBLISHED'&&<button className="rp-btn dark" disabled={!!busy} onClick={()=>void moderate(r.id,'PUBLISHED')}>Publish</button>}{r.status!=='HIDDEN'&&<button className="rp-btn secondary" disabled={!!busy} onClick={()=>{if(confirm('Hide this review only for a legitimate moderation reason?'))void moderate(r.id,'HIDDEN')}}>Hide</button>}</div></article>)}</div>}
 </main></div>
}
