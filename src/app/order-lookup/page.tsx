'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Package,
  ShieldCheck,
  Truck,
} from 'lucide-react';

function OrderLookupContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('t') || searchParams.get('token') || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState<any | null>(null);

  useEffect(() => {
    if (!token) {
      setError('No shipping label QR token provided.');
      setLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/orders/qr-lookup?t=${encodeURIComponent(token)}`);
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok || !json.success) {
          setError(json.message || 'Unable to verify shipping label QR code.');
          setData(null);
        } else {
          setData(json);
          setError('');
        }
      } catch {
        if (!cancelled) setError('Network error while loading order summary.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const order = data?.order;
  const payment = order?.paymentSummary;

  return (
    <div className="min-h-screen bg-[#FAF7F0] text-[#2C2416] py-8 px-4 sm:px-6">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* KMD Farms Header */}
        <div className="flex items-center justify-between bg-white rounded-2xl px-5 py-4 border border-amber-200/70 shadow-sm">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/icon.png"
              alt="Kamadhenu Honey Farms"
              className="w-10 h-10 rounded-xl object-contain"
            />
            <div>
              <h1 className="font-serif font-bold text-base sm:text-lg text-stone-900 leading-tight">
                Kamadhenu Honey Farms
              </h1>
              <p className="text-[11px] text-amber-800 font-semibold">
                Verified Order Lookup • Trusted Since 2016
              </p>
            </div>
          </Link>

          {data?.isAdmin && data?.adminOrderUrl && (
            <Link
              href={data.adminOrderUrl}
              className="bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition"
            >
              <span>Admin View</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl p-8 border border-stone-200 text-center text-sm text-stone-500">
            Verifying shipping label QR code...
          </div>
        ) : error ? (
          <div className="bg-white rounded-2xl p-8 border border-rose-200 text-center space-y-3 shadow-sm">
            <AlertCircle className="w-10 h-10 text-rose-600 mx-auto" />
            <h2 className="text-lg font-serif font-bold text-stone-900">
              QR Code Verification Failed
            </h2>
            <p className="text-xs sm:text-sm text-stone-600">{error}</p>
            <Link
              href="/track-order"
              className="inline-block bg-amber-500 hover:bg-amber-400 text-amber-950 font-bold px-5 py-2.5 rounded-xl text-xs transition"
            >
              Track Order Manually
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Order Status Card */}
            <div className="bg-white rounded-2xl p-5 sm:p-6 border border-amber-200/80 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 block">
                    Order Number
                  </span>
                  <span className="font-mono font-bold text-lg text-amber-950">
                    {order.orderNumber}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                    Order: {order.orderStatus}
                  </span>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                    Dispatch: {order.dispatchStatus}
                  </span>
                </div>
              </div>

              {/* Payment Summary */}
              <div className="bg-[#FAF7F0] rounded-xl p-4 border border-amber-200/70 space-y-2 text-xs sm:text-sm">
                <div className="flex items-center gap-1.5 font-bold text-stone-900 pb-1">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>Payment Summary ({payment.paymentStatus})</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-600">Total Order Amount:</span>
                  <strong className="font-mono">₹{payment.totalOrderAmount}</strong>
                </div>
                {payment.isCodSplit && (
                  <div className="flex justify-between">
                    <span className="text-stone-600">50% Advance Received:</span>
                    <strong className="font-mono text-emerald-800">₹{payment.advancePaid}</strong>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-stone-600">Actual Amount Paid:</span>
                  <strong className="font-mono text-emerald-800">₹{payment.actualAmountPaid}</strong>
                </div>
                <div className="flex justify-between pt-1 border-t border-amber-200/60">
                  <span className="font-semibold text-stone-800">Remaining Balance:</span>
                  <strong className="font-mono text-amber-950">₹{payment.remainingBalance}</strong>
                </div>

                {payment.isCodSplit && payment.remainingBalance > 0 && (
                  <p className="text-[11px] font-semibold text-amber-900 bg-amber-100/70 rounded-lg px-3 py-2 mt-2">
                    Remaining balance is payable directly to Kamadhenu Honey Farms via UPI after dispatch. Do not pay the courier delivery person.
                  </p>
                )}
              </div>

              {/* Items */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-amber-700" />
                  <span>Products</span>
                </h3>
                <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl overflow-hidden text-xs sm:text-sm">
                  {(order.items || []).map((item: any, idx: number) => (
                    <div key={idx} className="px-3.5 py-2.5 flex justify-between items-center bg-white">
                      <div>
                        <strong className="text-stone-900">{item.productName}</strong>{' '}
                        <span className="text-stone-500">({item.weightVariant})</span>
                      </div>
                      <span className="font-mono font-bold text-stone-800">Qty: {item.quantity}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Courier Tracking */}
              {order.tracking && (
                <div className="bg-stone-50 rounded-xl p-4 border border-stone-200 text-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-stone-900">
                    <Truck className="w-4 h-4 text-amber-700" />
                    <span>Courier &amp; Tracking</span>
                  </div>
                  <p>
                    <strong>Courier:</strong> {order.tracking.courierProvider}
                  </p>
                  {order.tracking.trackingNumber && (
                    <p>
                      <strong>Tracking Number:</strong>{' '}
                      <span className="font-mono font-bold">{order.tracking.trackingNumber}</span>
                    </p>
                  )}
                  {order.tracking.trackingUrl && (
                    <a
                      href={order.tracking.trackingUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-amber-800 font-bold underline pt-1"
                    >
                      <span>Track Shipment</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              )}

              {/* Admin-only Full Customer & Address Card */}
              {data?.isAdmin && order.customer && (
                <div className="bg-emerald-50/70 rounded-xl p-4 border border-emerald-200 text-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Authenticated Admin Details</span>
                  </div>
                  <p>
                    <strong>Customer:</strong> {order.customer.name} ({order.customer.mobile})
                  </p>
                  {order.shippingAddress && (
                    <p>
                      <strong>Delivery Address:</strong> {order.shippingAddress.addressLine1},{' '}
                      {order.shippingAddress.area ? `${order.shippingAddress.area}, ` : ''}
                      {order.shippingAddress.city}, {order.shippingAddress.state} -{' '}
                      {order.shippingAddress.pincode}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function OrderLookupPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F0] flex items-center justify-center text-sm text-stone-500">
          Loading order lookup...
        </div>
      }
    >
      <OrderLookupContent />
    </Suspense>
  );
}
