import { ShoppingBag, Package, Gift, Store, Users, UserCheck, BarChart3, Settings, ShieldCheck, FileText, Star, BriefcaseBusiness, MapPin } from 'lucide-react';

export const adminGroups = [
 {label:'Store & orders',items:[
  {label:'Online orders',description:'Customer orders & payments',href:'/admin/orders',icon:ShoppingBag,aliases:['/orders']},
  {label:'Products & stock',description:'Inventory & availability',href:'/admin/products',icon:Package,aliases:[]},
  {label:'Invoices',description:'Billing & receipts',href:'/admin/invoices',icon:FileText,aliases:['/invoices']},
  {label:'Customers',description:'Order history & contacts',href:'/admin/customers',icon:UserCheck,aliases:['/customers']},
 ]},
 {label:'Wholesale & field sales',items:[
  {label:'Shop directory',description:'Register shops & collections',href:'/admin/shops',icon:MapPin,aliases:['/shops']},
  {label:'Wholesale portal',description:'Retailer access, prices & orders',href:'/admin/retailers',icon:Store,aliases:[]},
  {label:'Sales agents',description:'Sign-in, targets & commission',href:'/admin/sales-team',icon:Users,aliases:[]},
 ]},
 {label:'Hiring',items:[
  {label:'Applicants & onboarding',description:'Applications & hiring',href:'/admin/recruitment',icon:BriefcaseBusiness,aliases:['/dashboard','/applications']},
  {label:'Hiring analytics',description:'Recruitment reports',href:'/admin/recruitment/analytics',icon:BarChart3,aliases:['/analytics']},
 ]},
 {label:'Customer experience',items:[
  {label:'Product reviews',description:'Moderate purchase feedback',href:'/admin/product-reviews',icon:Star,aliases:[]},
  {label:'Batch QR & deliveries',description:'Traceability & schedules',href:'/admin/honey-experience',icon:ShieldCheck,aliases:[]},
  {label:'Offers & referrals',description:'Discounts & reward codes',href:'/admin/referrals',icon:Gift,aliases:['/referrals']},
 ]},
 {label:'Settings',items:[
  {label:'Admin settings',description:'Security & business settings',href:'/admin/settings',icon:Settings,aliases:['/settings']},
 ]},
];
export function currentAdminItem(pathname:string|null){
 const path=pathname||'';
 return adminGroups.flatMap(g=>g.items).sort((a,b)=>b.href.length-a.href.length)
  .find(item=>[item.href,...item.aliases].some(route=>path===route||path.startsWith(route+'/')));
}
