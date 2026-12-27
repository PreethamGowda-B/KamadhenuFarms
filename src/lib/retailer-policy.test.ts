import { describe,it,expect } from 'vitest';
import { quoteRetailOrder,canTransition,WHOLESALE_SKUS } from './retailer-policy';
const sku='p1-500g';const prices=[{sku,pricePaise:22000,minimumQty:3,enabled:true}];const stock=new Set([sku]);
describe('retailer quotes',()=>{
 it('calculates using only admin-controlled price and product metadata',()=>{expect(quoteRetailOrder([{sku,quantity:4,pricePaise:1,kg:99}],prices,stock)).toEqual({totalPaise:88000,items:[{sku,name:WHOLESALE_SKUS.find(x=>x.sku===sku)!.name,quantity:4,pricePaise:22000,kg:.5}]})});
 it.each([0,2,3.5,1001,-1,'4',null])('rejects invalid quantity %s',quantity=>expect(()=>quoteRetailOrder([{sku,quantity}],prices,stock)).toThrow());
 it('rejects duplicates',()=>expect(()=>quoteRetailOrder([{sku,quantity:3},{sku,quantity:3}],prices,stock)).toThrow());
 it('rejects unavailable or unpriced products',()=>{expect(()=>quoteRetailOrder([{sku,quantity:3}],prices,new Set())).toThrow();expect(()=>quoteRetailOrder([{sku,quantity:3}],[],stock)).toThrow()});
 it('rejects unknown product',()=>expect(()=>quoteRetailOrder([{sku:'custom',quantity:3}],prices,stock)).toThrow());
 it('rejects disabled price',()=>expect(()=>quoteRetailOrder([{sku,quantity:3}],[{...prices[0],enabled:false}],stock)).toThrow());
});
describe('delivery state machine',()=>{
 it('requires explicit confirmation and dispatch before delivery',()=>{expect(canTransition('REQUESTED','DELIVERED')).toBe(false);expect(canTransition('REQUESTED','CONFIRMED')).toBe(true);expect(canTransition('CONFIRMED','DISPATCHED')).toBe(true);expect(canTransition('DISPATCHED','DELIVERED')).toBe(true)});
 it('does not allow repeats or cancelled requests',()=>{expect(canTransition('DELIVERED','DELIVERED')).toBe(false);expect(canTransition('CANCELLED','CONFIRMED')).toBe(false)});
});
