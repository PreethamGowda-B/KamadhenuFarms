import Link from 'next/link';
import { headers } from 'next/headers';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSalesSessionFromRequest } from '@/lib/salesAuth';
import { getAdminSessionFromRequestAsync } from '@/lib/auth';
import { fieldAuthorizationStatus } from '@/lib/agentPolicy';
import DocumentViewerClient from './DocumentViewerClient';

interface Props { params: Promise<{ salesId:string;docType:string }> }
export const revalidate=0;
export const metadata={title:'Private sales documents | Kamadhenu Honey Farms',robots:{index:false,follow:false}};
const DOC_TITLES:Record<string,string>={
 OFFER_LETTER:'Offer & Sales Engagement Letter',AUTHORIZATION_LETTER:'Official Sales Authorization Letter',
 COMMISSION_POLICY:'Sales Commission Policy & Structure',PRICE_CATALOGUE:'Product & Price Catalogue',
 SALES_GUIDELINES:'Sales Reporting & Field Guidelines',CODE_OF_CONDUCT:'Sales Executive Code of Conduct',
 COMPLETE_ONBOARDING_PACK:'Complete onboarding pack'
};
export default async function DocumentViewPage({params}:Props){
 const {salesId,docType}=await params;
 const id=salesId.trim().toUpperCase();
 const prompt=(title:string,message:string,signIn=false)=><main className="min-h-dvh bg-stone-50 grid place-items-center p-5">
   <section className="bg-white border border-stone-200 rounded-3xl p-8 max-w-md w-full text-center shadow-sm space-y-4">
     <h1 className="text-2xl font-bold text-[#153c30]">{title}</h1><p className="text-sm text-stone-600">{message}</p>
     {signIn&&<Link className="block bg-[#153c30] text-white rounded-xl p-3 font-semibold" href={'/sales/login?id='+encodeURIComponent(id)+'&document='+encodeURIComponent(docType)}>Sign in securely</Link>}
     <Link className="block text-sm underline text-emerald-900" href={'/verify/'+encodeURIComponent(id)}>Back to ID verification</Link>
   </section></main>;
 if(!Object.hasOwn(DOC_TITLES,docType))return prompt('Document not found','Check the document link.');
 const request=new NextRequest('https://www.kamadhenuhoneyfarms.in/',{headers:new Headers(await headers())});
 const admin=await getAdminSessionFromRequestAsync(request);
 const agent=admin?null:await getSalesSessionFromRequest(request);
 if(!admin&&(!agent||agent.applicationNo.toUpperCase()!==id))return prompt('Private onboarding document','Sign in using your own sales account to view your documents.',true);
 try{
   const candidate=await prisma.application.findFirst({
     where:{applicationNo:{equals:id,mode:'insensitive'}},
     select:{id:true,applicationNo:true,fullName:true,status:true,isAuthActive:true,authValidFrom:true,authValidUntil:true,salesPortal:{select:{enabled:true}}},
   });
   if(!candidate||(!admin&&(candidate.id!==agent?.id||fieldAuthorizationStatus(candidate)!=='active')))return prompt('Document unavailable','Contact the farm for assistance.');
   // Do not generate new official-looking documents from unapproved application values.
   const doc=await prisma.onboardingDocument.findFirst({where:{applicationId:candidate.id,docType,status:{in:['APPROVED','SENT']}},orderBy:{version:'desc'},select:{title:true,contentSnapshot:true}});
   if(!doc)return prompt('Document not yet available','The farm has not approved or sent this document yet. Please contact the administrator.');
   const snapshot=JSON.parse(doc.contentSnapshot);
   if(typeof snapshot.html!=='string'||!snapshot.html)return prompt('Document unavailable','The saved document could not be read.');
   return <DocumentViewerClient htmlContent={snapshot.html} docTitle={doc.title||DOC_TITLES[docType]} candidateName={candidate.fullName} applicationNo={candidate.applicationNo} verificationUrl={'/verify/'+encodeURIComponent(candidate.applicationNo)}/>;
 }catch{return prompt('Document unavailable','Please try again later.');}
}
