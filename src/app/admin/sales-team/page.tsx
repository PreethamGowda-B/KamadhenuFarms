'use client';
import { useEffect, useState } from 'react';
import { SalesReport, money, type Report } from '../../sales/SalesReport';

type Agent = {id:string;name:string;number:string;email:string;territory:string;eligible:boolean;enabled:boolean;
  dailyKg:number;monthlyKg:number;fieldPaise:number;onlinePaise:number};
const endpoint='/api/admin/sales-team';
export default function SalesTeam(){
  const [agents,setAgents]=useState<Agent[]>([]);
  const [selected,select]=useState('');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [report,setReport]=useState<Report|null>(null);
  const [revision,refresh]=useState(0);
  const agent=agents.find(x=>x.id===selected);
  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      try{
        const res=await fetch(endpoint+(selected?'?agentId='+encodeURIComponent(selected):''),{signal:controller.signal});
        const data=await res.json();
        if(!res.ok) throw new Error(data.message);
        if(selected) setReport(data.summary);
        else {setAgents(data.agents);select(data.agents[0]?.id||'');}
      }catch(e){if(!controller.signal.aborted)setMessage(e instanceof Error?e.message:'Load failed.');}
    }
    void load();return ()=>controller.abort();
  },[selected,revision]);
  async function save(body:object){
    if(!agent||busy)return;
    setBusy(true);setMessage('');
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,agentId:agent.id})});
      const data=await response.json();
      if(!response.ok)return setMessage(data.message);
      const list=await fetch(endpoint).then(r=>r.json());
      if(list.agents)setAgents(list.agents);
      setMessage('Saved.');refresh(v=>v+1);
    }catch{setMessage('Refresh to confirm whether your change was saved.');}
    finally{setBusy(false);}
  }
  function approve(row:Report['rows'][number]){
    const action=row.stage==='Approved'?'paid':'approve';
    const reference=action==='paid'?window.prompt('Only record a completed payment. Enter the payment reference for '+money(row.amount/100)+' to '+agent?.name):undefined;
    if(action==='paid'&&!reference?.trim())return;
    if(action==='approve'&&!confirm('Approve '+money(row.amount/100)+' for '+agent?.name+' on '+row.number+'?'))return;
    void save({action,reference,key:row.key,amount:row.amount});
  }
  return <main style={{fontFamily:"var(--font-inter, system-ui), sans-serif"}} className="max-w-5xl mx-auto p-4 sm:p-8 space-y-5 text-stone-900">
    <p className="text-xs tracking-widest uppercase font-bold text-amber-800">Kamadhenu Honey Farms</p>
    <h1 className="font-serif text-3xl">Sales team</h1>
    <p className="text-sm">Choose a hired agent. Check their email with them before enabling access. Share the sales ID and <a href="https://www.kamadhenuhoneyfarms.in/sales" className="underline">portal link</a> privately.</p>
    <a href="/admin/recruitment" className="inline-block underline text-emerald-900">Manage hires in Recruitment</a>
    <select aria-label="Sales agent" value={selected} disabled={busy} onChange={e=>{setReport(null);select(e.target.value);setMessage('');}}
      className="block w-full p-3 rounded-xl border bg-white">
      {!agents.length&&<option>No agent selected</option>}
      {agents.map(a=><option key={a.id} value={a.id}>{a.name} · {a.number} · {a.enabled&&a.eligible?'Active':'Inactive'}</option>)}
    </select>
    {message&&<p role="status" className="bg-amber-100 rounded-xl p-3">{message}</p>}
    {agent&&<div className="grid lg:grid-cols-[minmax(260px,1fr)_minmax(0,1.6fr)] gap-4 items-start">
      <form key={agent.id+revision} className="bg-white border rounded-2xl p-5 space-y-4 text-sm min-w-0" onSubmit={e=>{
        e.preventDefault();const f=new FormData(e.currentTarget);const enabled=f.has('enabled');
        if(enabled!==agent.enabled&&!confirm((enabled?'Enable access for ':'Suspend portal access for ')+agent.name+' ('+agent.email+')?'))return;
        void save({action:'configure',enabled,territory:f.get('territory'),dailyKg:Number(f.get('dailyKg')),monthlyKg:Number(f.get('monthlyKg')),
          fieldPaise:Math.round(Number(f.get('fieldPaise'))*100),onlinePaise:Math.round(Number(f.get('onlinePaise'))*100)});
      }}>
        <h2 className="font-bold text-lg">{agent.name}</h2><p className="break-all">{agent.email}</p>
        <label className="flex items-center gap-2 font-bold"><input name="enabled" type="checkbox" disabled={!agent.eligible} defaultChecked={agent.enabled&&agent.eligible}/> Enable sales access</label>
        {!agent.eligible&&<p>Check their status, email and authorization dates in Recruitment.</p>}
        <label className="block">Territory<input name="territory" defaultValue={agent.territory} className="border rounded-lg p-2 mt-1 w-full"/></label>
        {([['fieldPaise','Field commission (₹/kg)'],['onlinePaise','Online commission (₹/kg)'],['dailyKg','Daily target (kg)'],['monthlyKg','Monthly target (kg)']] as const).map(([key,label])=>
          <label key={key} className="block">{label}<input name={key} type="number" required min="0" step="0.01" defaultValue={agent[key]/(key.endsWith('Paise')?100:1)} className="border rounded-lg p-2 mt-1 w-full"/></label>)}
        <p className="text-xs">Zero turns off that rate or target. New rates apply to future orders. Field orders enter the ledger on delivery.</p>
        <button disabled={busy} className="rounded-xl bg-[#153c30] text-white px-5 py-3 w-full">Save settings</button>
      </form>
      <section className="bg-white border rounded-2xl p-4 min-w-0"><h2 className="font-serif text-xl mb-4">Sales & commissions</h2>
        {report&&<p className="mb-4 text-sm">Today {report.daily} kg · This month {report.monthly} kg</p>}
        {report?<SalesReport key={selected} data={report} onAction={approve}/>:<p>No sales report available.</p>}
      </section>
    </div>}
  </main>;
}
