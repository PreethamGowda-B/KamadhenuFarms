import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { isReviewableOrder, validReview, reviewAuthor } from '@/lib/review-policy';
import { merchantProductSchema } from '@/lib/merchant-structured-data';
import { merchantOffers } from '@/lib/merchant-catalog';

const mocks = vi.hoisted(() => ({
  session: vi.fn(), admin: vi.fn(), rate: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), updateMany: vi.fn(),
}));
vi.mock('@/lib/customerAuth', () => ({ getCustomerSessionFromRequest: mocks.session }));
vi.mock('@/lib/auth', () => ({ checkRateLimitDistributed: mocks.rate, getAdminSessionFromRequestAsync: mocks.admin }));
vi.mock('@/lib/prisma', () => ({ prisma: { orderItem: { findFirst: mocks.findFirst, findMany: mocks.findMany }, productReview: { create: mocks.create, findMany: mocks.findMany, updateMany: mocks.updateMany } } }));
import { POST, GET } from '@/app/api/product-reviews/route';
import { PATCH } from '@/app/api/admin/product-reviews/route';

const url = 'https://www.kamadhenuhoneyfarms.in/api/product-reviews';
function submit(rating = '4', origin = 'https://www.kamadhenuhoneyfarms.in', comment = 'Excellent honey and packaging.') {
  const form = new FormData(); form.set('rating', rating); form.set('comment', comment); form.set('productId','p1'); form.set('size','500g');
  return POST(new NextRequest(url, { method:'POST', headers:{origin}, body:form }));
}
beforeEach(() => {
  vi.resetAllMocks(); mocks.session.mockResolvedValue({ id:'customer-a', name:'Test Customer' }); mocks.rate.mockResolvedValue({ allowed:true });
  mocks.findFirst.mockResolvedValue({id:'order-item-a'}); mocks.create.mockResolvedValue({id:'review-a'}); mocks.findMany.mockResolvedValue([]);
});
describe('verified product reviews', () => {
  it('rejects invalid ratings and non-final payments', () => {
    expect(validReview(0,'A valid comment')).toBe(false);
    expect(validReview(5.5,'A valid comment')).toBe(false);
    expect(isReviewableOrder({ orderStatus:'DELIVERED',paymentStatus:'COD_ADVANCE_PAID' })).toBe(false);
    expect(isReviewableOrder({ orderStatus:'SHIPPED',paymentStatus:'PAID' })).toBe(false);
    expect(isReviewableOrder({ orderStatus:'DELIVERED',paymentStatus:'FULLY_PAID' })).toBe(true);
    expect(reviewAuthor('Preetham Gowda')).toBe('Preetham');
  });
  it('requires session and same origin before writing', async () => {
    expect((await submit('5','https://evil.example')).status).toBe(403);
    mocks.session.mockResolvedValue(null);
    expect((await submit()).status).toBe(401);
    expect((await GET(new NextRequest(url))).status).toBe(401);
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it('enforces server-side matching delivered purchase ownership and size', async () => {
    mocks.findFirst.mockResolvedValue(null);
    expect((await submit()).status).toBe(403);
    expect(mocks.findFirst).toHaveBeenCalledWith(expect.objectContaining({where:{productId:'p1',weightVariant:'500g',order:{is:{customerId:'customer-a',orderStatus:'DELIVERED',paymentStatus:{in:['PAID','FULLY_PAID']}}}}}));
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it('stores a genuine purchase review pending moderation', async () => {
    expect((await submit()).status).toBe(201);
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({customerId:'customer-a',orderItemId:'order-item-a',rating:4,status:'PENDING',author:'Test'})}));
  });
  it('rejects duplicates, bad rating and bad comments', async () => {
    expect((await submit('6')).status).toBe(400);
    expect((await submit('4',undefined,'short')).status).toBe(400);
    mocks.create.mockRejectedValue({code:'P2002'});
    expect((await submit()).status).toBe(409);
  });
  it('requires admin session for moderation', async () => {
    mocks.admin.mockResolvedValue(null);
    const request = new NextRequest('https://admin.kamadhenuhoneyfarms.in/api/admin/product-reviews',{method:'PATCH',headers:{origin:'https://admin.kamadhenuhoneyfarms.in'},body:JSON.stringify({id:'review-a',status:'PUBLISHED'})});
    expect((await PATCH(request)).status).toBe(403);
    expect(mocks.updateMany).not.toHaveBeenCalled();
  });
  it('adds rating markup only when there are published reviews', () => {
    const offer = merchantOffers([])[0];
    expect(merchantProductSchema(offer,true,{count:0,average:null,reviews:[]})).not.toHaveProperty('aggregateRating');
    const schema = merchantProductSchema(offer,true,{count:1,average:4,reviews:[{id:'a',author:'Test',rating:4,comment:'Real purchase review',date:'2026-12-26T00:00:00.000Z',hasPhoto:false}]});
    expect(schema.aggregateRating?.reviewCount).toBe(1); expect(schema.review?.[0].reviewRating.ratingValue).toBe(4);
  });
});
