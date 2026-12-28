import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSalesSessionFromRequest } from '@/lib/salesAuth';
import { getAdminSessionFromRequestAsync } from '@/lib/auth';
import { sameOrigin } from '@/lib/retailer-auth';

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    if (!sameOrigin(req)) return NextResponse.json({success:false,message:'Invalid request origin.'},{status:403});
    const { id } = await params;
    const body = await req.json();
    const salesSession = await getSalesSessionFromRequest(req);
    const adminSession = await getAdminSessionFromRequestAsync(req);

    if (!salesSession && !adminSession) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    const {
      amount,
      paymentMethod = 'CASH',
      reference = '',
      notes = '',
      orderId,
      paymentDate = new Date().toISOString(),
    } = body;

    const rawAmount = Number(amount);
    const amountPaise = Math.round(rawAmount*100);
    const numAmount=amountPaise/100;
    if (!['number','string'].includes(typeof amount) || !Number.isSafeInteger(amountPaise) || amountPaise <= 0 || Math.abs(rawAmount-numAmount)>0.0000001 || !Number.isFinite(new Date(paymentDate).getTime())) {
      return NextResponse.json({ success: false, message: 'Valid positive payment amount required' }, { status: 400 });
    }

    const recordedBy = salesSession?.fullName || body.recordedBy || (adminSession ? 'Admin' : 'Field Sales');

    const result = await prisma.$transaction(async (tx) => {
      const shop = await tx.shop.findUnique({ where: { id } });
      if (!shop) throw new Error('Shop not found');
      if (salesSession && !adminSession && shop.salespersonId !== salesSession.id) {
        throw new Error('FORBIDDEN_SHOP');
      }

      // A collection must belong to this shop and cannot exceed the unpaid balance.
      // Serializable transaction prevents two concurrent collections spending the same balance.
      if (amountPaise > Math.round(shop.outstandingAmount*100)) throw new Error('OVERPAYMENT');
      if (orderId) {
        const order = await tx.shopOrder.findFirst({where:{id:orderId,shopId:id}});
        if (!order || order.deliveryStatus!=='DELIVERED') throw new Error('INVALID_ORDER');
        const paid = await tx.shopPayment.aggregate({where:{shopId:id,orderId},_sum:{amount:true}});
        const remaining = Math.round(order.totalAmount*100)-Math.round((paid._sum.amount||0)*100);
        if (order.paymentStatus==='PAID' || amountPaise>remaining) throw new Error('OVERPAYMENT');
      }
      // Create Payment Record
      const newPayment = await tx.shopPayment.create({
        data: {
          shopId: id,
          orderId: orderId || null,
          amount: numAmount,
          paymentDate: new Date(paymentDate),
          paymentMethod,
          reference: reference || null,
          notes: notes || null,
          recordedBy,
        },
      });

      // Recalculate Shop outstanding and total paid
      const updatedOutstanding = (Math.round(shop.outstandingAmount*100)-amountPaise)/100;
      const updatedPaid = (Math.round(shop.totalPaidAmount*100)+amountPaise)/100;

      await tx.shop.update({
        where: { id },
        data: {
          outstandingAmount: updatedOutstanding,
          totalPaidAmount: updatedPaid,
        },
      });

      // If tied to an order, update order status
      if (orderId) {
        const order = await tx.shopOrder.findFirst({ where: { id: orderId, shopId:id } });
        if (order) {
          const totalOrderPayments = await tx.shopPayment.aggregate({
            where: { orderId, shopId:id },
            _sum: { amount: true },
          });
          const totalPaidForOrder = totalOrderPayments._sum.amount || 0;

          let newStatus = order.paymentStatus;
          if (Math.round(totalPaidForOrder*100) >= Math.round((order.totalAmount || order.orderValue || 0)*100)) {
            newStatus = 'PAID';
          } else if (totalPaidForOrder > 0) {
            newStatus = 'PARTIAL';
          }

          await tx.shopOrder.update({
            where: { id: orderId },
            data: { paymentStatus: newStatus },
          });
        }
      }

      // Log Activity
      await tx.shopActivity.create({
        data: {
          shopId: id,
          userId: salesSession?.id || 'ADMIN',
          userName: recordedBy,
          activityType: 'PAYMENT_RECORDED',
          description: `Payment of ₹${numAmount.toLocaleString('en-IN')} received via ${paymentMethod}. Outstanding balance: ₹${updatedOutstanding.toLocaleString('en-IN')}`,
        },
      });

      return { payment: newPayment, outstandingAmount: updatedOutstanding, totalPaidAmount: updatedPaid };
    }, {isolationLevel:'Serializable'});

    return NextResponse.json({
      success: true,
      message: 'Payment recorded successfully',
      payment: result.payment,
      outstandingAmount: result.outstandingAmount,
      totalPaidAmount: result.totalPaidAmount,
    });
  } catch (error: any) {
    if (error?.message === 'FORBIDDEN_SHOP') {
      return NextResponse.json({ success: false, message: 'Access denied to this shop' }, { status: 403 });
    }
    if (error?.message === 'Shop not found') {
      return NextResponse.json({ success: false, message: 'Shop not found' }, { status: 404 });
    }
    if (error?.message==='INVALID_ORDER') return NextResponse.json({success:false,message:'Select a delivered order belonging to this shop.'},{status:400});
    if (error?.message==='OVERPAYMENT') return NextResponse.json({success:false,message:'Payment exceeds the unpaid balance or order is already paid.'},{status:409});
    if (error?.code==='P2034') return NextResponse.json({success:false,message:'Another collection changed the balance. Refresh before recording payment.'},{status:409});
    console.error('Payment record error:', error);
    return NextResponse.json({ success: false, message: 'Failed to record payment' }, { status: 500 });
  }
}
