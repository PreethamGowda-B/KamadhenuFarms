'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {Users,Search,UserCheck,ShieldCheck,Copy,ExternalLink,Mail,MapPin,ArrowRight,RefreshCw,Wallet,Settings2} from 'lucide-react';
import { SalesReport, money, type Report } from '../../sales/SalesReport';
import { authorizationLabels, type AuthorizationStatus } from '@/lib/agentPolicy';

type Agent={id:string;name:string;number:string;email:string;territory:string;eligible:boolean;enabled:boolean;
  hiringStatus?:string;authorization?:AuthorizationStatus;accessBlocker?:AuthorizationStatus;emailValid?:boolean;validFrom?:string|null;validUntil?:string|null;
  dailyKg:number;monthlyKg:number;fieldPaise:number;onlinePaise:number};
const endpoint='/api/admin/sales-team';
const origin='https://www.kamadhenuhoneyfarms.in';
const active=(a:Agent)=>a.enabled&&a.eligible;
const input='block w-full mt-1 rounded-xl border border-stone-200 bg-white p-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/40';
const panel='rounded-2xl border border-[#e1e6dc] bg-white shadow-sm';
const button='inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold border border-stone-200 bg-white hover:bg-stone-50 disabled:opacity-50';
function AccessBadge({agent}:{agent:Agent}){return <span className={'inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold '+(active(agent)?'bg-emerald-50 text-emerald-800':'bg-amber-50 text-amber-900')}>{active(agent)?'Active':agent.enabled?'Blocked':'Disabled'}</span>}

export default function SalesTeam(){
 const [agents,setAgents]=useState<Agent[]>([]),[selected,select]=useState(''),[search,setSearch]=useState('');
 const [message,setMessage]=useState(''),[success,setSuccess]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [report,setReport]=useState<Report|null>(null),[reportLoading,setReportLoading]=useState(false),[reportError,setReportError]=useState('');
 const [revision,refresh]=useState(0),[tab,setTab]=useState<'access'|'sales'>('access');
 const agent=agents.find(x=>x.id===selected);
 const filtered=agents.filter(a=>(a.name+' '+a.number+' '+a.email+' '+(a.territory||'')).toLowerCase().includes(search.toLowerCase()));
 const activeCount=agents.filter(active).length;
 useEffect(()=>{
  const controller=new AbortController();
  setLoading(true);
  fetch(endpoint,{cache:'no-store',signal:controller.signal}).then(async res=>{
   const data=await res.json();if(!res.ok||!Array.isArray(data.agents))throw new Error(data.message||'Unable to load agents.');
   setAgents(data.agents);select(previous=>{const requested=new URLSearchParams(window.location.search).get('agent');return data.agents.some((x:Agent)=>x.id===previous)?previous:data.agents.some((x:Agent)=>x.id===requested)?requested!:data.agents[0]?.id||'';});
  }).catch(e=>{if(!controller.signal.aborted){setSuccess(false);setMessage(e instanceof Error?e.message:'Unable to load agents.');}})
  .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return ()=>controller.abort();
 },[revision]);
 useEffect(()=>{
  if(!selected)return;
  const controller=new AbortController();
  setReport(null);setReportLoading(true);setReportError('');
  fetch(endpoint+'?agentId='+encodeURIComponent(selected),{cache:'no-store',signal:controller.signal}).then(async res=>{
   const data=await res.json();if(!res.ok)throw new Error(data.message||'Unable to load report.');setReport(data.summary||null);
  }).catch(e=>{if(!controller.signal.aborted)setReportError(e instanceof Error?e.message:'Unable to load report.');})
  .finally(()=>{if(!controller.signal.aborted)setReportLoading(false);});
  return ()=>controller.abort();
 },[selected,revision]);
 async function save(body:object){
  if(!agent||busy)return;setBusy(true);setMessage('');setSuccess(false);
  try{
   const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,agentId:agent.id})});
   const data=await response.json();
   if(!response.ok)return setMessage(data.message||'Unable to save.');
   setSuccess(true);setMessage('Changes saved.');refresh(v=>v+1);
  }catch{setMessage('Refresh to confirm whether your change was saved.');}
  finally{setBusy(false);}
 }
 async function copy(value:string,label:string){
  try{await navigator.clipboard.writeText(value);setSuccess(true);setMessage(label+' copied.');}
  catch{setSuccess(false);setMessage('Copy this link manually: '+value);}
 }
 function choose(id:string){if(busy||id===selected)return;setReport(null);select(id);setTab('access');setMessage('');}
 function approve(row:Report['rows'][number]){
  const action=row.stage==='Approved'?'paid':'approve';
  const reference=action==='paid'?window.prompt('Only record a completed payment. Enter the payment reference for '+money(row.amount/100)+' to '+agent?.name):undefined;
  if(action==='paid'&&!reference?.trim())return;
  if(action==='approve'&&!confirm('Approve '+money(row.amount/100)+' for '+agent?.name+' on '+row.number+'?'))return;
  void save({action,reference,key:row.key,amount:row.amount});
 }
 return <div className="max-w-[1500px] mx-auto p-4 sm:p-7 xl:p-10 space-y-6 text-stone-900">
  <header className="flex flex-wrap items-start justify-between gap-4">
   <div><p className="text-sm text-stone-500 font-medium">Wholesale & field sales</p><h1 className="text-3xl font-bold tracking-tight mt-1 text-[#233b2e]">Sales agents</h1><p className="text-sm text-stone-600 mt-2">Manage sign-in access, sales targets and commission payouts.</p></div>
   <div className="flex flex-wrap gap-2"><button className={button} onClick={()=>refresh(v=>v+1)} disabled={loading||busy}><RefreshCw size={16}/> Refresh</button><Link href="/admin/recruitment" className={button}>Manage applicants <ArrowRight size={16}/></Link></div>
  </header>
  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
   {([{label:'Total selected / hired',value:agents.length,Icon:Users},{label:'Portal active',value:activeCount,Icon:UserCheck},{label:'Access disabled / blocked',value:agents.length-activeCount,Icon:ShieldCheck}]).map(({label,value,Icon})=><div key={label} className={panel+' p-4 sm:p-5 flex gap-3 items-center'}>
    <div className="hidden sm:grid w-11 h-11 rounded-xl bg-[#f1f4ec] place-items-center text-[#365741] shrink-0"><Icon size={20}/></div><div><p className="text-xs font-medium text-stone-500">{label}</p><p className="text-2xl font-bold tabular-nums mt-1">{loading?'…':value}</p></div></div>)}
  </div>
  {message&&<div role="status" className={'rounded-xl p-3 text-sm break-words '+(success?'bg-emerald-50 text-emerald-900':'bg-amber-50 text-amber-950')}>{message}</div>}
  <div className="grid xl:grid-cols-[minmax(245px,310px)_minmax(0,1fr)] gap-4 items-start">
   <section className={panel+' min-w-0 overflow-hidden'}>
    <div className="p-4 border-b border-stone-100"><h2 className="font-bold text-lg">Agent directory</h2><label className="relative block mt-3"><Search size={17} className="absolute left-3 top-3.5 text-stone-400"/><input aria-label="Search agents" className="w-full rounded-xl border border-stone-200 py-3 pl-10 pr-3 text-sm" placeholder="Name or sales ID" value={search} onChange={e=>setSearch(e.target.value)}/></label></div>
    <div className="max-h-[440px] overflow-auto divide-y divide-stone-100">
     {loading&&!agents.length?<p className="p-5 text-sm text-stone-500">Loading agents…</p>:!filtered.length?<p className="p-5 text-sm text-stone-500">{agents.length?'No matching agents.':'No eligible applications yet.'}</p>:filtered.map(a=><button key={a.id} onClick={()=>choose(a.id)} disabled={busy} aria-pressed={selected===a.id} className={'w-full text-left p-4 flex gap-3 items-center border-l-[3px] '+(selected===a.id?'bg-[#f0f5eb] border-[#548062]':'border-transparent hover:bg-stone-50')}>
      <span className="w-9 h-9 rounded-full bg-[#e6eadf] text-[#345440] font-semibold text-sm grid place-items-center shrink-0">{a.name.split(' ').slice(0,2).map(s=>s[0]).join('').toUpperCase()}</span>
      <span className="flex-1 min-w-0"><span className="block font-semibold text-sm break-words">{a.name}</span><span className="block font-mono text-[11px] text-stone-500 mt-1">{a.number}</span></span><AccessBadge agent={a}/>
     </button>)}
    </div>
   </section>
   {agent?<div className="space-y-4 min-w-0">
    <section className={panel+' p-5 sm:p-6'}>
     <div className="flex flex-wrap justify-between gap-3">
      <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-bold break-words">{agent.name}</h2><AccessBadge agent={agent}/></div>
       <p className="mt-1 font-mono text-sm text-stone-500">{agent.number} {agent.hiringStatus?'· '+agent.hiringStatus:''}</p>
       <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-stone-600"><span className="flex gap-2 items-center min-w-0 break-all"><Mail size={15} className="shrink-0"/>{agent.email}</span><span className="flex gap-2 items-center"><MapPin size={15}/>{agent.territory||'Territory not set'}</span></div>
      </div>
      <Link href={'/admin/recruitment/applications/'+encodeURIComponent(agent.id)} className={button+' self-start'}>Onboarding <ExternalLink size={15}/></Link>
     </div>
     <div className="mt-5 grid sm:grid-cols-2 gap-3">
      <div className="rounded-xl border border-stone-200 p-3"><p className="text-xs font-medium text-stone-500">Private portal sign-in</p><p className="mt-1 text-sm font-semibold">{active(agent)?'Enabled — email code required':agent.enabled?'Blocked by eligibility':'Not enabled'}</p><button className="mt-3 flex items-center gap-2 text-sm font-semibold text-emerald-900" onClick={()=>void copy(origin+'/sales/login?id='+encodeURIComponent(agent.number),'Sign-in link')}><Copy size={15}/> Copy login link</button></div>
      <div className="rounded-xl border border-stone-200 p-3"><p className="text-xs font-medium text-stone-500">Public ID verification</p><p className="mt-1 text-sm font-semibold">{agent.authorization?authorizationLabels[agent.authorization]:'Check verification page'}</p><a className="mt-3 flex items-center gap-2 text-sm font-semibold text-emerald-900" href={origin+'/verify/'+encodeURIComponent(agent.number)} target="_blank" rel="noreferrer"><ExternalLink size={15}/> Check public ID</a></div>
     </div>
     <p className="text-xs text-stone-500 mt-3">Send the login link to the agent. The verification link is for retailers checking their ID.</p>
    </section>
    <nav aria-label="Sales agent management" className="flex flex-wrap gap-2 border-b border-stone-200 pb-3">
     {([['access','Access & settings',Settings2],['sales','Sales & payouts',Wallet]] as const).map(([key,label,Icon])=><button key={key} disabled={busy} onClick={()=>setTab(key)} aria-pressed={tab===key} className={'flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold '+(tab===key?'bg-[#244536] text-white':'bg-white border border-stone-200 hover:bg-stone-50')}><Icon size={16}/>{label}</button>)}
    </nav>
    {tab==='access'?<form key={JSON.stringify([agent.id,agent.enabled,agent.territory,agent.fieldPaise,agent.onlinePaise,agent.dailyKg,agent.monthlyKg])} className={panel+' p-5 sm:p-6 space-y-5 text-sm min-w-0'} onSubmit={e=>{
     e.preventDefault();const f=new FormData(e.currentTarget);const enabled=f.has('enabled');
     if(enabled&&!agent.eligible){setSuccess(false);setMessage('Resolve the eligibility issue in Recruitment before saving enabled access.');return;}
     if(enabled!==agent.enabled&&!confirm((enabled?'Enable access for ':'Suspend portal access for ')+agent.name+' ('+agent.email+')?'))return;
     void save({action:'configure',enabled,territory:f.get('territory'),dailyKg:Number(f.get('dailyKg')),monthlyKg:Number(f.get('monthlyKg')),fieldPaise:Math.round(Number(f.get('fieldPaise'))*100),onlinePaise:Math.round(Number(f.get('onlinePaise'))*100)});
    }}>
     <h3 className="text-lg font-bold">Access & territory</h3>
     <label className="flex items-center gap-3 rounded-xl bg-[#f6f8f3] border border-stone-200 p-4 font-semibold"><input name="enabled" type="checkbox" className="w-5 h-5 accent-emerald-800" disabled={!agent.enabled&&!agent.eligible} defaultChecked={agent.enabled}/> Enable sales access</label>
     {!agent.eligible&&<div className="p-3 rounded-xl bg-amber-50 text-amber-950 text-sm">{agent.emailValid===false?'Registered email is invalid.':agent.accessBlocker&&agent.accessBlocker!=='active'?authorizationLabels[agent.accessBlocker]+'.':'Verify hiring status and authorization dates.'} <Link className="underline font-semibold" href={'/admin/recruitment/applications/'+encodeURIComponent(agent.id)}>Open onboarding</Link></div>}
     <div className="grid sm:grid-cols-3 gap-3"><label className="block font-medium">Territory<input name="territory" defaultValue={agent.territory||''} className={input}/></label><div className="p-3 rounded-xl border border-stone-200"><p className="text-xs text-stone-500">Authorization starts</p><p className="font-semibold mt-1">{agent.validFrom||'Not recorded'}</p></div><div className="p-3 rounded-xl border border-stone-200"><p className="text-xs text-stone-500">Authorization expires</p><p className="font-semibold mt-1">{agent.validUntil||'Not recorded'}</p></div></div>
     <hr className="border-stone-100"/><div><h3 className="text-lg font-bold">Commission & targets</h3><p className="text-xs text-stone-500 mt-1">Rates are applied to future qualifying sales. Zero disables the corresponding rate or target.</p></div>
     <div className="grid sm:grid-cols-2 gap-4">{([['fieldPaise','Field commission (₹/kg)'],['onlinePaise','Online commission (₹/kg)'],['dailyKg','Daily target (kg)'],['monthlyKg','Monthly target (kg)']] as const).map(([key,label])=><label key={key} className="block font-medium">{label}<input name={key} type="number" required min="0" step="0.01" defaultValue={agent[key]/(key.endsWith('Paise')?100:1)} className={input}/></label>)}</div>
     <button disabled={busy||loading} className="rounded-xl bg-[#244536] text-white font-semibold px-6 py-3 w-full sm:w-auto disabled:opacity-50">Save settings</button>
    </form>:<section className={panel+' p-5 sm:p-6 min-w-0'}><h3 className="font-bold text-xl mb-4">Sales & commissions</h3>{reportLoading?<p>Loading sales report…</p>:reportError?<p role="alert" className="text-red-700">{reportError}</p>:report?<><p className="text-sm text-stone-500 mb-4">Today {report.daily} kg · This month {report.monthly} kg</p><SalesReport key={selected} data={report} onAction={approve}/></>:<div className="rounded-xl bg-stone-50 p-5 text-sm text-stone-600">No sales report available. Enable portal access to begin tracking sales.</div>}</section>}
   </div>:<section className={panel+' p-8 text-center text-stone-500'}>Select an agent to manage their account.</section>}
  </div>
 </div>;
}
