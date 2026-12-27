'use client';
import { useEffect, useState, type FormEvent } from 'react';
import Image from 'next/image';
import { SeasonalPrice } from '@/components/SeasonalPrice';
import { ArrowRight, ArrowLeft, Gift, Leaf, ScanLine, ShoppingBag, Sparkles, CalendarDays, Heart, CheckCircle2, MessageCircle } from 'lucide-react';
import type { MerchantOffer } from '@/lib/merchant-catalog';
import { guideProducts, normalizeBatchCode, type GuideIntent } from '@/lib/premium-experience';
import './experience.css';

type Plan = { id: string; offerId: string; quantity: number; intervalDays: number; nextDate: string; status: string };
type Account = { name: string; progress: { points: number; delivered: number; tier: string; next: number | null }; rewards: { rewardCode: string; discountPercent: number; minPurchaseKg: number }[]; referrals: { code: string; discountPercent: number; minPurchaseKg: number }[]; plans: Plan[] | null; writesEnabled: boolean };
type Batch = { code: string; productId: string; origin: string; harvestedOn: string; packedOn: string };
const tabs = [
  ['discover', 'Discover', Leaf], ['guide', 'Honey guide', Sparkles], ['gift', 'Gifting', Gift], ['club', 'Honey Club', Heart], ['delivery', 'Delivery plans', CalendarDays], ['trace', 'Trace your jar', ScanLine],
] as const;
const productNames: Record<string,string> = { p1:'Pure Raw Honey', p2:'Dry Fruits Honey', p3:'Bee-Crafted Honey Comb Jar', p4:'Honey Cake' };
const money = (n:number) => '₹' + n.toLocaleString('en-IN');
const wa = (message: string) => 'https://wa.me/919980114675?text=' + encodeURIComponent(message);
const validView = (view: string) => tabs.some(t => t[0] === view) ? view : 'discover';
const goals = [
  { id: 'try', title: 'Try raw honey', text: 'Start with a smaller jar.' },
  { id: 'family', title: 'Family pantry', text: 'A larger jar for everyday use.' },
  { id: 'gift', title: 'Something special', text: 'Raw honey with mixed dry fruits.' },
  { id: 'nuts', title: 'Avoid added nuts', text: 'Explore the raw honey range; contact us about cross-contact.' },
  { id: 'compare', title: 'Compare our honey', text: 'See current sizes and prices.' },
];
async function request(view: string, body?: object) {
  const response = await fetch('/api/premium?view=' + encodeURIComponent(view), body ? { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body), cache:'no-store' } : { cache:'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || 'Unable to complete your request.');
  return data;
}
export default function Experience({offers, stockAvailable, initialView, initialBatch, aiEnabled}:{offers:MerchantOffer[];stockAvailable:boolean;initialView:string;initialBatch:string;aiEnabled:boolean}) {
  const [view,setView] = useState(initialBatch ? 'trace' : validView(initialView));
  const [goal,setGoal] = useState('try');
  const [question,setQuestion] = useState('');
  const [allowAi,setAllowAi] = useState(false);
  const [guideAnswer,setGuideAnswer] = useState<{intent:GuideIntent;mode:string}|null>(null);
  const [guideBusy,setGuideBusy] = useState(false);
  const [guideError,setGuideError] = useState('');
  const askGuide=async(e:FormEvent)=>{
    e.preventDefault();setGuideBusy(true);setGuideError('');
    try{
      const answer=await request('guide',{action:'guide-question',question,allowAi});
      setGuideAnswer(answer);if(goals.some(g=>g.id===answer.intent))setGoal(answer.intent);
    }catch(err){setGuideError(err instanceof Error?err.message:'Could not answer. Please contact the farm.');}
    finally{setGuideBusy(false);}
  };
  const [account,setAccount] = useState<Account|null>(null);
  const [accountStatus,setAccountStatus] = useState('Loading your account…');
  const [batchCode,setBatchCode] = useState(initialBatch);
  const [batch,setBatch] = useState<Batch|null>(null);
  const [batchStatus,setBatchStatus] = useState('');
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [basket,setBasket] = useState<Record<string,number>>({});
  const [occasion,setOccasion] = useState('A thoughtful gift');
  const [giftNote,setGiftNote] = useState('');
  const [planOffer,setPlanOffer] = useState(offers.find(o=>o.availability==='in_stock')?.id || '');
  const [interval,setIntervalDays] = useState(30);
  const [quantity,setQuantity] = useState(1);
  const available = offers.filter(o=>o.availability==='in_stock');
  const basketItems = available.filter(o=>basket[o.id]>0);
  const total = basketItems.reduce((sum,o)=>sum+o.price*basket[o.id],0);
  const loadAccount = async () => {
    try { const data = await request('account'); setAccount(data); setAccountStatus(''); }
    catch(err) { setAccount(null); setAccountStatus(err instanceof Error?err.message:'Account unavailable.'); }
  };
  useEffect(()=> { if (view==='club'||view==='delivery') void loadAccount(); },[view]);
  const lookup = async (code:string) => {
    const clean=normalizeBatchCode(code); setBatch(null);
    if (!clean) { setBatchStatus('Enter the code printed on your jar.'); return; }
    setBusy(true); setBatchStatus('Looking up your batch…');
    try {
      const response=await fetch('/api/premium?view=batch&code='+encodeURIComponent(clean),{cache:'no-store'});
      const data=await response.json(); if(!response.ok)throw new Error(data.message);
      setBatch(data.batch);setBatchStatus('');
    }catch(err){setBatchStatus(err instanceof Error?err.message:'Unable to look up batch.');}
    finally{setBusy(false);}
  };
  useEffect(()=> { if(initialBatch) void lookup(initialBatch); },[initialBatch]);
  const changeView=(key:string)=>{setView(key);setMessage('');window.history.replaceState(null,'','/experience?view='+key);};
  const onTabKey = (e:React.KeyboardEvent<HTMLButtonElement>, index:number) => {
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(index+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
    changeView(tabs[next][0]);document.getElementById('tab-'+tabs[next][0])?.focus();
  };
  const addGift=()=>{
    if(!basketItems.length)return;
    try {sessionStorage.setItem('khf_premium_basket',JSON.stringify({createdAt:Date.now(),items:basketItems.map(o=>({id:o.productId,size:o.size,qty:basket[o.id]}))}));window.location.assign('/?premiumBasket=1#products');}
    catch {setMessage('Browser storage is unavailable. Please add products from the shop instead.');}
  };
  const updatePlan=async(body:object)=>{
    setBusy(true);setMessage('');
    try {await request('account',body);setMessage('Your delivery plan has been updated. No payment was taken.');await loadAccount();}
    catch(err){setMessage(err instanceof Error?err.message:'Unable to update the plan.');}finally{setBusy(false);}
  };
  const productCard=(o:MerchantOffer)=><article className="hx-product" key={o.id}><a href={o.path}><Image src={o.imagePath} alt={o.title} width={360} height={360} className="hx-product-image" /></a><div><h3><a href={o.path}>{o.title}</a></h3><p><SeasonalPrice price={o.price} /></p><a className="hx-link" href={o.path}>View jar <ArrowRight size={15}/></a></div></article>;
  return <main className="hx">
    <header className="hx-header"><a className="hx-brand" href="/"><span className="hx-mark"><Leaf size={23}/></span><span>KAMADHENU<small>HONEY FARMS</small></span></a><a className="hx-link" href="/#products"><ShoppingBag size={18}/> Shop honey</a></header>
    <div className="hx-wrap">
      <a href="/" className="hx-back"><ArrowLeft size={16}/> Back to the farm</a>
      <section className="hx-hero">
        <div><p className="hx-eyebrow">FROM OUR HIVES TO YOUR HOME</p><h1>A little closer<br/> to nature.</h1><p>Discover our honey, choose a thoughtful gift, or follow the journey of your own jar.</p><button className="hx-primary" onClick={()=>changeView('guide')}>Find your honey <ArrowRight size={18}/></button></div>
        <div className="hx-hero-photo"><Image src="/assets/hero_honey.jpg" alt="Honey pouring into a glass jar" fill sizes="(max-width: 700px) 90vw, 45vw" priority/></div>
      </section>
      <nav className="hx-tabs" role="tablist" aria-label="Honey experiences">{tabs.map(([key,label,Icon],index)=><button id={'tab-'+key} key={key} role="tab" aria-selected={view===key} aria-controls="experience-panel" tabIndex={view===key?0:-1} onKeyDown={e=>onTabKey(e,index)} onClick={()=>changeView(key)}><Icon size={18}/>{label}</button>)}</nav>
      <section role="tabpanel" id="experience-panel" aria-labelledby={'tab-'+view} className="hx-panel">
        {view==='discover'&&<><div className="hx-section-head"><p className="hx-eyebrow">THE FARM JOURNEY</p><h2>From hive to table</h2><p>Explore the beekeeping story behind Kamadhenu Honey Farms in Thavarekere.</p></div><div className="hx-journey">{[
          ['Our bee colonies','/assets/farm_purity.jpg','The farm and our bee boxes are at the heart of our honey.'],
          ['The harvest','/assets/raw_honey_pour.jpg','Raw honey is carefully collected and handled without added sugar.'],
          ['Your jar','/assets/raw_honey_details.jpg','Choose your honey and look for a batch code on participating jars.'],
        ].map(([title,img,desc],i)=><article key={title}><div className="hx-journey-img"><Image src={img} alt={title} fill sizes="(max-width: 700px) 90vw, 30vw"/></div><div><span className="hx-eyebrow">0{i+1}</span><h3>{title}</h3><p>{desc}</p></div></article>)}</div><div className="hx-actions"><a className="hx-primary" href="/#gallery">Explore farm gallery <ArrowRight size={16}/></a><button className="hx-secondary" onClick={()=>changeView('trace')}>Trace a batch</button></div></>}
        {view==='guide'&&<><div className="hx-section-head"><p className="hx-eyebrow">KMD SHOPPING GUIDE</p><h2>Find a honey that suits you</h2><p>Choose what you are shopping for. Ask a shopping question or choose a topic. Recommendations use the current catalog; the guide cannot diagnose, verify payments or give personal medical advice.</p></div><form onSubmit={askGuide} className="hx-summary hx-ask"><label>Ask KMD shopping guide<input value={question} maxLength={180} onChange={e=>setQuestion(e.target.value)} placeholder="e.g. Which jar is best for a gift?" required/></label>{aiEnabled&&<label className="hx-ai-opt"><input type="checkbox" checked={allowAi} onChange={e=>setAllowAi(e.target.checked)}/> Allow optional AI to interpret this question (signed-in customers only). Do not share personal or payment details.</label>}<button className="hx-primary" disabled={guideBusy||!question.trim()}>{guideBusy?'Finding an answer…':'Ask the guide'} <Sparkles size={17}/></button>{guideError&&<p role="status">{guideError}</p>}{guideAnswer&&<div role="status"><strong>{guideAnswer.mode==='ai'?'AI-assisted topic match':'Shopping guide answer'}</strong>{guideAnswer.intent==='shipping'?<p>Shipping depends on your PIN code and package weight. <a className="hx-link" href="/shipping-policy">Read delivery policy</a>.</p>:guideAnswer.intent==='returns'?<p>For damage or incorrect items, see our <a className="hx-link" href="/refund-policy">refund policy</a> or contact the farm.</p>:guideAnswer.intent==='orders'?<p><a className="hx-link" href="/?premiumAccount=1">Open your secure orders area</a> to see your own order, tracking and invoice.</p>:guideAnswer.intent==='contact'?<p>Our farm team can help with this question. <a className="hx-link" href={wa('Hello, I would like help with a honey question.')}>Contact us</a>.</p>:<p>See the matching jars below, using current catalog prices and availability.</p>}</div>}</form><div className="hx-goals">{goals.map(g=><button key={g.id} className={goal===g.id?'hx-selected':''} aria-pressed={goal===g.id} onClick={()=>setGoal(g.id)}><strong>{g.title}</strong><small>{g.text}</small></button>)}</div><p className="hx-note" role="status">{!stockAvailable?'Live inventory is temporarily unavailable.':guideProducts(offers,goal).length?'Available options based on your selection.':'No matching jars currently in stock. Please check again or contact the farm.'}</p><div className="hx-products">{guideProducts(offers,goal).map(productCard)}</div><p className="hx-note">Dry Fruits Honey contains tree nuts. Never feed honey to children under 12 months.</p><a className="hx-link" href={wa('Hello Kamadhenu Honey Farms, I would like help choosing honey.')}>Ask the farm on WhatsApp <MessageCircle size={17}/></a></>}
        {view==='gift'&&<><div className="hx-section-head"><p className="hx-eyebrow">GIFT FROM NATURE</p><h2>Build your own honey gift</h2><p>Choose the jars you want to give. Custom packaging or a personal note can be requested from the farm separately.</p></div><div className="hx-gift-grid"><div>{available.length===0&&<p>No products available for gifting at the moment.</p>}{available.map(o=><div className="hx-gift-row" key={o.id}><Image src={o.imagePath} alt={o.title} width={68} height={68}/><div><strong>{o.title}</strong><small><SeasonalPrice price={o.price} /></small></div><label><span className="hx-sr">Quantity for {o.title}</span><select value={basket[o.id]||0} onChange={e=>setBasket({...basket,[o.id]:Number(e.target.value)})}>{Array.from({length:7},(_,i)=><option key={i}>{i}</option>)}</select></label></div>)}</div><aside className="hx-summary"><h3>Your selection</h3>{basketItems.map(o=><p key={o.id}>{basket[o.id]} × {o.title}</p>)}<div className="hx-total"><span>Jar subtotal</span><strong><SeasonalPrice price={total} /></strong></div><p className="hx-note">Shipping and any custom gift packaging are not included.</p><button className="hx-primary" disabled={!basketItems.length} onClick={addGift}>Add jars to basket <ShoppingBag size={17}/></button><label>Occasion<select value={occasion} onChange={e=>setOccasion(e.target.value)}>{['A thoughtful gift','Birthday','Wedding','Festival','Corporate gifting'].map(o=><option key={o}>{o}</option>)}</select></label><label>Gift note (optional)<textarea maxLength={250} value={giftNote} onChange={e=>setGiftNote(e.target.value)} rows={3}/></label><a className="hx-secondary" href={wa('Hello, I would like a custom honey gift. Occasion: '+occasion+'\nJars: '+basketItems.map(o=>basket[o.id]+' × '+o.title).join(', ')+'\nNote: '+giftNote)}>Ask about packaging & note</a></aside></div></>}
        {view==='club'&&<><div className="hx-section-head"><p className="hx-eyebrow">YOUR HONEY CLUB</p><h2>{account?'Welcome, '+account.name.split(' ')[0]:'Make every jar part of your story.'}</h2><p>Track your delivered purchases and view actual referral rewards issued to your account.</p></div>{!account?<div className="hx-summary"><p role="status">{accountStatus}</p><a className="hx-primary" href="/?premiumAccount=1">Sign in / My orders <ArrowRight size={16}/></a></div>:<><div className="hx-stats"><div><small>Membership tier</small><strong>{account.progress.tier}</strong></div><div><small>Delivered paid orders</small><strong>{account.progress.delivered}</strong></div><div><small>Progress points</small><strong>{account.progress.points}</strong></div></div><p className="hx-note">Earn 1 progress point every ₹100 in fully paid, delivered merchandise after discounts, excluding shipping. Tiers: Farm Friend (0), Honey Keeper (30), Golden Hive (100). Points are recognition only, not redeemable cash or discounts.</p>{account.progress.next&&<><progress max={account.progress.next} value={account.progress.points}/><p className="hx-note">{account.progress.next-account.progress.points} points to your next tier.</p></>}<div className="hx-gift-grid"><div className="hx-summary"><h3>Referral rewards</h3>{account.rewards.length?account.rewards.map(r=><p key={r.rewardCode}><strong>{r.rewardCode}</strong> · {r.discountPercent}% off · Minimum {r.minPurchaseKg} kg</p>):<p>No active rewards yet.</p>}<h3>Your shareable codes</h3>{account.referrals.length?account.referrals.map(r=><p key={r.code}><strong>{r.code}</strong> · {r.discountPercent}% off · Minimum {r.minPurchaseKg} kg</p>):<p>No referral code has been assigned to your account.</p>}</div><div className="hx-summary"><h3>Your previous purchases</h3><p>Review your orders, track delivery, download invoices or reorder using the existing secure orders area.</p><a className="hx-primary" href="/?premiumAccount=1">My orders <ArrowRight size={16}/></a><a className="hx-link" href="/product-reviews">Review a delivered purchase</a></div></div></>}</>}
        {view==='delivery'&&<><div className="hx-section-head"><p className="hx-eyebrow">HONEY ON YOUR SCHEDULE</p><h2>A regular supply, your way</h2><p>Request a delivery interval and manage it in your account. The farm confirms availability and payment separately for every delivery; nothing is automatically charged or shipped.</p></div><div className="hx-gift-grid"><form className="hx-summary" onSubmit={(e:FormEvent)=>{e.preventDefault();void updatePlan({action:'plan-request',offerId:planOffer,intervalDays:interval,quantity});}}><h3>Choose your plan</h3><label>Honey & size<select value={planOffer} onChange={e=>setPlanOffer(e.target.value)} required>{!available.length&&<option value="">No stock available</option>}{available.map(o=><option key={o.id} value={o.id}>{o.title} · {money(o.price)}</option>)}</select></label><label>Quantity<select value={quantity} onChange={e=>setQuantity(Number(e.target.value))}>{Array.from({length:12},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label><label>Frequency<select value={interval} onChange={e=>setIntervalDays(Number(e.target.value))}>{[30,60,90].map(n=><option key={n} value={n}>Every {n} days</option>)}</select></label>{!account?<a className="hx-primary" href="/?premiumAccount=1">Sign in to request</a>:<button className="hx-primary" disabled={busy||!planOffer||!account.writesEnabled||account.plans===null}>Request delivery plan</button>}<a className="hx-secondary" href={wa('Hello, I would like regular honey delivery: '+(offers.find(o=>o.id===planOffer)?.title||'Honey')+', quantity '+quantity+', every '+interval+' days.')}>Ask the farm on WhatsApp</a></form><div className="hx-summary"><h3>My plans</h3>{!account?<p>{accountStatus}</p>:account.plans===null?<p>Delivery plan storage is not enabled in this environment yet.</p>:account.plans.length?account.plans.map(p=><div className="hx-plan" key={p.id}><strong>{offers.find(o=>o.id===p.offerId)?.title||p.offerId}</strong><p>{p.quantity} jar(s) every {p.intervalDays} days • {p.status==='REQUESTED'?'Awaiting farm confirmation':'Confirmed'} • Next target: {p.nextDate}</p><button className="hx-secondary" disabled={busy||!account.writesEnabled} onClick={()=>void updatePlan({action:'plan-cancel',id:p.id})}>Cancel plan</button></div>):<p>You have no active delivery plans.</p>}{account&&!account.writesEnabled&&<p className="hx-note">Preview is read-only. No recurring plan or payment will be created here.</p>}</div></div></>}
        {view==='trace'&&<><div className="hx-section-head"><p className="hx-eyebrow">KNOW YOUR HONEY</p><h2>Trace your jar</h2><p>Scan the QR code on a participating jar or enter the batch code printed on its label.</p></div><form className="hx-trace-form" onSubmit={e=>{e.preventDefault();void lookup(batchCode);}}><label>Batch code<input value={batchCode} maxLength={40} onChange={e=>setBatchCode(e.target.value.toUpperCase())} placeholder="Code on your label" required/></label><button className="hx-primary" disabled={busy}><ScanLine size={18}/> Find batch</button></form>{batchStatus&&<p className="hx-note" role="status">{batchStatus}</p>}{batch&&<article className="hx-summary hx-batch"><h3><CheckCircle2 size={22}/> Published batch record</h3><dl><div><dt>Batch</dt><dd>{batch.code}</dd></div><div><dt>Product</dt><dd>{productNames[batch.productId]||batch.productId}</dd></div><div><dt>Farm origin</dt><dd>{batch.origin}</dd></div><div><dt>Harvested</dt><dd>{batch.harvestedOn}</dd></div><div><dt>Packed</dt><dd>{batch.packedOn}</dd></div></dl><p className="hx-note">This is the farm's published record, not a third-party laboratory certificate.</p></article>}<a className="hx-link" href={wa('Hello, I need help with the batch code '+batchCode)}>Need help with your label?</a></>}
        {message&&<p className="hx-status" role="status">{message}</p>}
      </section>
      <footer className="hx-footer"><span>Kamadhenu Honey Farms · Thavarekere, Bengaluru</span><a href="/shipping-policy">Shipping</a><a href="/refund-policy">Returns</a><a href="/privacy">Privacy</a></footer>
    </div>
  </main>;
}
