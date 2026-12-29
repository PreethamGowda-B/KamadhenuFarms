'use client';
import {useState,useEffect,useRef} from 'react';
import Link from 'next/link';
import {usePathname,useRouter} from 'next/navigation';
import {LogOut,X,ChevronRight,ShieldCheck} from 'lucide-react';
import {adminGroups,currentAdminItem} from './adminNavigation';

interface AdminSidebarProps {mobileOpen?:boolean;onClose?:()=>void}
export default function AdminSidebar({mobileOpen=false,onClose}:AdminSidebarProps={}){
 const pathname=usePathname(),router=useRouter(),[loggingOut,setLoggingOut]=useState(false);
 const navRef=useRef<HTMLElement>(null);
 const active=currentAdminItem(pathname);
 useEffect(()=>{navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({block:'nearest'});},[pathname,mobileOpen]);
 if(!pathname||pathname.includes('login'))return null;
 async function logout(){
  if(loggingOut)return;setLoggingOut(true);
  try{await fetch('/api/admin/logout',{method:'POST'});}catch(e){console.error('Logout error',e);}
  finally{router.push('/admin/login');setLoggingOut(false);}
 }
 return <>
  {mobileOpen&&<button type="button" aria-label="Close navigation" onClick={onClose} className="fixed inset-0 bg-stone-950/45 z-40 lg:hidden"/>}
  <aside className={`khf-admin-sidebar fixed lg:sticky top-0 left-0 h-dvh w-[276px] max-w-[88vw] shrink-0 z-50 flex flex-col text-white bg-[#1b3028] border-r border-[#30483b] transition-transform duration-200 ${mobileOpen?'translate-x-0 shadow-2xl':'-translate-x-full lg:translate-x-0'}`}>
   <div className="flex items-center gap-3 px-5 py-5 border-b border-white/10 shrink-0">
    <div className="w-10 h-10 shrink-0 rounded-xl bg-[#d8ab59] text-[#1b3028] grid place-items-center"><ShieldCheck className="w-6 h-6"/></div>
    <div className="min-w-0"><p className="font-bold text-sm leading-tight">Kamadhenu</p><p className="text-[11px] text-[#d8ab59] font-medium tracking-wider uppercase mt-0.5">Admin workspace</p></div>
    <button type="button" onClick={onClose} aria-label="Close sidebar" className="lg:hidden ml-auto p-2 rounded-lg hover:bg-white/10"><X className="w-5 h-5"/></button>
   </div>
   <nav ref={navRef} aria-label="Admin navigation" className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-4">
    {adminGroups.map(group=><section key={group.label}>
      <h2 className="px-3 mb-1 text-[10px] font-bold tracking-wider uppercase text-[#b3c2b8]">{group.label}</h2>
      <div className="space-y-0.5">{group.items.map(item=>{const Icon=item.icon;const selected=item.href===active?.href;return <Link key={item.href} href={item.href} onClick={onClose}
        aria-current={selected?'page':undefined} title={item.description}
        className={'flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm transition-colors '+(selected?'bg-[#eddfba] text-[#20362c] font-bold':'text-[#e2e9e2] hover:bg-white/10 font-medium')}>
        <Icon className={'w-[18px] h-[18px] shrink-0 '+(selected?'text-[#805d20]':'text-[#d8ab59]')}/>
        <span className="flex-1 min-w-0 leading-tight">{item.label}</span>{selected&&<ChevronRight className="w-3.5 h-3.5 shrink-0"/>}
      </Link>})}</div>
    </section>)}
   </nav>
   <div className="p-3 border-t border-white/10 shrink-0">
    <button onClick={logout} disabled={loggingOut} className="w-full flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-semibold text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-50">
     <LogOut className="w-4 h-4"/>{loggingOut?'Signing out…':'Sign out'}
    </button>
   </div>
  </aside>
 </>;
}
