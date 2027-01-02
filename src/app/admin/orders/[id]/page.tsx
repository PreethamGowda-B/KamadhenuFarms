'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ShoppingBag,
  Package,
  Truck,
  CheckCircle2,
  Clock,
  ExternalLink,
  ShieldCheck,
  AlertCircle,
  XCircle,
  FileText,
  User,
  Phone,
  Mail,
  MapPin,
  DollarSign,
  Send,
  Printer,
  ChevronRight,
  Gift,
  QrCode,
} from 'lucide-react';
import ShippingLabelModal from '@/components/admin/ShippingLabelModal';
import { checkoutFollowUpUrl } from '@/lib/checkout-follow-up';

export default function AdminOrderDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = String(params?.id || '');

  const [order, setOrder] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [shipmentModalOpen, setShipmentModalOpen] = useState(false);
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [upiBalanceModalOpen, setUpiBalanceModalOpen] = useState(false);
  const [upiReference, setUpiReference] = useState('');
  const [bankVerified, setBankVerified] = useState(false);

  const [shipmentForm, setShipmentForm] = useState({
    courierProvider: 'Delhivery',
    trackingNumber: '',
    trackingUrl: '',
    shippingFee: 0,
  });

  const fetchOrderDetail = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/admin/orders/${id}`);
      const data = await res.json();
      if (data.success && data.order) {
        setOrder(data.order);
        setShipmentForm((prev) => ({
          ...prev,
          shippingFee: data.order.shippingFee || 0,
        }));
      }
    } catch (err) {
      console.error('Failed to load order', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrderDetail();
  }, [id]);

  const handleUpdateStatus = async (newStatus: string) => {
    if (!confirm(`Are you sure you want to change order status to "${newStatus}"?`)) return;

    try {
      setActionLoading(true);
      const res = await fetch(`/api/admin/orders/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderStatus: newStatus }),
      });
      const data = await res.json();
      if (data.success) {
        setOrder(data.order);
      } else {
        alert(data.message || 'Failed to update order status');
      }
    } catch (err) {
      alert('Error updating order status');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUpdatePaymentStatus = async (newPaymentStatus: string) => {
    if (newPaymentStatus === 'FULLY_PAID') {
      alert('Cannot set FULLY_PAID directly. Use "Record 50% UPI Balance Paid" after dispatch.');
      return;
    }
    if (!confirm(`Are you sure you want to update payment status to "${newPaymentStatus}"?`)) return;

    try {
      setActionLoading(true);
      const res = await fetch(`/api/admin/orders/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentStatus: newPaymentStatus }),
      });
      const data = await res.json();
      if (data.success) {
        setOrder(data.order);
      } else {
        alert(data.message || 'Failed to update payment status');
      }
    } catch (err) {
      alert('Error updating payment status');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCollectCodBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUtr = upiReference.trim().replace(/\s+/g, '').toUpperCase();
    if (!cleanUtr || !/^[A-Z0-9_-]{6,40}$/.test(cleanUtr)) {
      alert('Please enter a valid UPI UTR / reference number (6-40 alphanumeric characters).');
      return;
    }
    if (!bankVerified) {
      alert('Please confirm that you have independently verified the UPI payment in the Kamadhenu Honey Farms bank/UPI account.');
      return;
    }

    const remaining = order.codRemainingAmount || Math.max(0, order.total - (order.advancePaidAmount || Math.ceil(order.total * 0.5)));

    try {
      setActionLoading(true);
      const res = await fetch(`/api/admin/orders/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'COLLECT_COD_BALANCE',
          markDelivered: false,
          upiReference: cleanUtr,
          bankVerified: true,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setOrder(data.order);
        setUpiBalanceModalOpen(false);
        setUpiReference('');
        setBankVerified(false);
        alert(`50% UPI balance ₹${remaining} (UTR: ${cleanUtr}) recorded. Order is now FULLY_PAID.`);
      } else {
        alert(data.message || 'Failed to record 50% UPI balance payment');
      }
    } catch (err) {
      alert('Error recording 50% UPI balance payment');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDispatchShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shipmentForm.courierProvider.trim() || !shipmentForm.trackingNumber.trim()) {
      alert('Please provide courier partner name and AWB / tracking number');
      return;
    }

    try {
      setActionLoading(true);
      const res = await fetch(`/api/admin/orders/${id}/shipment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(shipmentForm),
      });
      const data = await res.json();
      if (data.success) {
        setShipmentModalOpen(false);
        fetchOrderDetail();
      } else {
        alert(data.message || 'Failed to dispatch shipment');
      }
    } catch (err) {
      alert('Error dispatching shipment');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] flex items-center justify-center text-stone-500 text-sm">
        Loading order fulfillment details...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-[#FDFBF7] flex flex-col items-center justify-center space-y-4">
        <p className="text-stone-700 font-bold">Order not found.</p>
        <Link href="/admin/orders" className="text-xs bg-amber-500 text-amber-950 font-bold px-4 py-2 rounded-xl">
          Back to Orders List
        </Link>
      </div>
    );
  }

  const latestShipment = order.shipments?.[0] || null;
  const latestPayment = order.payments?.[0] || null;
  const upiBalancePayment = (order.payments || []).find(
    (p: any) => p.provider === 'DIRECT_UPI' || p.paymentMethod === 'UPI_AFTER_DISPATCH'
  ) || null;
  const hasTrackingInfo = (order.shipments || []).some(
    (s: any) => Boolean(s.trackingNumber && String(s.trackingNumber).trim().length > 0)
  );
  const canRecordUpiBalance =
    (order.paymentMethod === 'COD' || order.paymentMethod === 'cod') &&
    (order.paymentStatus === 'COD_ADVANCE_PAID' || order.paymentStatus === 'COD_BALANCE_PENDING') &&
    ['SHIPPED', 'DELIVERED'].includes(order.orderStatus) &&
    hasTrackingInfo;

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-[#2C2416] pb-12">
      {/* Top Details Sub-Bar */}
      <div className="bg-white border-b border-stone-200 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/admin/orders"
              className="w-9 h-9 rounded-xl bg-stone-100 hover:bg-stone-200 flex items-center justify-center text-stone-700 transition"
              title="Back to Orders"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-serif font-bold text-stone-900">{order.orderNumber}</h1>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full border bg-amber-100 text-amber-800 border-amber-300">
                  {order.orderStatus}
                </span>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full border bg-emerald-100 text-emerald-800 border-emerald-300">
                  {order.paymentStatus}
                </span>
              </div>
              <p className="text-xs text-stone-500">
                Created: {new Date(order.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
              </p>
            </div>
          </div>

          {/* Status Actions & Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => window.print()}
              className="bg-stone-100 hover:bg-stone-200 text-stone-800 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Invoice</span>
            </button>

            <button
              type="button"
              onClick={() => setLabelModalOpen(true)}
              className="bg-stone-900 hover:bg-stone-800 text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-sm"
            >
              <QrCode className="w-3.5 h-3.5 text-amber-400" />
              <span>Generate Shipping Label</span>
            </button>

            {/* Quick Step Buttons */}
            {order.orderStatus === 'NEW' && (
              <button
                disabled={actionLoading}
                onClick={() => handleUpdateStatus('CONFIRMED')}
                className="bg-blue-600 hover:bg-blue-500 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold transition shadow-sm"
              >
                Confirm Order
              </button>
            )}

            {order.orderStatus === 'CONFIRMED' && (
              <button
                disabled={actionLoading}
                onClick={() => handleUpdateStatus('PROCESSING')}
                className="bg-purple-600 hover:bg-purple-500 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold transition shadow-sm"
              >
                Mark Processing
              </button>
            )}

            {order.orderStatus === 'PROCESSING' && (
              <button
                disabled={actionLoading}
                onClick={() => handleUpdateStatus('PACKED')}
                className="bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold transition shadow-sm"
              >
                Mark Packed
              </button>
            )}

            {['PACKED', 'PROCESSING', 'CONFIRMED'].includes(order.orderStatus) && (
              <button
                onClick={() => setShipmentModalOpen(true)}
                className="bg-amber-500 hover:bg-amber-400 text-amber-950 px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-sm"
              >
                <Truck className="w-4 h-4" />
                <span>Dispatch Shipment</span>
              </button>
            )}

            {order.orderStatus === 'SHIPPED' && (
              <button
                disabled={actionLoading}
                onClick={() => handleUpdateStatus('DELIVERED')}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold transition shadow-sm"
              >
                Mark Delivered
              </button>
            )}

            {/* 50% UPI Balance Collection Button (only after SHIPPED with tracking info) */}
            {canRecordUpiBalance && (
              <button
                disabled={actionLoading}
                onClick={() => {
                  setUpiReference('');
                  setBankVerified(false);
                  setUpiBalanceModalOpen(true);
                }}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Record 50% UPI Balance Paid (₹{order.codRemainingAmount || Math.max(0, order.total - (order.advancePaidAmount || Math.ceil(order.total * 0.5)))})
                </span>
              </button>
            )}
            {(order.paymentMethod === 'COD' || order.paymentMethod === 'cod') &&
              (order.paymentStatus === 'COD_ADVANCE_PAID' || order.paymentStatus === 'COD_BALANCE_PENDING') &&
              !canRecordUpiBalance && (
                <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-xl">
                  Dispatch with tracking to record 50% UPI balance
                </span>
              )}

            {/* Direct Order Status Selector */}
            <select
              value={order.orderStatus}
              disabled={actionLoading}
              onChange={(e) => handleUpdateStatus(e.target.value)}
              className="bg-stone-100 hover:bg-stone-200 border border-stone-300 text-stone-800 text-xs font-bold px-2.5 py-1.5 rounded-xl focus:outline-none"
            >
              <option value="NEW">Status: NEW</option>
              <option value="CONFIRMED">Status: CONFIRMED</option>
              <option value="PROCESSING">Status: PROCESSING</option>
              <option value="PACKED">Status: PACKED</option>
              <option value="SHIPPED">Status: SHIPPED</option>
              <option value="DELIVERED">Status: DELIVERED</option>
              <option value="CANCELLED">Status: CANCELLED</option>
              <option value="RETURNED">Status: RETURNED</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Grid */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Bangalore COD Status Banner */}
        {(order.paymentMethod === 'COD' || order.paymentMethod === 'cod') && (
          <div
            className={`rounded-2xl p-4 border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 col-span-1 lg:col-span-3 ${
              order.paymentStatus === 'FULLY_PAID'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : 'bg-amber-50 border-amber-300 text-amber-950'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold ${
                  order.paymentStatus === 'FULLY_PAID' ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-amber-950'
                }`}
              >
                <DollarSign className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-sm">
                  {order.paymentStatus === 'FULLY_PAID'
                    ? 'Bangalore Cash on Delivery: FULLY SETTLED'
                    : 'Bangalore Cash on Delivery Order (50% Advance Paid Online)'}
                </h4>
                <p className="text-xs opacity-90">
                  Total Value: <strong>₹{order.total}</strong> • 50% Advance Online:{' '}
                  <strong>₹{order.advancePaidAmount || Math.ceil(order.total * 0.5)}</strong> •{' '}
                  {order.paymentStatus === 'FULLY_PAID' ? (
                    <span className="font-bold text-emerald-800">
                      Remaining COD Balance ₹{order.codRemainingAmount || (order.total - (order.advancePaidAmount || Math.ceil(order.total * 0.5)))} Collected{' '}
                      {order.codBalanceCollectedAt ? `on ${new Date(order.codBalanceCollectedAt).toLocaleDateString('en-IN')}` : ''}
                      {order.codBalanceCollectedBy ? ` by ${order.codBalanceCollectedBy}` : ''}
                    </span>
                  ) : (
                    <span className="font-bold text-amber-900">
                      Balance Due on Delivery: ₹{order.codRemainingAmount || (order.total - (order.advancePaidAmount || Math.ceil(order.total * 0.5)))}
                    </span>
                  )}
                </p>
              </div>
            </div>
            {order.paymentStatus !== 'FULLY_PAID' && (
              <button
                disabled={actionLoading}
                onClick={handleCollectCodBalance}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-4 py-2 rounded-xl transition shadow-sm shrink-0 flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Mark COD Balance Collected (₹{order.codRemainingAmount || (order.total - (order.advancePaidAmount || Math.ceil(order.total * 0.5)))})
                </span>
              </button>
            )}
          </div>
        )}
        {/* Left 2 Cols: Products, Address, and Shipment */}
        <div className="lg:col-span-2 space-y-6">
          {/* Ordered Products Box */}
          <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider flex items-center gap-2">
              <Package className="w-4 h-4 text-amber-700" />
              <span>Products Ordered</span>
            </h3>

            <div className="divide-y divide-stone-100">
              {order.items?.map((item: any) => (
                <div key={item.id} className="py-3 flex justify-between items-center text-xs">
                  <div>
                    <h4 className="font-bold text-stone-900 text-sm">{item.productNameSnapshot}</h4>
                    <span className="text-stone-500 block pt-0.5">
                      Weight / Variant: <strong className="text-amber-900">{item.weightVariant}</strong> • Unit Price: ₹{item.unitPrice}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-stone-600 block">Qty: {item.quantity}</span>
                    <strong className="text-stone-900 font-mono text-sm">₹{item.totalPrice}</strong>
                  </div>
                </div>
              ))}
            </div>

            {/* Financial Summary */}
            <div className="border-t border-stone-200 pt-4 space-y-2 text-xs">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span className="font-mono font-semibold">₹{order.subtotal}</span>
              </div>

              {order.discount > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span className="flex items-center gap-1">
                    <Gift className="w-3.5 h-3.5" />
                    <span>Referral / Coupon Discount {order.referralCode ? `(${order.referralCode})` : ''}</span>
                  </span>
                  <span className="font-mono">-₹{order.discount}</span>
                </div>
              )}

              <div className="flex justify-between text-stone-600">
                <span>Delivery / Shipping Charge</span>
                <span className="font-mono font-semibold">
                  {order.shippingFee === 0 ? 'FREE' : `₹${order.shippingFee}`}
                </span>
              </div>

              <div className="flex justify-between text-sm font-bold text-stone-900 pt-2 border-t border-stone-100">
                <span>Final Total Payable</span>
                <span className="font-mono text-base text-amber-900">₹{order.total}</span>
              </div>
            </div>
          </div>

          {/* Delivery Address Card */}
          <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider flex items-center gap-2">
              <MapPin className="w-4 h-4 text-amber-700" />
              <span>Complete Delivery Address</span>
            </h3>

            <div className="bg-[#FAF7F0] rounded-xl p-4 border border-amber-200/60 text-xs space-y-1.5">
              <strong className="block text-stone-900 text-sm">{order.shippingAddress?.recipientName}</strong>
              <p className="text-stone-700 font-medium">{order.shippingAddress?.addressLine1}</p>
              {order.shippingAddress?.addressLine2 && <p className="text-stone-600">{order.shippingAddress.addressLine2}</p>}
              {order.shippingAddress?.area && <p className="text-stone-600"><strong>Area / Locality:</strong> {order.shippingAddress.area}</p>}
              <p className="text-stone-800 font-semibold">
                <strong>City:</strong> {order.shippingAddress?.city} • <strong>State:</strong> {order.shippingAddress?.state} • <strong>Pincode:</strong> <span className="font-mono text-amber-900 font-bold">{order.shippingAddress?.pincode}</span>
              </p>
              {order.shippingAddress?.landmark && (
                <p className="text-amber-800 pt-1">
                  <strong>Landmark:</strong> {order.shippingAddress.landmark}
                </p>
              )}
              <p className="text-stone-500 pt-1 font-mono">Recipient Mobile: {order.shippingAddress?.mobileNumber}</p>
            </div>
          </div>

          {/* Shipment & Tracking Details Card */}
          <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-sm space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider flex items-center gap-2">
                <Truck className="w-4 h-4 text-amber-700" />
                <span>Shipping Provider & Tracking</span>
              </h3>
              <button
                onClick={() => setShipmentModalOpen(true)}
                className="text-xs text-amber-800 hover:text-amber-900 font-bold underline"
              >
                {latestShipment ? 'Edit Shipment Info' : '+ Add Shipment Info'}
              </button>
            </div>

            {latestShipment ? (
              <div className="bg-[#FAF7F0] rounded-xl p-4 border border-amber-200/60 text-xs space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="text-stone-500 block">Shipping Provider:</span>
                    <strong className="text-stone-900 text-sm">{latestShipment.courierProvider}</strong>
                  </div>
                  <div>
                    <span className="text-stone-500 block">AWB / Tracking Number:</span>
                    <strong className="font-mono text-amber-900 text-sm">{latestShipment.trackingNumber || 'Pending'}</strong>
                  </div>
                  <div>
                    <span className="text-stone-500 block">Shipping Status:</span>
                    <span className="font-bold text-emerald-800">{latestShipment.status}</span>
                  </div>
                </div>
                {latestShipment.trackingUrl && (
                  <div className="pt-2">
                    <a
                      href={latestShipment.trackingUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-amber-800 hover:text-amber-950 font-bold underline"
                    >
                      <span>Open Courier Tracking Page</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-stone-500 italic">No courier shipment has been dispatched yet for this order.</p>
            )}
          </div>
        </div>

        {/* Right Col: Customer Info & Payment Details */}
        <div className="space-y-6">
          {/* Customer Profile Card */}
          <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider flex items-center gap-2">
              <User className="w-4 h-4 text-amber-700" />
              <span>Customer Details</span>
            </h3>

            <div className="text-xs space-y-2.5">
              <div>
                <span className="text-stone-500 block">Customer Name</span>
                <strong className="text-stone-900 text-sm">{order.customer?.name}</strong>
              </div>
              <div>
                <span className="text-stone-500 block">Mobile Number</span>
                <a
                  href={`https://wa.me/91${order.customer?.mobile.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono font-bold text-amber-800 hover:underline flex items-center gap-1 pt-0.5"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{order.customer?.mobile}</span>
                  <span className="text-[10px] text-emerald-700 font-sans font-normal">(Chat on WhatsApp)</span>
                </a>
              </div>
              <div>
                <span className="text-stone-500 block">Email Address</span>
                <span className="font-mono text-stone-800">{order.customer?.email}</span>
              </div>
              {checkoutFollowUpUrl(order) && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 space-y-2">
                  <p className="font-semibold text-emerald-950">Incomplete checkout assistance</p>
                  <p className="text-emerald-900">Verify payment status first. This opens an editable message, not an automatic payment reminder.</p>
                  <a href={checkoutFollowUpUrl(order)!} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 font-bold text-white hover:bg-emerald-800">
                    <Send className="w-3.5 h-3.5" /> Open WhatsApp draft
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Payment Details Card */}
          <div className="bg-white rounded-2xl p-6 border border-stone-200 shadow-sm space-y-3">
            <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>Payment Details</span>
            </h3>

            <div className="text-xs space-y-2.5">
              <div>
                <span className="text-stone-500 block mb-1">Payment Status:</span>
                <select
                  value={order.paymentStatus}
                  disabled={actionLoading}
                  onChange={(e) => handleUpdatePaymentStatus(e.target.value)}
                  className="w-full bg-stone-50 border border-stone-300 rounded-xl px-2.5 py-1.5 font-bold text-xs focus:outline-none"
                >
                  <option value="PAID" disabled={order.paymentStatus !== 'PAID'}>PAID</option>
                  <option value="COD_ADVANCE_PAID" disabled={order.paymentStatus !== 'COD_ADVANCE_PAID'}>COD_ADVANCE_PAID (50% Received)</option>
                  <option value="COD_BALANCE_PENDING" disabled={order.paymentStatus !== 'COD_ADVANCE_PAID' && order.paymentStatus !== 'COD_BALANCE_PENDING'}>COD_BALANCE_PENDING (50% Due After Dispatch)</option>
                  <option value="FULLY_PAID" disabled={order.paymentStatus !== 'FULLY_PAID'}>FULLY_PAID (Use UPI Balance Action)</option>
                  <option value="PAYMENT_PENDING" disabled={order.paymentStatus !== 'PAYMENT_PENDING'}>PAYMENT_PENDING</option>
                  <option value="FAILED">FAILED</option>
                  <option value="REFUND_PENDING">REFUND_PENDING</option>
                  <option value="REFUNDED">REFUNDED</option>
                </select>
              </div>

              <div>
                <span className="text-stone-500 block">Payment Method</span>
                <strong className="text-stone-900">
                  {order.paymentMethod === 'COD' || order.paymentMethod === 'cod'
                    ? '50% Advance + 50% After Dispatch (Bangalore Only)'
                    : latestPayment?.paymentMethod || (order.cashfreePaymentId ? 'Cashfree Online (UPI/Cards)' : 'Online Payment (Cashfree)')}
                </strong>
              </div>

              {(order.paymentMethod === 'COD' || order.paymentMethod === 'cod') && (
                <>
                  <div className="bg-amber-50/70 p-2.5 rounded-xl border border-amber-200/70 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-stone-600">50% Advance (Cashfree):</span>
                      <strong className="text-emerald-800 font-mono">
                        ₹{order.advancePaidAmount || Math.ceil(order.total * 0.5)}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-600">Remaining 50% (UPI After Dispatch):</span>
                      <strong className="text-amber-900 font-mono">
                        ₹{order.codRemainingAmount || (order.total - (order.advancePaidAmount || Math.ceil(order.total * 0.5)))}
                      </strong>
                    </div>
                    <div className="flex justify-between text-[11px] pt-1 border-t border-amber-200/50">
                      <span className="text-stone-500">Settlement:</span>
                      <span className="font-bold text-stone-800">
                        {order.paymentStatus === 'FULLY_PAID' ? 'Fully Paid (UPI Verified)' : '50% Due via UPI After Dispatch'}
                      </span>
                    </div>
                    {upiBalancePayment?.cashfreePaymentId && (
                      <div className="flex justify-between text-[11px] pt-1 border-t border-amber-200/50">
                        <span className="text-stone-500">UPI UTR / Ref:</span>
                        <span className="font-mono font-bold text-emerald-800 select-all">
                          {upiBalancePayment.cashfreePaymentId}
                        </span>
                      </div>
                    )}
                    {order.codBalanceCollectedBy && (
                      <div className="flex justify-between text-[11px]">
                        <span className="text-stone-500">Verified By:</span>
                        <span className="font-semibold text-stone-700">{order.codBalanceCollectedBy}</span>
                      </div>
                    )}
                  </div>
                </>
              )}

              <div>
                <span className="text-stone-500 block">Payment Date / Time</span>
                <span className="text-stone-800">
                  {latestPayment?.createdAt
                    ? new Date(latestPayment.createdAt).toLocaleString('en-IN')
                    : new Date(order.createdAt).toLocaleString('en-IN')}
                </span>
              </div>

              <div>
                <span className="text-stone-500 block">Gateway Provider</span>
                <span className="font-semibold text-emerald-800 block font-mono">
                  {latestPayment?.provider || 'CASHFREE'}
                </span>
              </div>

              {order.cashfreeOrderId && (
                <div>
                  <span className="text-stone-500 block">Cashfree Order ID</span>
                  <span className="font-mono text-stone-800 select-all block bg-stone-50 p-1.5 rounded border border-stone-200">
                    {order.cashfreeOrderId}
                  </span>
                </div>
              )}

              {order.cashfreePaymentId && (
                <div>
                  <span className="text-stone-500 block">Cashfree Payment ID</span>
                  <span className="font-mono text-stone-800 select-all block bg-stone-50 p-1.5 rounded border border-stone-200">
                    {order.cashfreePaymentId}
                  </span>
                </div>
              )}

              <div className="pt-1">
                <span className="text-stone-500 block">Total Order Amount</span>
                <strong className="font-mono text-amber-900 text-base">₹{order.total}</strong>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Shipment Dispatch Modal */}
      {shipmentModalOpen && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-full overflow-y-auto p-6 shadow-2xl border border-stone-200 space-y-4">
            <h3 className="text-base font-serif font-bold text-stone-900 flex items-center gap-2">
              <Truck className="w-5 h-5 text-amber-700" />
              <span>Dispatch Courier Shipment</span>
            </h3>
            <p className="text-xs text-stone-500">
              Enter courier partner and AWB/tracking code to mark order <strong>{order.orderNumber}</strong> as SHIPPED.
            </p>

            <form onSubmit={handleDispatchShipment} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-stone-700 block mb-1">Courier Partner *</label>
                <input
                  type="text"
                  value={shipmentForm.courierProvider}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, courierProvider: e.target.value })}
                  placeholder="e.g. Delhivery, Bluedart, Shiprocket, DTDC"
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </div>

              <div>
                <label className="font-bold text-stone-700 block mb-1">AWB / Tracking Number *</label>
                <input
                  type="text"
                  value={shipmentForm.trackingNumber}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, trackingNumber: e.target.value })}
                  placeholder="e.g. DEL782390145"
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </div>

              <div>
                <label className="font-bold text-stone-700 block mb-1">Online Tracking URL (Optional)</label>
                <input
                  type="url"
                  value={shipmentForm.trackingUrl}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, trackingUrl: e.target.value })}
                  placeholder="https://delhivery.com/track/package/..."
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShipmentModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-stone-600 hover:bg-stone-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="bg-amber-500 hover:bg-amber-400 text-amber-950 font-bold px-4 py-2 rounded-xl transition shadow-sm"
                >
                  Dispatch & Mark SHIPPED
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record 50% UPI Balance Modal */}
      {upiBalanceModalOpen && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-full overflow-y-auto p-6 shadow-2xl border border-stone-200 space-y-4">
            <h3 className="text-base font-serif font-bold text-stone-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <span>Record 50% UPI Balance Paid</span>
            </h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              Order <strong>{order.orderNumber}</strong> has remaining balance{' '}
              <strong className="font-mono text-amber-900">
                ₹{order.codRemainingAmount || Math.max(0, order.total - (order.advancePaidAmount || Math.ceil(order.total * 0.5)))}
              </strong>.
              Recording this will set payment status to <strong>FULLY_PAID</strong> without changing the current shipment status (<strong>{order.orderStatus}</strong>).
            </p>

            <form onSubmit={handleCollectCodBalance} className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-stone-700 block mb-1">UPI UTR / Transaction Reference *</label>
                <input
                  type="text"
                  value={upiReference}
                  onChange={(e) => setUpiReference(e.target.value)}
                  placeholder="e.g. 432198765432"
                  className="w-full bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 font-mono uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  required
                />
              </div>

              <label className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bankVerified}
                  onChange={(e) => setBankVerified(e.target.checked)}
                  className="mt-0.5 rounded border-amber-400 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="text-[11px] text-amber-950 font-medium leading-snug">
                  I confirm that I have independently verified this UPI credit in the Kamadhenu Honey Farms bank/UPI account (not solely from a customer screenshot).
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setUpiBalanceModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-stone-600 hover:bg-stone-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 py-2 rounded-xl transition shadow-sm"
                >
                  Confirm &amp; Mark FULLY_PAID
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ShippingLabelModal
        isOpen={labelModalOpen}
        orderId={order.id}
        orderNumber={order.orderNumber}
        onClose={() => setLabelModalOpen(false)}
      />
    </div>
  );
}

