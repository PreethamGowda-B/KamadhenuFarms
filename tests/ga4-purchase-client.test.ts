import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { reportConfirmedPurchase } from '@/lib/purchase-analytics-client';
import { ANALYTICS_CHOICE_KEY } from '@/lib/store-analytics';
import { ANALYTICS_CONTEXT_KEY, STORE_ORIGIN } from '@/lib/ecommerce-analytics';
const now=Date.parse('2026-12-29T08:30:00Z');
const order='KHF-ORD-TEST';
const storage=new Map<string,string>();
const network=vi.fn();
beforeEach(()=>{
 vi.useFakeTimers();vi.setSystemTime(now);storage.clear();network.mockReset();vi.stubGlobal('fetch',network);
 vi.stubGlobal('window',{location:{origin:STORE_ORIGIN,pathname:'/order-confirmation'}});
 vi.stubGlobal('localStorage',{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)});
 storage.set(ANALYTICS_CHOICE_KEY,'allow');
 storage.set(ANALYTICS_CONTEXT_KEY,JSON.stringify({clientId:'111.222',sessionId:Math.floor(now/1000)-30,capturedAt:now}));
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()});
it('retries once after a competing claim, then never resends a successful purchase in the same browser',async()=>{
 network.mockResolvedValueOnce(new Response(JSON.stringify({sent:false}),{status:409})).mockResolvedValueOnce(new Response(JSON.stringify({sent:true}),{status:200}));
 const first=reportConfirmedPurchase(order,'token');
 await reportConfirmedPurchase(order,'token');
 expect(network).toHaveBeenCalledOnce();
 await vi.advanceTimersByTimeAsync(8000);await first;
 expect(network).toHaveBeenCalledTimes(2);
 expect(storage.get('khf_ga4_purchase_sent_'+order)).toBe('1');
 await reportConfirmedPurchase(order,'token');expect(network).toHaveBeenCalledTimes(2);
});
it('honors revoked consent during the retry interval',async()=>{
 network.mockResolvedValue(new Response(JSON.stringify({sent:false}),{status:502}));
 const first=reportConfirmedPurchase(order,'token');
 await vi.advanceTimersByTimeAsync(1);storage.set(ANALYTICS_CHOICE_KEY,'deny');
 await vi.advanceTimersByTimeAsync(8000);await first;
 expect(network).toHaveBeenCalledOnce();expect(storage.get('khf_ga4_purchase_sent_'+order)).toBeUndefined();
});
it('does not send in the absence of consent or on the wrong page',async()=>{
 storage.set(ANALYTICS_CHOICE_KEY,'deny');await reportConfirmedPurchase(order,'token');
 storage.set(ANALYTICS_CHOICE_KEY,'allow');window.location.pathname='/admin';await reportConfirmedPurchase(order,'token');
 expect(network).not.toHaveBeenCalled();
});
