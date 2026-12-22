import crypto from 'crypto';
import { prisma } from '@/lib/prisma';
import { getJwtSecret } from '@/lib/auth';

const LABEL_TOKEN_TTL_DAYS = 180;

function getLabelHmacSecret(): Buffer {
  const configured = process.env.ORDER_TOKEN_SECRET?.trim();
  const raw = configured && configured.length >= 32 ? configured : getJwtSecret();
  return crypto.createHash('sha256').update(`khf-shipping-label-v1:${raw}`).digest();
}

export function deriveLabelQrToken(orderId: string, tokenNonce: string): string {
  return crypto
    .createHmac('sha256', getLabelHmacSecret())
    .update(`khf-label-v1:${orderId}:${tokenNonce}`)
    .digest('base64url');
}

export function hashLabelQrToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken.trim()).digest('hex');
}

export function getPublicAppBaseUrl(fallbackOrigin?: string): string {
  const envUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/+$/, '');
  if (envUrl) return envUrl;
  if (fallbackOrigin) return fallbackOrigin.replace(/\/+$/, '');
  return '';
}

export function buildLabelQrUrl(rawToken: string, fallbackOrigin?: string): string {
  const baseUrl = getPublicAppBaseUrl(fallbackOrigin);
  const path = `/order-lookup?t=${encodeURIComponent(rawToken)}`;
  return baseUrl ? `${baseUrl}${path}` : path;
}

export function extractTokenFromQrScan(scannedInput: string): string | null {
  const trimmed = String(scannedInput || '').trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const paramToken = parsed.searchParams.get('t') || parsed.searchParams.get('token');
    if (paramToken && /^[A-Za-z0-9_-]{20,128}$/.test(paramToken.trim())) {
      return paramToken.trim();
    }
  } catch {
    // Not a URL; check if raw token
  }

  if (/^[A-Za-z0-9_-]{20,128}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export interface ComputedPaymentSummary {
  totalOrderAmount: number;
  actualAmountPaid: number;
  advancePaid: number;
  remainingBalance: number;
  paymentStatus: string;
  paymentMethod: string;
  isCodSplit: boolean;
}

/**
 * Computes payment totals from actual PAID Payment records without double-counting,
 * falling back to Order fields only when legacy records have no Payment rows.
 */
export function computeOrderPaymentSummary(order: {
  total: number;
  paymentStatus: string;
  paymentMethod: string;
  advanceAmount?: number;
  advancePaidAmount?: number;
  payments?: Array<{
    id?: string;
    provider?: string;
    paymentMethod?: string | null;
    cashfreePaymentId?: string | null;
    razorpayPaymentId?: string | null;
    amount: number;
    status: string;
  }>;
}): ComputedPaymentSummary {
  const totalOrderAmount = Math.max(0, Math.round((Number(order.total) || 0) * 100) / 100);
  const paidRows = (order.payments || []).filter((p) => p.status === 'PAID');

  // Deduplicate by payment ID / gateway payment ID to guarantee no double-counting
  const seenKeys = new Set<string>();
  let paidSum = 0;
  let advanceSum = 0;

  for (const row of paidRows) {
    const dedupKey =
      row.id ||
      (row.cashfreePaymentId ? `cf:${row.cashfreePaymentId}` : null) ||
      (row.razorpayPaymentId ? `rzp:${row.razorpayPaymentId}` : null) ||
      `${row.provider || 'PG'}:${row.paymentMethod || 'PAY'}:${row.amount}`;

    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);

    const amt = Math.max(0, Number(row.amount) || 0);
    paidSum += amt;

    const isBalanceRow =
      row.provider === 'DIRECT_UPI' ||
      row.provider === 'CASH_ON_DELIVERY' ||
      row.paymentMethod === 'UPI_AFTER_DISPATCH' ||
      row.paymentMethod === 'CASH';

    if (!isBalanceRow) {
      advanceSum += amt;
    }
  }

  let actualAmountPaid = Math.round(paidSum * 100) / 100;
  if (paidRows.length === 0) {
    if (order.paymentStatus === 'PAID' || order.paymentStatus === 'FULLY_PAID') {
      actualAmountPaid = totalOrderAmount;
    } else if (
      order.paymentStatus === 'COD_ADVANCE_PAID' ||
      order.paymentStatus === 'COD_BALANCE_PENDING'
    ) {
      actualAmountPaid = Math.max(
        0,
        Number(order.advancePaidAmount) || Number(order.advanceAmount) || 0
      );
    }
  }

  const isCodSplit =
    String(order.paymentMethod || '').toUpperCase() === 'COD' ||
    order.paymentStatus === 'COD_ADVANCE_PENDING' ||
    order.paymentStatus === 'COD_ADVANCE_PAID' ||
    order.paymentStatus === 'COD_BALANCE_PENDING';

  const advancePaid = isCodSplit
    ? Math.round(
        (paidRows.length > 0
          ? advanceSum
          : Number(order.advancePaidAmount) ||
            (order.paymentStatus === 'COD_ADVANCE_PAID' ||
            order.paymentStatus === 'COD_BALANCE_PENDING' ||
            order.paymentStatus === 'FULLY_PAID'
              ? Number(order.advanceAmount) || 0
              : 0)) * 100
      ) / 100
    : actualAmountPaid;

  const remainingBalance = Math.max(
    0,
    Math.round((totalOrderAmount - actualAmountPaid) * 100) / 100
  );

  return {
    totalOrderAmount,
    actualAmountPaid,
    advancePaid,
    remainingBalance,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod,
    isCodSplit,
  };
}

export async function getOrCreateActiveLabelToken(params: {
  orderId: string;
  orderNumber: string;
  adminEmail: string;
  ipAddress?: string;
}): Promise<{ tokenRecord: any; rawToken: string; created: boolean }> {
  const now = new Date();
  const existing = await prisma.orderLabelToken.findFirst({
    where: {
      activeOrderId: params.orderId,
      isActive: true,
      revokedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
    },
  });

  if (existing) {
    return {
      tokenRecord: existing,
      rawToken: deriveLabelQrToken(params.orderId, existing.tokenNonce),
      created: false,
    };
  }

  const tokenNonce = crypto.randomBytes(16).toString('hex');
  const rawToken = deriveLabelQrToken(params.orderId, tokenNonce);
  const tokenHash = hashLabelQrToken(rawToken);
  const expiresAt = new Date(now.getTime() + LABEL_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  try {
    const createdRecord = await prisma.$transaction(async (tx) => {
      // Expire any stale active row first if it passed expiresAt
      await tx.orderLabelToken.updateMany({
        where: { activeOrderId: params.orderId },
        data: { isActive: false, activeOrderId: null },
      });

      const created = await tx.orderLabelToken.create({
        data: {
          orderId: params.orderId,
          activeOrderId: params.orderId,
          tokenHash,
          tokenNonce,
          isActive: true,
          expiresAt,
          createdBy: params.adminEmail,
        },
      });

      await tx.auditLog.create({
        data: {
          adminEmail: params.adminEmail,
          action: 'GENERATE_SHIPPING_LABEL_QR',
          details: JSON.stringify({
            orderId: params.orderId,
            orderNumber: params.orderNumber,
            tokenId: created.id,
          }),
          ipAddress: params.ipAddress,
        },
      });

      return created;
    });

    return { tokenRecord: createdRecord, rawToken, created: true };
  } catch (err: any) {
    // Handle concurrent creation race on activeOrderId unique constraint
    if (err?.code === 'P2002') {
      const winner = await prisma.orderLabelToken.findFirst({
        where: { activeOrderId: params.orderId, isActive: true, revokedAt: null },
      });
      if (winner) {
        return {
          tokenRecord: winner,
          rawToken: deriveLabelQrToken(params.orderId, winner.tokenNonce),
          created: false,
        };
      }
    }
    throw err;
  }
}

export async function revokeAndReplaceLabelToken(params: {
  orderId: string;
  orderNumber: string;
  adminEmail: string;
  ipAddress?: string;
}): Promise<{ tokenRecord: any; rawToken: string }> {
  const now = new Date();
  const tokenNonce = crypto.randomBytes(16).toString('hex');
  const rawToken = deriveLabelQrToken(params.orderId, tokenNonce);
  const tokenHash = hashLabelQrToken(rawToken);
  const expiresAt = new Date(now.getTime() + LABEL_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  const createdRecord = await prisma.$transaction(async (tx) => {
    await tx.orderLabelToken.updateMany({
      where: { orderId: params.orderId, isActive: true },
      data: {
        isActive: false,
        activeOrderId: null,
        revokedAt: now,
        revokedBy: params.adminEmail,
      },
    });

    const created = await tx.orderLabelToken.create({
      data: {
        orderId: params.orderId,
        activeOrderId: params.orderId,
        tokenHash,
        tokenNonce,
        isActive: true,
        expiresAt,
        createdBy: params.adminEmail,
      },
    });

    await tx.auditLog.create({
      data: {
        adminEmail: params.adminEmail,
        action: 'REVOKE_SHIPPING_LABEL_QR',
        details: JSON.stringify({
          orderId: params.orderId,
          orderNumber: params.orderNumber,
          newTokenId: created.id,
        }),
        ipAddress: params.ipAddress,
      },
    });

    return created;
  });

  return { tokenRecord: createdRecord, rawToken };
}

export type LabelQrVerificationResult =
  | { valid: true; tokenRecord: any; order: any }
  | { valid: false; reason: 'MISSING' | 'INVALID' | 'REVOKED' | 'EXPIRED' };

export async function verifyLabelQrToken(rawToken: string): Promise<LabelQrVerificationResult> {
  const cleaned = String(rawToken || '').trim();
  if (!cleaned || !/^[A-Za-z0-9_-]{20,128}$/.test(cleaned)) {
    return { valid: false, reason: 'INVALID' };
  }

  const tokenHash = hashLabelQrToken(cleaned);
  const tokenRecord = await prisma.orderLabelToken.findUnique({
    where: { tokenHash },
    include: {
      order: {
        include: {
          customer: true,
          shippingAddress: true,
          items: true,
          payments: { orderBy: { createdAt: 'desc' } },
          shipments: { orderBy: { createdAt: 'desc' } },
        },
      },
    },
  });

  if (!tokenRecord || !tokenRecord.order) {
    return { valid: false, reason: 'INVALID' };
  }

  if (!tokenRecord.isActive || tokenRecord.revokedAt) {
    return { valid: false, reason: 'REVOKED' };
  }

  if (tokenRecord.expiresAt && tokenRecord.expiresAt <= new Date()) {
    return { valid: false, reason: 'EXPIRED' };
  }

  return { valid: true, tokenRecord, order: tokenRecord.order };
}
