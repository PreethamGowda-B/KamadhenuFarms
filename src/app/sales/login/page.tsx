import SalesLogin from '../SalesLogin';

export const metadata = { title:'Sales partner sign-in | Kamadhenu Honey Farms', robots:{index:false} };

export default function Page(){
  return <main style={{fontFamily:"var(--font-inter, system-ui), sans-serif"}} className="min-h-dvh grid place-items-center p-4 bg-[#102e26]">
    <section className="w-full max-w-md rounded-3xl overflow-hidden bg-[#fffbf2] shadow-2xl">
      <div className="bg-cover bg-center h-40 flex items-end p-6" style={{backgroundImage:'linear-gradient(transparent,#201608c9),url(/assets/raw_honey_banner.jpg)'}}>
        <p className="font-serif text-2xl text-white">Kamadhenu Honey Farms</p>
      </div>
      <div className="p-6 sm:p-9">
        <p className="uppercase tracking-[.19em] text-[11px] font-bold text-amber-800">Sales partners</p>
        <h1 className="text-3xl text-[#153c30] font-serif mt-2">Welcome back</h1>
        <p className="mt-2 text-sm text-stone-600">Manage retail shops and online sales in one place.</p>
        <SalesLogin />
      </div>
    </section>
  </main>;
}
