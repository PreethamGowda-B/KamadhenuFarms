import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAdminSessionFromRequest } from '@/lib/auth';
import { FOLLOW_UP_MIN_AGE_MS, FOLLOW_UP_MAX_AGE_MS, FOLLOW_UP_PAYMENT_STATUSES } from '@/lib/checkout-follow-up';

export const dynamic = 'force-dynamic';

// In-memory 20-second cache for dashboard KPI statistics to prevent connection pool exhaustion
let cachedMetrics: any = null;
let cachedMetricsTimestamp = 0;
const METRICS_CACHE_TTL_MS = 20000;

export async function GET(req: NextRequest) {
  try {
    const admin = getAdminSessionFromRequest(req);
    if (!admin) {
      return NextResponse.json(
        { success: false, message: '403 Unauthorized: Admin session required' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const search = searchParams.get('search')?.trim() || '';
    const status = searchParams.get('status')?.trim().toUpperCase() || 'ALL';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.max(1, parseInt(searchParams.get('limit') || '25', 10));
    const skip = (page - 1) * limit;

    // Build Prisma Where Clause
    const where: any = {};

    if (status !== 'ALL') {
      if (status === 'PAYMENT_FOLLOW_UP') {
        const now = Date.now();
        where.orderStatus = 'NEW';
        where.paymentStatus = { in: [...FOLLOW_UP_PAYMENT_STATUSES] };
        where.createdAt = { gte: new Date(now - FOLLOW_UP_MAX_AGE_MS), lte: new Date(now - FOLLOW_UP_MIN_AGE_MS) };
      } else if (['NEW', 'CONFIRMED', 'PROCESSING', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED'].includes(status)) {
        where.orderStatus = status;
      } else if (status === 'COD') {
        where.paymentMethod = 'COD';
      } else if (status === 'FULLY_PAID' || status === 'PAID') {
        where.paymentStatus = { in: ['PAID', 'FULLY_PAID'] };
      } else if (status === 'ADVANCE_PENDING' || status === 'COD_ADVANCE_PENDING') {
        where.paymentStatus = 'COD_ADVANCE_PENDING';
      } else if (status === 'BALANCE_PENDING' || status === 'COD_ADVANCE_PAID' || status === 'COD_BALANCE_PENDING') {
        where.paymentStatus = { in: ['COD_ADVANCE_PAID', 'COD_BALANCE_PENDING'] };
      } else if (['PAYMENT_PENDING', 'FAILED', 'REFUNDED'].includes(status)) {
        where.paymentStatus = status;
      }
    }

    if (search) {
      where.OR = [
        { orderNumber: { contains: search, mode: 'insensitive' } },
        { cashfreeOrderId: { contains: search, mode: 'insensitive' } },
        { cashfreePaymentId: { contains: search, mode: 'insensitive' } },
        { razorpayOrderId: { contains: search, mode: 'insensitive' } },
        { customer: { name: { contains: search, mode: 'insensitive' } } },
        { customer: { mobile: { contains: search } } },
        { customer: { email: { contains: search, mode: 'insensitive' } } },
        { shippingAddress: { pincode: { contains: search } } },
        { shippingAddress: { city: { contains: search, mode: 'insensitive' } } },
      ];
    }

    // Check 20s KPI cache first so we can run cold KPI aggregation IN PARALLEL with orders + count
    const now = Date.now();
    const forceFreshMetrics = searchParams.get('fresh') === '1';
    const needsFreshMetrics = forceFreshMetrics || !cachedMetrics || now - cachedMetricsTimestamp > METRICS_CACHE_TTL_MS;

    const nowDate = new Date();
    const startOfToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
    const startOfMonth = new Date(nowDate.getFullYear(), nowDate.getMonth(), 1);

    const [orders, totalCount, rawMetricsRows] = await Promise.all([
      prisma.order.findMany({
        where,
        select: {
          id: true,
          orderNumber: true,
          referralCode: true,
          total: true,
          paymentMethod: true,
          paymentStatus: true,
          orderStatus: true,
          advancePaidAmount: true,
          codRemainingAmount: true,
          createdAt: true,
          customer: {
            select: { name: true, mobile: true },
          },
          shippingAddress: {
            select: { city: true, state: true, pincode: true },
          },
          items: {
            select: {
              quantity: true,
              productNameSnapshot: true,
              weightVariant: true,
            },
          },
          shipments: {
            take: 1,
            orderBy: { createdAt: 'desc' },
            select: {
              courierProvider: true,
              trackingNumber: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.order.count({ where }),
      needsFreshMetrics
        ? prisma.$queryRaw<any[]>`
            SELECT
              COUNT(*) FILTER (WHERE "createdAt" >= ${startOfToday})::int AS "todayOrders",
              COUNT(*) FILTER (WHERE "orderStatus" = 'NEW')::int AS "pendingOrders",
              COUNT(*) FILTER (WHERE "paymentStatus" IN ('PAID', 'FULLY_PAID'))::int AS "paidOrders",
              COUNT(*) FILTER (WHERE "orderStatus" = 'PROCESSING')::int AS "processing",
              COUNT(*) FILTER (WHERE "orderStatus" = 'PACKED')::int AS "packed",
              COUNT(*) FILTER (WHERE "orderStatus" = 'SHIPPED')::int AS "shipped",
              COUNT(*) FILTER (WHERE "orderStatus" = 'DELIVERED')::int AS "delivered",
              COUNT(*) FILTER (WHERE "paymentStatus" IN ('PAID', 'FULLY_PAID', 'COD_ADVANCE_PAID') AND "orderStatus" IN ('NEW', 'CONFIRMED', 'PROCESSING', 'PACKED'))::int AS "pendingShipments",
              COUNT(*) FILTER (WHERE "paymentMethod" = 'COD')::int AS "codOrdersCount",
              COUNT(*) FILTER (WHERE "paymentStatus" IN ('COD_ADVANCE_PAID', 'COD_BALANCE_PENDING'))::int AS "codBalancePendingCount",
              COUNT(*) FILTER (WHERE "paymentStatus" = 'FAILED')::int AS "failedPayments",
              COUNT(*) FILTER (WHERE "paymentStatus" = 'REFUNDED')::int AS "refunds",
              COALESCE(SUM("total") FILTER (WHERE "createdAt" >= ${startOfToday}), 0)::float AS "todayRevenue",
              COALESCE(SUM("total") FILTER (WHERE "paymentStatus" IN ('PAID', 'FULLY_PAID', 'COD_ADVANCE_PAID') AND "createdAt" >= ${startOfMonth}), 0)::float AS "monthlyRevenue"
            FROM "Order"
          `.catch((err) => {
            console.warn('Metrics single-query fallback:', err);
            return null;
          })
        : Promise.resolve(null),
    ]);

    let metrics = cachedMetrics;
    if (needsFreshMetrics && Array.isArray(rawMetricsRows) && rawMetricsRows[0]) {
      const m = rawMetricsRows[0];
      metrics = {
        todayOrders: Number(m.todayOrders) || 0,
        pendingOrders: Number(m.pendingOrders) || 0,
        paidOrders: Number(m.paidOrders) || 0,
        processing: Number(m.processing) || 0,
        packed: Number(m.packed) || 0,
        shipped: Number(m.shipped) || 0,
        delivered: Number(m.delivered) || 0,
        pendingShipments: Number(m.pendingShipments) || 0,
        codOrdersCount: Number(m.codOrdersCount) || 0,
        codBalancePendingCount: Number(m.codBalancePendingCount) || 0,
        failedPayments: Number(m.failedPayments) || 0,
        refunds: Number(m.refunds) || 0,
        todayRevenue: Number(m.todayRevenue) || 0,
        monthlyRevenue: Number(m.monthlyRevenue) || 0,
        totalOrders: totalCount,
      };
      cachedMetrics = metrics;
      cachedMetricsTimestamp = now;
    } else if (!metrics) {
      metrics = {
        todayOrders: 0,
        pendingOrders: 0,
        paidOrders: 0,
        processing: 0,
        packed: 0,
        shipped: 0,
        delivered: 0,
        pendingShipments: 0,
        codOrdersCount: 0,
        codBalancePendingCount: 0,
        failedPayments: 0,
        refunds: 0,
        todayRevenue: 0,
        monthlyRevenue: 0,
        totalOrders: totalCount,
      };
    } else {
      metrics = { ...metrics, totalOrders: totalCount };
    }

    return NextResponse.json({
      success: true,
      orders,
      metrics,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit) || 1,
      },
    });
  } catch (error: any) {
    console.error('Admin orders list error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to fetch admin orders' },
      { status: 500 }
    );
  }
}

