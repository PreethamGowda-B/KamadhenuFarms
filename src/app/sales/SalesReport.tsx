'use client';
import { useState } from 'react';
import type { Summary } from '@/lib/agentPolicy';

export const money = (rupees:number) => '₹'+rupees.toLocaleString('en-IN',{maximumFractionDigits:2});
export type Report = Summary & {code:string;dailyKg:number;monthlyKg:number;fieldPaise:number;onlinePaise:number};
type Row = Report['rows'][number];
export function SalesReport({data,onAction}:{data:Report;onAction?:(sale:Row)=>void}){
  const [month,setMonth]=useState('');
  const [channel,setChannel]=useState('');
  const [count,setCount]=useState(10);
  const rows=data.rows.filter(row=>row.date.startsWith(month) && (!channel||channel===row.channel));
  function download(){
    const csv=[['Date','Channel','Order','Honey kg','Total INR','Delivery','Payment','Commission INR','Stage'],
      ...rows.map(r=>[r.date,r.channel,r.number,r.grams/1000,r.value,r.delivery,r.payment,r.amount/100,r.stage])]
      .map(line=>line.map(cell=>'"'+String(cell).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
    const a=document.createElement('a'); a.href=url; a.download='sales-'+(month||'all')+'.csv'; a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <div className="space-y-4 text-sm text-stone-800">
    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
      {([['Field sales',data.field],['Online sales',data.online],['Approved, unpaid',data.approved/100],['Paid out',data.paid/100]] as const).map(([label,total])=>
        <div key={label} className="rounded-xl bg-[#f6f2e8] p-3">
          <div className="text-xs text-stone-600">{label}</div><b className="text-lg break-all">{money(total)}</b>
        </div>)}
    </div>
    <p>All-time commission on fully paid, delivered orders <b>{money(data.earned/100)}</b>. Rates apply from the date they were set.</p>
    <div className="flex flex-wrap gap-2">
      <select aria-label="Channel" className="p-2 rounded-lg border" value={channel} onChange={e=>setChannel(e.target.value)}>
        <option value="">Both channels</option><option value="field">Field</option><option value="online">Online</option>
      </select>
      <select aria-label="Report month" className="p-2 rounded-lg border" value={month} onChange={e=>setMonth(e.target.value)}>
        <option value="">All months</option>{Array.from(new Set(data.rows.map(r=>r.date.slice(0,7)))).map(m=><option key={m}>{m}</option>)}
      </select>
      <button onClick={download} disabled={!rows.length} className="font-bold text-emerald-900 p-2 underline">Download CSV</button>
    </div>
    {!rows.length && <p>No orders for this selection.</p>}
    {rows.slice(0,count).map(row=><div key={row.key} className="border-t pt-3 flex gap-3 items-start justify-between flex-wrap break-words">
      <div className="min-w-0"><p className="capitalize text-xs text-stone-600">{row.channel} · {row.date}</p>
        <b>{row.number}</b><p>{row.grams/1000} kg · {money(row.value)}</p>
        <p className="text-xs">{row.delivery.replaceAll('_',' ')} · {row.payment.replaceAll('_',' ')}</p></div>
      <div><p className="text-xs">{row.stage}</p><b>{money(row.amount/100)}</b>
      {onAction && ['For review','Approved'].includes(row.stage) && <button onClick={()=>onAction(row)}
        className="block mt-2 rounded-lg px-4 py-2 bg-emerald-900 text-white">{row.stage==='Approved'?'Record payment':'Approve'}</button>}</div>
    </div>)}
    {rows.length>count && <button onClick={()=>setCount(count+20)} className="p-3 underline">Show more</button>}
  </div>;
}
