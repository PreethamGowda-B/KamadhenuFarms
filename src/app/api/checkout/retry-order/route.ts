import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCashfreeConfig, getCashfreeOrder, getCashfreeOrderPayments, matchesCashfreeOrder, terminateCashfreeOrder } from '@/lib/cashfree';
import { getAdminSessionFromRequest } from '@/lib/auth';
import {
  attachOrderAccessCookie,
  getCustomerSessionFromRequest,
  ORDER_ACCESS_COOKIE_NAME,
  signOrderAccessToken,
  verifyOrderAccessToken,
} from '@/lib/customerAuth';
import { verifyCashfreeOrderStatus } from '@/lib/cashfreeVerify';
import { PRODUCTS } from '@/lib/products';
import { readRetailPriceCatalog } from '@/lib/live-retail-pricing';
import { priceAcknowledged } from '@/lib/retail-pricing';
import { calculateShippingCharge } from '@/lib/shipping';
import { verifyShippingQuote } from '@/lib/shippingQuote';
import { validateDiscountOrReferralCode } from '@/lib/referral';
import { FESTIVE_SEASON } from '@/lib/festive-season';
import { isBangaloreDelivery } from '@/lib/location';

const REPLACEABLE_PAYMENT_STATES = ['PAYMENT_PENDING', 'COD_ADVANCE_PENDING', 'FAILED'];
const CLOSED_GATEWAY_STATES = ['EXPIRED', 'TERMINATED'];

function buildItemSignature(
  items: Array<{ productId: string; weightVariant: string; quantity: number }>
): string {
  return [...items]
    .map((i) => `${i.productId}:${i.weightVariant}:${i.quantity}`)
    .sort()
    .join('|');
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const orderNumber = String(body?.orderNumber || '').trim();
    const bodyToken = typeof body?.token === 'string' ? body.token.trim() : '';

    if (!orderNumber) {
      return NextResponse.json(
        { success: false, requiresNewOrder: true, message: 'Missing order number for retry' },
        { status: 400 }
      );
    }

    const order = await prisma.order.findFirst({
      where: {
        OR: [{ orderNumber }, { cashfreeOrderId: orderNumber }, { id: orderNumber }],
      },
      include: {
        customer: true,
        shippingAddress: true,
        items: true,
        payments: true,
        shipments: true,
      },
    });

    if (!order) {
      return NextResponse.json(
        { success: false, requiresNewOrder: true, message: 'Order not found' },
        { status: 404 }
      );
    }

    const [customerSession, adminSession] = await Promise.all([
      getCustomerSessionFromRequest(req),
      Promise.resolve(getAdminSessionFromRequest(req)),
    ]);
    const cookieOrderToken = req.cookies.get(ORDER_ACCESS_COOKIE_NAME)?.value || '';
    const validOrderToken =
      verifyOrderAccessToken(bodyToken, order.orderNumber) ||
      verifyOrderAccessToken(cookieOrderToken, order.orderNumber);

    const isOwnerBySession = Boolean(customerSession && customerSession.id === order.customerId);
    const isOwnerByOrderToken = Boolean(
      validOrderToken && validOrderToken.customerId === order.customerId
    );

    if (!isOwnerBySession && !isOwnerByOrderToken && !adminSession) {
      return NextResponse.json(
        { success: false, message: 'Access denied for order retry.' },
        { status: 403 }
      );
    }

    const orderAccessToken =
      bodyToken || cookieOrderToken || signOrderAccessToken(order.orderNumber, order.customerId);

    const pendingResponse = (message: string, closingPreviousSession = false) => {
      const res = NextResponse.json({ success: false, pending: true,
        ...(closingPreviousSession ? { closingPreviousSession: true } : {}),
        orderNumber: order.orderNumber, orderId: order.id, orderAccessToken, message,
      }, { status: 202, headers: { 'Cache-Control': 'no-store' } });
      if (!cookieOrderToken) attachOrderAccessCookie(res, orderAccessToken);
      return res;
    };
    const closingMessage = 'Cashfree is closing your previous payment session. Your updated cart is saved. Please wait a moment and retry only if your account was not debited.';

    // 1. Check authoritative Cashfree state first — never allow duplicate payment for an already-paid/pending order
    const verification = await verifyCashfreeOrderStatus(order);
    if (verification.outcome === 'PAID') {
      const res = NextResponse.json({
        success: true,
        alreadyPaid: true,
        orderNumber: order.orderNumber,
        orderId: order.id,
        orderAccessToken,
      });
      if (!cookieOrderToken) attachOrderAccessCookie(res, orderAccessToken);
      return res;
    }

    if ((verification.outcome === 'PENDING' && !verification.resumableSession) || verification.outcome === 'TAMPER_MISMATCH') {
      if (verification.outcome === 'PENDING' && verification.terminationRequested) return pendingResponse(closingMessage, true);
      return pendingResponse(verification.message);
    }

    // 2. Check whether the existing unpaid NEW order matches the current cart, address, and payment method
    // Resuming an active order must not silently use an old delivery address.
    // Compare the exact checkout delivery fields before returning the existing session.
    const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase();
    const sameDeliveryDetails = normalize(body?.name) === normalize(order.shippingAddress?.recipientName) &&
      String(body?.mobile ?? '').replace(/\D/g, '').slice(-10) === String(order.shippingAddress?.mobileNumber ?? '').replace(/\D/g, '').slice(-10) &&
      normalize(body?.addressLine1) === normalize(order.shippingAddress?.addressLine1) &&
      normalize(body?.area) === normalize(order.shippingAddress?.area) &&
      normalize(body?.city) === normalize(order.shippingAddress?.city) &&
      normalize(body?.state) === normalize(order.shippingAddress?.state) &&
      normalize(body?.landmark) === normalize(order.shippingAddress?.landmark);

    const items = Array.isArray(body?.items) ? body.items : [];
    const catalog = await readRetailPriceCatalog();
    if (items.some((item: any) => {
      const id = String(item?.productId || '').trim(), size = String(item?.weightVariant || '').trim();
      return Object.prototype.hasOwnProperty.call(PRODUCTS, id) && Object.prototype.hasOwnProperty.call(PRODUCTS[id].prices, size) && !priceAcknowledged(catalog, id, size, item?.expectedUnitPrice);
    })) return NextResponse.json({ success: false, priceChanged: true, message: 'Product prices changed. Review your updated cart before paying.' }, { status: 409 });
    const paymentMethodRaw = String(body?.paymentMethod || 'cashfree').toLowerCase();
    const isCod = paymentMethodRaw === 'cod';
    const expectedOrderPaymentMethod = isCod ? 'COD' : 'CASHFREE';
    const cleanPincode = String(body?.pincode || '').replace(/\D/g, '');
    const cleanMobile = String(body?.mobile || order.customer?.mobile || '')
      .replace(/\D/g, '')
      .slice(-10);
    const cleanEmail = String(body?.email || order.customer?.email || '').trim().toLowerCase();
    const requestedCoupon = typeof body?.couponCode === 'string' ? body.couponCode.trim() : '';
    const couponCode = requestedCoupon || (order.referralCode === FESTIVE_SEASON.code ? FESTIVE_SEASON.code : '');

    let canReuse =
      order.orderStatus === 'NEW' &&
      REPLACEABLE_PAYMENT_STATES.includes(order.paymentStatus) &&
      order.paymentMethod === expectedOrderPaymentMethod &&
      cleanPincode.length === 6 &&
      cleanPincode === order.shippingAddress?.pincode &&
      items.length > 0 &&
      sameDeliveryDetails;

    if (canReuse) {
      let subtotal = 0;
      const validatedItems: Array<{
        productId: string;
        productNameSnapshot: string;
        weightVariant: string;
        quantity: number;
        unitPrice: number;
        totalPrice: number;
        weightKg: number;
      }> = [];

      for (const item of items) {
        const productId = String(item?.productId || '').trim();
        const weightVariant = String(item?.weightVariant || '').trim();
        const parsedQty = Number(item?.quantity);
        const product = catalog[productId];
        const productConfig = PRODUCTS[productId];
        const unitPrice = product?.prices[weightVariant];

        if (
          !product ||
          (productConfig && (!productConfig.active || !productConfig.purchasable)) ||
          !unitPrice ||
          !Number.isInteger(parsedQty) ||
          parsedQty < 1 || parsedQty > 50
        ) {
          canReuse = false;
          break;
        }

        const itemTotal = unitPrice * parsedQty;
        subtotal += itemTotal;
        let weightKg = 0.5;
        if (weightVariant === '250g') weightKg = 0.35;
        else if (weightVariant === '500g') weightKg = 0.65;
        else if (weightVariant === '1kg') weightKg = 1.3;

        validatedItems.push({
          productId,
          productNameSnapshot: product.name,
          weightVariant,
          quantity: parsedQty,
          unitPrice,
          totalPrice: itemTotal,
          weightKg,
        });
      }

      // A different basket cannot reuse the old amount. Skip shipping/coupon work for it.
      if (canReuse && (buildItemSignature(order.items || []) !== buildItemSignature(validatedItems) || validatedItems.some(item => !order.items.some(old => old.productId === item.productId && old.weightVariant === item.weightVariant && old.unitPrice === item.unitPrice)))) canReuse = false;
      if (canReuse) {
        const shippingResult = verifyShippingQuote(body?.shippingQuote, cleanPincode, validatedItems, subtotal, undefined, catalog)
          ?? await calculateShippingCharge(cleanPincode, validatedItems, subtotal);
        let discount = 0;
        let validatedCode: string | null = null;
        if (couponCode) {
          const validation = await validateDiscountOrReferralCode(
            couponCode,
            subtotal,
            validatedItems,
            cleanMobile,
            cleanEmail,
            catalog
          );
          if (validation.valid) {
            discount = Math.max(0, Math.min(subtotal, Math.round(validation.calculatedDiscount)));
            validatedCode = validation.code;
          }
        }

        const finalTotal = Math.max(1, subtotal - discount + shippingResult.shippingFee);
        const expectedExistingSig = buildItemSignature(order.items || []);
        const currentSig = buildItemSignature(validatedItems);

        if (
          !shippingResult.serviceable ||
          finalTotal !== order.total ||
          (validatedCode || null) !== (order.referralCode || null) ||
          expectedExistingSig !== currentSig
        ) {
          canReuse = false;
        }
      }
    }

    // Work only with the authoritative gateway identity and amount for this order.
    const targetOrderId = order.cashfreeOrderId || order.orderNumber;
    const expectedAmount = order.paymentMethod === 'COD' ? order.advanceAmount : order.total;
    const expectedCurrency = order.currency || 'INR';
    const matchesOriginal = (candidate: Awaited<ReturnType<typeof getCashfreeOrder>> | undefined) =>
      matchesCashfreeOrder(candidate, targetOrderId, expectedAmount, expectedCurrency);
    let cfOrder = verification.outcome === 'PENDING'
      ? verification.resumableSession
      : verification.unpaidOrder ?? await getCashfreeOrder(targetOrderId);
    if (!cfOrder || !matchesOriginal(cfOrder) || order.orderStatus !== 'NEW' || !REPLACEABLE_PAYMENT_STATES.includes(order.paymentStatus)) {
      return pendingResponse('The previous payment could not be safely matched. Check its status before another payment.');
    }
    if (canReuse) {
      try {
        if (cfOrder.order_status === 'ACTIVE' && cfOrder.payment_session_id &&
            (!cfOrder.order_expiry_time || Date.parse(cfOrder.order_expiry_time) > Date.now())) {
          if (order.paymentStatus === 'FAILED' || verification.outcome === 'FAILED') {
            const reset = await prisma.order.updateMany({
              where: {
                id: order.id,
                orderStatus: 'NEW',
                paymentStatus: 'FAILED',
              },
              data: {
                paymentStatus: isCod ? 'COD_ADVANCE_PENDING' : 'PAYMENT_PENDING',
              },
            });
            if (reset.count !== 1) return pendingResponse('The previous order status changed. Check payment status before retrying.');
          }

          const cashfreeConfig = getCashfreeConfig();
          const res = NextResponse.json({
            success: true,
            reused: true,
            paymentSessionId: cfOrder.payment_session_id,
            orderNumber: order.orderNumber,
            orderId: order.id,
            cashfreeOrderId: cfOrder.order_id || order.cashfreeOrderId || order.orderNumber,
            orderAccessToken,
            environment: cashfreeConfig.env,
            amount: isCod ? order.advanceAmount : order.total,
            currency: order.currency || 'INR',
            paymentMethod: order.paymentMethod,
          });
          if (!cookieOrderToken) attachOrderAccessCookie(res, orderAccessToken);
          return res;
        }
      } catch (cfErr) {
        console.warn('Could not resume existing Cashfree order:', cfErr);
        return NextResponse.json({ success: false, pending: true, orderNumber: order.orderNumber, orderAccessToken, message: 'Payment status must be confirmed before another attempt.' }, { status: 202 });
      }
    }

    // A customer explicitly submitting a valid new basket may close an unpaid ACTIVE session.
    // Never terminate on a verification/watch request, invalid new checkout or a pending bank transaction.
    if (cfOrder.order_status === 'ACTIVE') {
      const validReplacementInput = [body?.name, body?.addressLine1, body?.city, body?.state].every(v => typeof v === 'string' && v.trim()) &&
        /^[6-9]\d{9}$/.test(String(body?.mobile || '').replace(/\D/g, '').slice(-10)) && /^[1-9]\d{5}$/.test(cleanPincode) &&
        ['cashfree', 'cod'].includes(paymentMethodRaw) && (!isCod || isBangaloreDelivery(cleanPincode, body.city)) &&
        items.length > 0 && items.length <= 20 && items.every((item: any) => {
          const config = PRODUCTS[String(item?.productId || '').trim()];
          const price = catalog[String(item?.productId || '').trim()]?.prices[String(item?.weightVariant || '').trim()];
          const qty = Number(item?.quantity);
          return config?.active && config.purchasable && config.inStock && typeof price === 'number' && Number.isFinite(price) && price > 0 && Number.isInteger(qty) && qty >= 1 && qty <= 50;
        });
      if (!validReplacementInput) return pendingResponse('Complete your updated cart and delivery details before retrying payment.');
      // Cashfree may return TERMINATION_REQUESTED rather than TERMINATED. A successful PATCH alone is not evidence of closure.
      const termination = await terminateCashfreeOrder(targetOrderId);
      if (!matchesOriginal(termination)) return pendingResponse('Cashfree returned an unexpected order reference. Check payment status before retrying.');
      if (termination.order_status === 'TERMINATION_REQUESTED') return pendingResponse(closingMessage, true);
      if (!CLOSED_GATEWAY_STATES.includes(termination.order_status)) return pendingResponse('The previous payment session is not closed. Please check its status before paying again.');
      // Fetch the provider state afresh. A concurrent payment must never be replaced.
      cfOrder = await getCashfreeOrder(targetOrderId);
    }
    if (matchesOriginal(cfOrder) && cfOrder.order_status === 'TERMINATION_REQUESTED') return pendingResponse(closingMessage, true);
    if (!matchesOriginal(cfOrder) || !CLOSED_GATEWAY_STATES.includes(cfOrder.order_status)) {
      return pendingResponse('Your previous payment session is not confirmed closed. Please check its status or contact support before another payment.');
    }
    // Check attempts AFTER the final closed order status. Missing/unknown/pending/successful attempts are unsafe.
    const finalAttempts = await getCashfreeOrderPayments(targetOrderId);
    if (!Array.isArray(finalAttempts) || finalAttempts.some(p => !['FAILED', 'USER_DROPPED', 'CANCELLED'].includes(p.payment_status))) {
      return pendingResponse('The previous payment has not been confirmed unpaid. Please check the status before paying again.');
    }
    const cancelled = await prisma.order.updateMany({
        where: {
          id: order.id,
          orderStatus: 'NEW',
          paymentStatus: { in: ['PAYMENT_PENDING', 'COD_ADVANCE_PENDING', 'FAILED'] },
        },
        data: { orderStatus: 'CANCELLED', paymentStatus: 'FAILED' },
      });
    if (cancelled.count !== 1) {
      return NextResponse.json({ success: false, pending: true, orderNumber: order.orderNumber, orderAccessToken, message: 'Order status changed. Please check payment status.' }, { status: 202 });
    }

    return NextResponse.json({
      success: false,
      requiresNewOrder: true,
      safeToCreateNewOrder: true,
      message: 'Creating a fresh payment session for your updated order details.',
    });
  } catch (error) {
    console.error('Retry order error:', error);
    return NextResponse.json(
      { success: false, pending: true, message: 'Cannot confirm the previous payment right now. Do not pay again if debited.' },
      { status: 202 }
    );
  }
}
