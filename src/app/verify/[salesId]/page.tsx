import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { authorizationLabels, fieldAuthorizationStatus } from '@/lib/agentPolicy';
import { ShieldCheck, ShieldAlert, ArrowRight, MapPin, CalendarDays, Fingerprint } from 'lucide-react';

interface Props { params: Promise<{ salesId: string }> }
export const revalidate = 0;
export const metadata = { title:'Verify sales representative | Kamadhenu Honey Farms', robots:{index:false,follow:false} };

export default async function VerificationPage({params}:Props) {
  const {salesId}=await params;
  const normalizedId=salesId.trim().toUpperCase();
  let unavailable=false;
  // Only the real database can establish public authorization. Never fall back to demo data.
  const candidate=await prisma.application.findFirst({
    where:{OR:[{applicationNo:{equals:normalizedId,mode:'insensitive'}},{id:salesId}]},
    select:{id:true,applicationNo:true,fullName:true,workingTerritory:true,preferredSalesArea:true,
      city:true,engagementType:true,status:true,isAuthActive:true,authValidFrom:true,authValidUntil:true,
      salesPortal:{select:{enabled:true}}},
  }).catch(()=>{unavailable=true;return null;});
  const state=candidate?fieldAuthorizationStatus(candidate):null;
  const active=state==='active';
  const title=unavailable?'Verification temporarily unavailable':!candidate?'Sales ID not found':active?'Authorized representative':state==='revoked'?'Authorization revoked':'Authorization not active';
  const detail=unavailable?'We could not check the latest record. Please try again before placing an order.':
    !candidate?'Check the sales ID or contact the farm.':
    active?'This representative is authorized to represent Kamadhenu Honey Farms.':
    state==='revoked'?'This authorization has been revoked.':
    'This representative is not currently authorized. Contact the farm before placing an order.';
  const login='/sales/login?id='+encodeURIComponent(normalizedId);
  return <main className="min-h-dvh bg-[#f6f4ed] grid place-items-center px-4 py-10" style={{fontFamily:'var(--font-inter, system-ui), sans-serif'}}>
    <section className="w-full max-w-xl overflow-hidden rounded-3xl bg-white shadow-xl shadow-stone-900/10 border border-stone-200">
      <header className="bg-[#153c30] p-6 sm:p-8 text-white">
        <div className="flex items-center gap-3"><div className="w-12 h-12 bg-white/10 rounded-xl grid place-items-center"><ShieldCheck className="text-[#e5bd69] w-7 h-7"/></div>
          <div><p className="text-sm font-semibold">Kamadhenu Honey Farms</p><p className="text-xs text-emerald-100/80 mt-1">Official field verification</p></div></div>
        <h1 className="mt-6 text-2xl sm:text-3xl font-semibold tracking-tight">Verify a sales representative</h1>
        <p className="text-sm mt-2 text-emerald-50/80">For shops and customers checking a representative’s credentials.</p>
      </header>
      <div className="p-5 sm:p-8 space-y-5">
        <div role="status" className={'flex items-start gap-3 p-4 rounded-2xl border '+(active?'bg-emerald-50 text-emerald-900 border-emerald-200':'bg-amber-50 text-amber-950 border-amber-200')}>
          {active?<ShieldCheck className="w-7 h-7 shrink-0"/>:<ShieldAlert className="w-7 h-7 shrink-0"/>}
          <div><h2 className="font-bold text-lg">{title}</h2><p className="text-sm mt-1">{detail}</p>{!active&&state&&<p className="text-xs font-semibold mt-2">{authorizationLabels[state]}</p>}</div>
        </div>
        {active&&candidate&&<dl className="divide-y divide-stone-100 rounded-2xl border border-stone-200">
          <div className="p-4"><dt className="text-xs text-stone-500">Representative</dt><dd className="font-bold text-lg mt-1">{candidate.fullName}</dd></div>
          <div className="flex items-center gap-3 p-4"><Fingerprint className="w-5 h-5 text-amber-700 shrink-0"/><div><dt className="text-xs text-stone-500">Sales ID</dt><dd className="font-mono font-semibold">{candidate.applicationNo}</dd></div></div>
          <div className="flex items-center gap-3 p-4"><MapPin className="w-5 h-5 text-amber-700 shrink-0"/><div><dt className="text-xs text-stone-500">Territory</dt><dd className="font-semibold">{candidate.workingTerritory||candidate.preferredSalesArea||candidate.city}</dd></div></div>
          <div className="flex items-center gap-3 p-4"><CalendarDays className="w-5 h-5 text-amber-700 shrink-0"/><div><dt className="text-xs text-stone-500">Valid until</dt><dd className="font-semibold">{candidate.authValidUntil||'No expiry date recorded'}</dd></div></div>
        </dl>}
        <div className="rounded-2xl bg-stone-50 p-4 text-sm text-stone-700"><strong className="block mb-1">Are you the sales agent?</strong>This page only verifies your ID. To manage orders, shops and commissions, sign in to the private sales portal.
          <Link href={login} className="mt-3 flex items-center justify-center gap-2 rounded-xl bg-[#153c30] py-3 font-semibold text-white">Sales partner sign-in <ArrowRight className="w-4 h-4"/></Link>
          {active&&candidate&&<Link href={'/verify/'+encodeURIComponent(candidate.applicationNo)+'/document/COMPLETE_ONBOARDING_PACK'} className="mt-3 block text-center font-semibold text-emerald-900 underline">View private onboarding documents</Link>}
        </div>
        <p className="text-xs leading-relaxed text-stone-500">Only pay official Kamadhenu Honey Farms accounts. Do not pay a representative’s personal bank or UPI account. For help: <a className="underline" href="tel:+919980114675">+91 99801 14675</a>.</p>
      </div>
    </section>
  </main>;
}
