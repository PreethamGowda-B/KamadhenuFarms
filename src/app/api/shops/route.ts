import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSalesSessionFromRequest } from '@/lib/salesAuth';
import { getAdminSessionFromRequest, getAdminSessionFromRequestAsync } from '@/lib/auth';
import { sameOrigin } from '@/lib/retailer-auth';
import { quoteFirstOrder } from '@/lib/retailer-policy';
import { readWholesaleCatalog } from '@/lib/wholesale-catalog';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    if (!sameOrigin(req)) return NextResponse.json({success:false,message:'Invalid request origin.'},{status:403});
    const body = await req.json();
    
    // Auth Context (must be authenticated Salesperson or Admin)
    const salesSession = await getSalesSessionFromRequest(req);
    const adminSession = await getAdminSessionFromRequestAsync(req);

    if (!salesSession && !adminSession) {
      return NextResponse.json({ success: false, message: 'Unauthorized: Sales or Admin session required' }, { status: 401 });
    }

    const {
      shopName,
      ownerName,
      mobile,
      whatsapp,
      email,
      address,
      area,
      city,
      district,
      state = 'Karnataka',
      pincode,
      latitude,
      longitude,
      mapsUrl,
      shopType = 'Grocery Store',
      frontImageUrl,
      interiorImageUrl,
      otherImageUrl,
      
      // Honey Requirements
      requirements = [],
      estimatedMonthlyKg = 0,
      estimatedReorderCycleDays = 30,

      // First Order
      firstOrderRequired = false,
      firstOrderItems = [],
      
      // Payment & Credit terms
      paymentMethod = 'PAYMENT_AT_DELIVERY',
      creditPeriod,
      creditLimit = 0,
      agreedPaymentDate,

      // Relationship & Notes
      responseStatus = 'INTERESTED',
      potential = 'MEDIUM',
      notes = '',
    } = body;

    // Strict Validation
    if (!shopName?.trim()) {
      return NextResponse.json({ success: false, message: 'Shop Name is required' }, { status: 400 });
    }
    if (!ownerName?.trim()) {
      return NextResponse.json({ success: false, message: 'Shop Owner Name is required' }, { status: 400 });
    }
    if (!mobile?.trim()) {
      return NextResponse.json({ success: false, message: 'Shop Mobile Number is required' }, { status: 400 });
    }
    if (!address?.trim() || !area?.trim() || !city?.trim() || !pincode?.trim()) {
      return NextResponse.json({ success: false, message: 'Complete Address, Area, City, and Pincode are required' }, { status: 400 });
    }
    if (!frontImageUrl) {
      return NextResponse.json({ success: false, message: 'Shop Front / Board Image is required' }, { status: 400 });
    }

    // Determine Salesperson Details (never trust caller-supplied salespersonId for non-admin sessions)
    const salespersonId = adminSession
      ? (body.salespersonId === 'ADMIN' ? null : (body.salespersonId || salesSession?.id || null))
      : salesSession!.id;
    const salespersonName = adminSession
      ? (body.salespersonName || salesSession?.fullName || 'Admin')
      : salesSession!.fullName;
    const salespersonMobile = adminSession
      ? (body.salespersonMobile || salesSession?.mobileNumber || '')
      : (salesSession!.mobileNumber || '');

    // Validate the current owner-approved SKU quote before creating anything. Recheck in the transaction.
    if (typeof firstOrderRequired !== 'boolean') return NextResponse.json({success:false,message:'Invalid first order selection.'},{status:400});
    if (!['PAYMENT_AT_DELIVERY','CASH','UPI','BANK_TRANSFER','CREDIT'].includes(paymentMethod)) return NextResponse.json({success:false,message:'Invalid payment terms.'},{status:400});
    if (paymentMethod === 'CREDIT' && (!Number.isFinite(Number(creditLimit)) || Number(creditLimit) <= 0 || !agreedPaymentDate || !Number.isFinite(new Date(agreedPaymentDate).getTime()))) return NextResponse.json({success:false,message:'Valid credit limit and agreed payment date required.'},{status:400});
    const createdData = await prisma.$transaction(async (tx) => {
      let quote: ReturnType<typeof quoteFirstOrder> | null = null;
      if (firstOrderRequired) {
        // Fetch pricing and stock inside this transaction; no hardcoded or browser-supplied rates.
        const catalog = await readWholesaleCatalog(tx);
        try { quote = quoteFirstOrder(firstOrderItems, catalog); }
        catch (e) { throw new Error('FIRST_ORDER_INVALID:' + (e instanceof Error ? e.message : 'Invalid wholesale order.')); }
        if (paymentMethod==='CREDIT' && quote.totalPaise > Math.round(Number(creditLimit)*100)) throw new Error('FIRST_ORDER_INVALID:Order exceeds the agreed credit limit.');
      }
      const seq = await tx.shopSequence.upsert({
        where: { id: 1 },
        update: { lastSeq: { increment: 1 } },
        create: { id: 1, lastSeq: 1 },
      });
      const shopCode = 'KHF-SHOP-' + String(seq.lastSeq).padStart(6,'0');
      const cycleDays = Math.max(1, parseInt(String(estimatedReorderCycleDays || '30'), 10));
      const now = new Date();
      // The order is a request, not a delivered or paid sale. Ledger starts at actual delivery.
      const nextReorderDate = null;

      // 3. Create Shop Record
      const newShop = await tx.shop.create({
        data: {
          shopCode,
          shopNo: shopCode,
          shopName: shopName.trim(),
          ownerName: ownerName.trim(),
          contactPerson: ownerName.trim(),
          mobile: mobile.trim(),
          contactNumber: mobile.trim(),
          whatsapp: whatsapp ? whatsapp.trim() : null,
          email: email ? email.trim() : null,
          address: address.trim(),
          area: area.trim(),
          city: city.trim(),
          district: district ? district.trim() : null,
          state: state.trim(),
          pincode: pincode.trim(),
          pinCode: pincode.trim(),
          latitude: latitude ? parseFloat(latitude) : null,
          longitude: longitude ? parseFloat(longitude) : null,
          mapsUrl: mapsUrl || null,
          shopType,
          frontImageUrl,
          interiorImageUrl: interiorImageUrl || null,
          otherImageUrl: otherImageUrl || null,

          salespersonId,
          salespersonSnapshotName: salespersonName,
          salespersonSnapshotMobile: salespersonMobile,
          assignedSalesExecutiveId: salespersonId,
          assignedSalesExecutiveName: salespersonName,

          responseStatus,
          potential,
          paymentMethod,
          creditPeriod: paymentMethod === 'CREDIT' ? creditPeriod : null,
          creditLimit: paymentMethod === 'CREDIT' ? Math.max(0, parseFloat(creditLimit || '0')) : 0,
          agreedPaymentDate: paymentMethod === 'CREDIT' && agreedPaymentDate ? new Date(agreedPaymentDate) : null,

          outstandingAmount: 0,
          totalBilledAmount: 0,
          totalPaidAmount: 0,

          estimatedMonthlyKg: parseFloat(estimatedMonthlyKg || '0'),
          estimatedReorderCycleDays: cycleDays,
          reorderIntervalDays: cycleDays,
          nextReorderDate,
          firstOrderDate: null,
          lastOrderDate: null,
          lastOrderQuantity: 0,
          totalOrders: 0,
          totalKgPurchased: 0,
          totalPurchaseValue: 0,
          notes,
          status: responseStatus === 'ORDER_CONFIRMED' ? 'ORDER_CONFIRMED' : 'ACTIVE',
        },
      });

      // 4. Create Product Requirement Records
      if (Array.isArray(requirements) && requirements.length > 0) {
        for (const reqItem of requirements) {
          if (reqItem.interested) {
            await tx.shopRequirement.create({
              data: {
                shopId: newShop.id,
                productName: reqItem.productName,
                interested: true,
                firstOrderQuantity: parseInt(reqItem.firstOrderQuantity || '0', 10),
                monthlyQuantity: parseInt(reqItem.monthlyQuantity || '0', 10),
                reorderCycleDays: parseInt(reqItem.reorderCycleDays || String(cycleDays), 10),
              },
            });
          }
        }
      }

      // The same request lifecycle used by the retailer portal: owner confirms, dispatches and records delivery.
      const firstOrder = quote ? await tx.retailerRequest.create({
        data: { shopId:newShop.id, items:quote.items, totalPaise:quote.totalPaise,
          notes:'First order requested during shop onboarding by ' + salespersonName, status:'REQUESTED' },
      }) : null;
      if (firstOrder) await tx.shopActivity.create({data:{
        shopId:newShop.id,userId:salespersonId || 'ADMIN',userName:salespersonName,
        activityType:'ORDER_REQUESTED',description:'First wholesale order awaiting owner confirmation.',
        metadata:JSON.stringify({retailerRequestId:firstOrder.id, salespersonId, salespersonName}),
      }});

      // 6. Log Initial Physical Visit
      await tx.shopVisit.create({
        data: {
          shopId: newShop.id,
          salespersonId,
          salespersonName,
          visitDate: now,
          purpose: 'NEW_ONBOARDING',
          discussion: notes || `Initial shop onboarding visit. Response: ${responseStatus}. Potential: ${potential}.`,
          orderTaken: Boolean(firstOrder),
          paymentCollected: 0,
          nextFollowUpDate: nextReorderDate,
          notes: `Registered by ${salespersonName}`,
        },
      });

      // 7. Audit Activity Trail
      await tx.shopActivity.create({
        data: {
          shopId: newShop.id,
          userId: salespersonId || 'ADMIN',
          userName: salespersonName,
          activityType: 'REGISTRATION',
          description: `Shop registered with ID ${shopCode}. Response: ${responseStatus}.`,
        },
      });

      // 8. Create Admin Alert Notification
      await tx.adminNotification.create({
        data: {
          title: `New Shop Registered: ${shopName}`,
          message: `Shop ${shopCode} (${shopName}) in ${area}, ${city} registered by ${salespersonName}. Est. monthly: ${estimatedMonthlyKg}kg.`,
          type: 'NEW_SHOP',
          link: `/admin/shops/${newShop.id}`,
        },
      });

      return { shop: newShop, shopCode, firstOrderId:firstOrder?.id, firstOrderTotal:quote ? quote.totalPaise/100 : 0 };
    }, { maxWait: 15000, timeout: 25000, isolationLevel:'Serializable' });

    return NextResponse.json({
      success: true,
      message: 'Shop successfully registered!',
      shopId: createdData.shop.id,
      shopCode: createdData.shopCode,
      shopName: createdData.shop.shopName,
      firstOrderId: createdData.firstOrderId,
      firstOrderTotal: createdData.firstOrderTotal,
      salespersonName,
      date: new Date().toLocaleDateString('en-IN'),
    });
  } catch (error: any) {
    if (error?.message?.startsWith('FIRST_ORDER_INVALID:')) return NextResponse.json({success:false,message:error.message.slice('FIRST_ORDER_INVALID:'.length)},{status:409});
    if (error?.code === 'P2034') return NextResponse.json({success:false,message:'Pricing or another record changed during submission. Refresh and try again.'},{status:409});
    console.error('Shop creation error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to submit shop. Please try again.' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const search = searchParams.get('search') || '';
    const status = searchParams.get('status') || 'ALL';
    const city = searchParams.get('city') || 'ALL';
    const area = searchParams.get('area') || 'ALL';
    const shopType = searchParams.get('shopType') || 'ALL';
    const paymentStatus = searchParams.get('paymentStatus') || 'ALL';
    const reorderStatus = searchParams.get('reorderStatus') || 'ALL';
    const salespersonId = searchParams.get('salespersonId') || 'ALL';
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const skip = (page - 1) * limit;

    // Check caller session
    const salesSession = await getSalesSessionFromRequest(req);
    const adminSession = getAdminSessionFromRequest(req);

    if (!salesSession && !adminSession) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    const where: any = {};

    // If caller is salesperson (and not admin), isolate data to their own submitted shops
    if (salesSession && !adminSession) {
      where.salespersonId = salesSession.id;
    } else if (salespersonId !== 'ALL') {
      where.salespersonId = salespersonId;
    }

    if (search) {
      where.OR = [
        { shopName: { contains: search, mode: 'insensitive' } },
        { ownerName: { contains: search, mode: 'insensitive' } },
        { mobile: { contains: search } },
        { shopCode: { contains: search, mode: 'insensitive' } },
        { area: { contains: search, mode: 'insensitive' } },
        { city: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (status !== 'ALL') {
      where.status = status;
    }
    if (city !== 'ALL') {
      where.city = city;
    }
    if (area !== 'ALL') {
      where.area = area;
    }
    if (shopType !== 'ALL') {
      where.shopType = shopType;
    }

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

    if (reorderStatus === 'DUE_TODAY') {
      where.nextReorderDate = { gte: startOfToday, lte: endOfToday };
    } else if (reorderStatus === 'DUE_SOON') {
      where.nextReorderDate = { gt: endOfToday, lte: threeDaysFromNow };
    } else if (reorderStatus === 'OVERDUE') {
      where.nextReorderDate = { lt: startOfToday };
    }

    if (paymentStatus === 'OVERDUE') {
      where.AND = [
        { outstandingAmount: { gt: 0 } },
        { agreedPaymentDate: { lt: startOfToday } },
      ];
    } else if (paymentStatus === 'PENDING') {
      where.outstandingAmount = { gt: 0 };
    }

    const [shops, totalCount] = await Promise.all([
      prisma.shop.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          requirements: true,
          orders: { take: 3, orderBy: { orderDate: 'desc' } },
          payments: { take: 3, orderBy: { paymentDate: 'desc' } },
          visits: { take: 3, orderBy: { visitDate: 'desc' } },
          salesperson: {
            select: { id: true, applicationNo: true, fullName: true, mobileNumber: true },
          },
        },
      }),
      prisma.shop.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      shops,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit) || 1,
      },
    });
  } catch (error: any) {
    console.error('Shop fetch error:', error);
    return NextResponse.json({ success: false, message: 'Failed to fetch shops' }, { status: 500 });
  }
}

