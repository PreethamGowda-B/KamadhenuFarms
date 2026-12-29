'use client';
import { useEffect, useState } from 'react';

export default function SalesLogin({onSuccess}:{onSuccess?:(agent:{id:string;fullName:string;applicationNo:string})=>void}){
  const [identifier,setId] = useState('');
  const [returnPath,setReturnPath]=useState('');
  useEffect(()=>{
    const query=new URLSearchParams(window.location.search);
    const id=query.get('id')?.trim().toUpperCase()||'';
    const document=query.get('document')||'';
    const allowed=['OFFER_LETTER','AUTHORIZATION_LETTER','COMMISSION_POLICY','PRICE_CATALOGUE','SALES_GUIDELINES','CODE_OF_CONDUCT','COMPLETE_ONBOARDING_PACK'];
    if(/^[A-Z0-9-]{5,48}$/.test(id)){
      setId(id);
      if(allowed.includes(document))setReturnPath('/verify/'+encodeURIComponent(id)+'/document/'+document);
    }
  },[]);
  const [code,setCode] = useState('');
  const [pending,setPending] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  async function submit(){
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/sales/login',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({identifier,...(pending?{code}:{})})});
      const data = await res.json();
      if (!res.ok || !data.success) return setError(data.message || 'Unable to sign in.');
      if (data.pending) return setPending(true);
      if (onSuccess) onSuccess(data.salesperson);
      else window.location.replace(returnPath || '/sales');
    } catch { setError('Connection interrupted. Please try again.'); }
    finally { setBusy(false); }
  }
  return <form className="space-y-4 mt-6 text-left text-sm text-stone-800" onSubmit={e=>{e.preventDefault();void submit();}}>
    <label className="block font-semibold">Sales ID
      <input required autoComplete="username" maxLength={48} disabled={pending || busy} value={identifier}
        onChange={e=>setId(e.target.value.toUpperCase())} placeholder="KHF-2026-001"
        className="block mt-1 w-full rounded-xl bg-white border border-stone-300 p-3 text-base"/>
    </label>
    {pending ? <>
      <p role="status">If your account is active, check your registered email for a six-digit code. It expires in five minutes.</p>
      <label className="block font-semibold">Email code
        <input required autoFocus autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
          value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}
          className="block mt-1 w-full rounded-xl border border-stone-300 p-3 text-xl tracking-[.25em]"/>
      </label></> : <p>We’ll send a one-time code to your registered email.</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <button disabled={busy} className="rounded-xl bg-[#163f32] text-white font-bold w-full py-3.5 disabled:opacity-60">
      {busy?'Please wait…':pending?'Verify and sign in':'Send sign-in code'}</button>
    {pending && <button type="button" disabled={busy} onClick={()=>{setPending(false);setCode('');setError('');}}
      className="text-amber-900 underline">Change ID or request a new code after one minute</button>}
  </form>;
}

