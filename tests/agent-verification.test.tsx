import {describe,it,expect,vi,beforeEach} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import VerificationPage from '@/app/verify/[salesId]/page';
import DocumentPage from '@/app/verify/[salesId]/document/[docType]/page';
import {adminGroups,currentAdminItem} from '@/components/admin/adminNavigation';
const m=vi.hoisted(()=>({candidate:vi.fn(),document:vi.fn(),agent:vi.fn(),admin:vi.fn()}));
vi.mock('@/lib/prisma',()=>({prisma:{application:{findFirst:m.candidate},onboardingDocument:{findFirst:m.document}}}));
vi.mock('@/lib/salesAuth',()=>({getSalesSessionFromRequest:m.agent}));
vi.mock('@/lib/auth',()=>({getAdminSessionFromRequestAsync:m.admin}));
vi.mock('next/headers',()=>({headers:async()=>new Headers()}));
vi.mock('@/app/verify/[salesId]/document/[docType]/DocumentViewerClient',()=>({default:({htmlContent}:{htmlContent:string})=><div>{htmlContent}</div>}));
const candidate={id:'test-id',applicationNo:'KHF-2026-005',fullName:'Test representative',status:'SELECTED',isAuthActive:true,authValidFrom:null,authValidUntil:null,salesPortal:{enabled:true},city:'Bengaluru'};
const params={params:Promise.resolve({salesId:candidate.applicationNo})};
const docParams={params:Promise.resolve({...candidate,salesId:candidate.applicationNo,docType:'COMPLETE_ONBOARDING_PACK'})};
describe('Verification and admin navigation',()=>{
 beforeEach(()=>{vi.resetAllMocks();m.candidate.mockResolvedValue(candidate);m.document.mockResolvedValue({title:'Test document',contentSnapshot:JSON.stringify({html:'Approved content'})})});
 it('shows selected enabled representatives and a separate sign-in link',async()=>{
  const markup=renderToStaticMarkup(await VerificationPage(params));
  expect(markup).toContain('Authorized representative');
  expect(markup).toContain('Test representative');
  expect(markup).toContain('/sales/login?id=KHF-2026-005');
 });
 it('does not expose inactive or unavailable representative details',async()=>{
  m.candidate.mockResolvedValueOnce({...candidate,salesPortal:{enabled:false}});
  expect(renderToStaticMarkup(await VerificationPage(params))).not.toContain('Test representative');
  m.candidate.mockRejectedValueOnce(Error('database unavailable'));
  expect(renderToStaticMarkup(await VerificationPage(params))).toContain('Verification temporarily unavailable');
 });
 it('protects onboarding documents from unsigned or other sales accounts',async()=>{
  expect(renderToStaticMarkup(await DocumentPage(docParams))).toContain('Private onboarding document');
  expect(m.candidate).not.toHaveBeenCalled();
  m.agent.mockResolvedValue({id:'other',applicationNo:'KHF-2026-999'});
  expect(renderToStaticMarkup(await DocumentPage(docParams))).not.toContain('Approved content');
  m.agent.mockResolvedValue({id:candidate.id,applicationNo:candidate.applicationNo});
  expect(renderToStaticMarkup(await DocumentPage(docParams))).toContain('Approved content');
  expect(m.document).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({status:{in:['APPROVED','SENT']}})}));
 });
 it('preserves all admin routes and highlights the correct nested page',()=>{
  expect(adminGroups.flatMap(g=>g.items)).toHaveLength(13);
  expect(currentAdminItem('/admin/recruitment/analytics')?.label).toBe('Hiring analytics');
  expect(currentAdminItem('/admin/recruitment/applications/test')?.label).toBe('Applicants & onboarding');
  expect(currentAdminItem('/admin/shops')?.label).toBe('Shop directory');
 });
});
