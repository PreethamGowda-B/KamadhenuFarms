'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ShoppingBag,
  Package,
  Search,
  Filter,
  RefreshCw,
  Eye,
  Truck,
  CheckCircle2,
  Clock,
  DollarSign,
  TrendingUp,
  AlertCircle,
  XCircle,
  ExternalLink,
  Store,
  Users,
  Gift,
  ChevronRight,
  ChevronLeft,
  ShieldCheck,
  Calendar,
  Bell,
  Trash2,
  QrCode,
  Tag,
} from 'lucide-react';
import ShippingLabelModal from '@/components/admin/ShippingLabelModal';
import AdminQrScannerModal from '@/components/admin/AdminQrScannerModal';
import { checkoutFollowUpUrl } from '@/lib/checkout-follow-up';

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [metrics, setMetrics] = useState<any>({
    todayOrders: 0,
    pendingOrders: 0,
    paidOrders: 0,
    processing: 0,
    packed: 0,
    shipped: 0,
    delivered: 0,
    pendingShipments: 0,
    failedPayments: 0,
    refunds: 0,
    todayRevenue: 0,
    monthlyRevenue: 0,
    totalOrders: 0,
    codOrdersCount: 0,
    codBalancePendingCount: 0,
  });

  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ page: 1, limit: 25, totalCount: 0, totalPages: 1 });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [labelOrder, setLabelOrder] = useState<{ id: string; orderNumber: string } | null>(null);

  const fetchOrders = async (silent = false, signal?: AbortSignal, freshMetrics = false) => {
    try {
      if (!silent) {
        setLoading(true);
      } else {
        setIsRefreshing(true);
      }
      setErrorMessage(null);
      const params = new URLSearchParams({
        search,
        status: statusFilter,
        page: String(page),
        limit: '25',
      });
      if (freshMetrics) params.set('fresh', '1');
      const res = await fetch(`/api/admin/orders?${params.toString()}`, { signal });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          window.location.href = '/admin/login?from=/admin/orders';
          return;
        }
        throw new Error(`Server returned status ${res.status}`);
      }
      const data = await res.json();
      if (data.success) {
        setOrders(data.orders || []);
        if (data.metrics) setMetrics(data.metrics);
        if (data.pagination) setPagination(data.pagination);
      } else {
        throw new Error(data.message || 'Failed to load orders');
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      console.error('Failed to load orders', err);
      // Keep existing orders in memory so the list NEVER vanishes!
      setErrorMessage('Could not refresh orders in background. Showing last saved records.');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const delayMs = search ? 280 : 0;
    const timer = setTimeout(() => {
      fetchOrders(false, controller.signal);
    }, delayMs);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [statusFilter, page, search]);

  // Background auto-refresh every 45s without wiping the screen
  useEffect(() => {
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        fetchOrders(true);
      }
    }, 45000);
    return () => clearInterval(interval);
  }, [statusFilter, page, search]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    fetchOrders(false);
  };

  const handleDeleteOrder = async (ord: any) => {
    const confirmed = window.confirm(
      `Permanently delete order ${ord.orderNumber}?\n\nThis removes the order, its payments, shipment, items, and related notification records. The customer and saved address will be kept. This cannot be undone.`
    );
    if (!confirmed) return;

    try {
      setDeletingOrderId(ord.id);
      setErrorMessage(null);
      const res = await fetch(`/api/admin/orders/${ord.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to delete order');
      }

      setOrders((current) => current.filter((item) => item.id !== ord.id));
      await fetchOrders(false, undefined, true);
    } catch (err: any) {
      console.error('Failed to delete order', err);
      setErrorMessage(err.message || 'Could not delete the order. Please try again.');
    } finally {
      setDeletingOrderId(null);
    }
  };

  const getOrderStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      NEW: 'bg-amber-100 text-amber-800 border-amber-300 animate-pulse',
      CONFIRMED: 'bg-blue-100 text-blue-800 border-blue-300',
      PROCESSING: 'bg-purple-100 text-purple-800 border-purple-300',
      PACKED: 'bg-indigo-100 text-indigo-800 border-indigo-300',
      SHIPPED: 'bg-cyan-100 text-cyan-800 border-cyan-300',
      DELIVERED: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      CANCELLED: 'bg-rose-100 text-rose-800 border-rose-300',
      RETURNED: 'bg-stone-100 text-stone-800 border-stone-300',
    };
    return (
      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${styles[status] || 'bg-gray-100 text-gray-800'}`}>
        {status}
      </span>
    );
  };

  const getPaymentStatusBadge = (status: string, ord?: any) => {
    const isCod = ord?.paymentMethod === 'COD' || ord?.paymentMethod === 'cod';

    if (isCod) {
      if (status === 'COD_ADVANCE_PAID' || status === 'COD_BALANCE_PENDING') {
        return (
          <div className="space-y-0.5">
            <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-md border bg-amber-100 text-amber-900 border-amber-300">
              50% Adv Paid
            </span>
            <span className="block text-[10px] font-semibold text-stone-600">
              Paid: ₹{ord.advancePaidAmount || Math.ceil(ord.total * 0.5)} • After Dispatch: <strong className="text-amber-900">₹{ord.codRemainingAmount || (ord.total - (ord.advancePaidAmount || Math.ceil(ord.total * 0.5)))}</strong>
            </span>
          </div>
        );
      }
      if (status === 'FULLY_PAID') {
        return (
          <div className="space-y-0.5">
            <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-md border bg-emerald-100 text-emerald-900 border-emerald-300">
              50%+50%: Fully Paid
            </span>
            <span className="block text-[10px] text-emerald-700">₹{ord.total} Settled</span>
          </div>
        );
      }
      if (status === 'COD_ADVANCE_PENDING') {
        return (
          <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-md border bg-yellow-100 text-yellow-800 border-yellow-300">
            50% Advance Pending
          </span>
        );
      }
    }

    const styles: Record<string, string> = {
      PAID: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      PAYMENT_PENDING: 'bg-amber-100 text-amber-800 border-amber-300',
      FAILED: 'bg-rose-100 text-rose-800 border-rose-300',
      REFUNDED: 'bg-stone-100 text-stone-800 border-stone-300',
    };
    return (
      <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${styles[status] || 'bg-gray-100'}`}>
        {status}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#FDFBF7] text-[#2C2416]">
      {/* Orders Sub-Header Bar */}
      <div className="bg-white border-b border-stone-200 shadow-2xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-amber-950 flex items-center justify-center font-bold shadow">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-serif font-bold text-stone-900">Kamadhenu Orders Ledger</h1>
                <span className="text-[10px] bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded font-mono font-bold uppercase tracking-wider">
                  Cashfree Live
                </span>
              </div>
              <p className="text-xs text-stone-500">Consumer eCommerce Orders, Online Payments & Doorstep Deliveries</p>
            </div>
          </div>

          {/* Navigation Sub-bar */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <Link
              href="/admin/referrals"
              className="bg-stone-100 hover:bg-stone-200 text-stone-700 px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition"
            >
              <Gift className="w-3.5 h-3.5 text-amber-600" />
              <span>Referrals</span>
            </Link>
            <Link
              href="/admin/shops"
              className="bg-stone-100 hover:bg-stone-200 text-stone-700 px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition"
            >
              <Store className="w-3.5 h-3.5" />
              <span>Retail Shops</span>
            </Link>
            <Link
              href="/admin/recruitment"
              className="bg-stone-100 hover:bg-stone-200 text-stone-700 px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition"
            >
              <Users className="w-3.5 h-3.5" />
              <span>Careers</span>
            </Link>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="bg-stone-900 hover:bg-stone-800 text-white px-3 py-1.5 rounded-lg flex items-center gap-1.5 font-bold transition shadow-sm"
              title="Scan Shipping Label QR Code"
            >
              <QrCode className="w-3.5 h-3.5 text-amber-400" />
              <span>Scan QR Code</span>
            </button>
            <button
              onClick={() => fetchOrders(false)}
              disabled={isRefreshing}
              className="bg-amber-500 hover:bg-amber-400 text-amber-950 px-3 py-1.5 rounded-lg flex items-center gap-1.5 font-bold transition shadow-sm disabled:opacity-75"
              title="Refresh Orders"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'Updating...' : 'Refresh'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Workspace */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Background Network Notice */}
        {errorMessage && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-xs text-amber-900 flex items-center justify-between shadow-sm">
            <span>⚠️ {errorMessage}</span>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="bg-stone-900 hover:bg-stone-800 text-white px-3 py-1.5 rounded-lg flex items-center gap-1.5 font-bold transition shadow-sm"
              title="Scan Shipping Label QR Code"
            >
              <QrCode className="w-3.5 h-3.5 text-amber-400" />
              <span>Scan QR Code</span>
            </button>
            <button
              onClick={() => fetchOrders(false)}
              className="text-amber-800 font-bold underline hover:text-amber-950 ml-4"
            >
              Retry Now
            </button>
          </div>
        )}

        {/* NEW Order Arrival Alert Banner */}
        {metrics.pendingOrders > 0 && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex items-center justify-between text-amber-950 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-amber-500 text-amber-950 flex items-center justify-center font-bold">
                <Bell className="w-4 h-4 animate-bounce" />
              </div>
              <div>
                <strong className="text-sm font-bold block">
                  {metrics.pendingOrders} NEW Online Order{metrics.pendingOrders > 1 ? 's' : ''} Received!
                </strong>
                <span className="text-xs text-amber-800">
                  New customer orders arrived from website. Review details below to confirm and prepare packing.
                </span>
              </div>
            </div>
            <button
              onClick={() => {
                setStatusFilter('NEW');
                setPage(1);
              }}
              className="bg-amber-500 hover:bg-amber-400 text-amber-950 text-xs font-bold px-3 py-1.5 rounded-xl transition"
            >
              Filter New Orders
            </button>
          </div>
        )}

        {/* 11 KPI Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">Today's Orders</span>
            <span className="text-2xl font-serif font-bold text-amber-900">{metrics.todayOrders}</span>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">Pending Review (NEW)</span>
            <span className="text-2xl font-serif font-bold text-amber-600">{metrics.pendingOrders}</span>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">Paid (Cashfree)</span>
            <span className="text-2xl font-serif font-bold text-emerald-600">{metrics.paidOrders}</span>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">Processing / Packed</span>
            <span className="text-2xl font-serif font-bold text-purple-700">{metrics.processing + metrics.packed}</span>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">Pending Shipments</span>
            <span className="text-2xl font-serif font-bold text-indigo-700">{metrics.pendingShipments}</span>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">Shipped In-Transit</span>
            <span className="text-2xl font-serif font-bold text-cyan-700">{metrics.shipped}</span>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">Delivered</span>
            <span className="text-2xl font-serif font-bold text-emerald-800">{metrics.delivered}</span>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">Today Revenue</span>
            <span className="text-xl font-serif font-bold text-amber-800">₹{Number(metrics.todayRevenue).toLocaleString('en-IN')}</span>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">Month Revenue</span>
            <span className="text-xl font-serif font-bold text-emerald-900">₹{Number(metrics.monthlyRevenue).toLocaleString('en-IN')}</span>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">Failed Payments</span>
            <span className="text-2xl font-serif font-bold text-rose-600">{metrics.failedPayments}</span>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">Refunds</span>
            <span className="text-2xl font-serif font-bold text-stone-600">{metrics.refunds}</span>
          </div>

          <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
            <span className="text-[11px] font-bold text-stone-500 uppercase tracking-wider block">Total Ledger</span>
            <span className="text-2xl font-serif font-bold text-stone-800">{metrics.totalOrders}</span>
          </div>

          <div className="bg-amber-50/60 rounded-2xl p-4 border border-amber-300 shadow-sm">
            <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider block">50% + 50% Orders</span>
            <span className="text-2xl font-serif font-bold text-amber-950">{metrics.codOrdersCount || 0}</span>
          </div>

          <div className="bg-orange-50/60 rounded-2xl p-4 border border-orange-300 shadow-sm">
            <span className="text-[11px] font-bold text-orange-800 uppercase tracking-wider block">50% UPI Balance Due</span>
            <span className="text-2xl font-serif font-bold text-orange-950">{metrics.codBalancePendingCount || 0}</span>
          </div>
        </div>

        {/* Search & Status Filter Bar */}
        <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row gap-3 justify-between items-center">
            {/* Search Input */}
            <form onSubmit={handleSearchSubmit} className="w-full sm:w-96 relative">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Order #, Customer, Mobile, Pincode..."
                className="w-full bg-stone-50 border border-stone-200 rounded-xl pl-9 pr-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-amber-500/50"
              />
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5 pointer-events-none" />
            </form>

            {/* Quick Status Pill Bar */}
            <div className="flex flex-wrap gap-1.5 w-full sm:w-auto">
              {[
                { key: 'ALL', label: 'All' },
                { key: 'NEW', label: 'New' },
                { key: 'PAYMENT_FOLLOW_UP', label: 'Payment follow-up' },
                { key: 'PAID', label: 'Paid' },
                { key: 'COD', label: '50% + 50% Orders' },
                { key: 'BALANCE_PENDING', label: '50% UPI Due' },
                { key: 'FULLY_PAID', label: 'Fully Paid' },
                { key: 'PROCESSING', label: 'Processing' },
                { key: 'PACKED', label: 'Packed' },
                { key: 'SHIPPED', label: 'Shipped' },
                { key: 'DELIVERED', label: 'Delivered' },
                { key: 'CANCELLED', label: 'Cancelled' },
                { key: 'FAILED', label: 'Failed' },
                { key: 'REFUNDED', label: 'Refunded' },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => {
                    setStatusFilter(f.key);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    statusFilter === f.key
                      ? 'bg-amber-500 text-amber-950 shadow-sm'
                      : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          {statusFilter === 'PAYMENT_FOLLOW_UP' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              Recent incomplete checkouts (30 minutes–7 days old). Refresh and check payment status before contacting a customer. WhatsApp opens a draft only; no automatic messages or payment requests are sent.
            </div>
          )}
        </div>

        {/* Orders Table */}
        <div className="bg-white rounded-2xl border border-stone-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF7F0] border-b border-stone-200 text-stone-600 font-bold uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-4">Order Number</th>
                  <th className="py-3.5 px-4">Customer</th>
                  <th className="py-3.5 px-4">Destination</th>
                  <th className="py-3.5 px-4">Items / Qty</th>
                  <th className="py-3.5 px-4">Total (₹)</th>
                  <th className="py-3.5 px-4">Payment Status</th>
                  <th className="py-3.5 px-4">Order Status</th>
                  <th className="py-3.5 px-4">Courier / AWB</th>
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {loading ? (
                  Array.from({ length: 5 }).map((_, idx) => (
                    <tr key={`skeleton-${idx}`} className="animate-pulse">
                      <td colSpan={10} className="py-3.5 px-4">
                        <div className="h-4 bg-stone-200/70 rounded-md w-full" />
                      </td>
                    </tr>
                  ))
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-stone-500">
                      No orders found matching this filter criteria.
                    </td>
                  </tr>
                ) : (
                  orders.map((ord) => {
                    const shipment = ord.shipments?.[0] || null;
                    const followUp = checkoutFollowUpUrl(ord);
                    return (
                      <tr key={ord.id} className="hover:bg-amber-50/40 transition">
                        <td className="py-3 px-4 font-mono font-bold text-amber-900">
                          <Link href={`/admin/orders/${ord.id}`} className="hover:underline">
                            {ord.orderNumber}
                          </Link>
                          {ord.referralCode && (
                            <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded block mt-0.5 font-sans font-semibold">
                              Code: {ord.referralCode}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <strong className="block text-stone-900">{ord.customer?.name}</strong>
                          <span className="text-stone-500 font-mono text-[11px]">{ord.customer?.mobile}</span>
                        </td>
                        <td className="py-3 px-4">
                          <span className="block text-stone-800">{ord.shippingAddress?.city}, {ord.shippingAddress?.state}</span>
                          <span className="text-[11px] font-mono text-stone-500">{ord.shippingAddress?.pincode}</span>
                        </td>
                        <td className="py-3 px-4">
                          {ord.items?.map((it: any, i: number) => (
                            <div key={i} className="text-[11px] text-stone-700">
                              {it.quantity}x {it.productNameSnapshot} ({it.weightVariant})
                            </div>
                          ))}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-stone-900">
                          ₹{ord.total}
                        </td>
                        <td className="py-3 px-4">
                          {getPaymentStatusBadge(ord.paymentStatus, ord)}
                        </td>
                        <td className="py-3 px-4">
                          {getOrderStatusBadge(ord.orderStatus)}
                        </td>
                        <td className="py-3 px-4 text-[11px]">
                          {shipment?.trackingNumber ? (
                            <div>
                              <span className="font-semibold text-stone-800 block">{shipment.courierProvider}</span>
                              <span className="font-mono text-amber-900">{shipment.trackingNumber}</span>
                            </div>
                          ) : (
                            <span className="text-stone-400 italic">Not assigned</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-stone-500 text-[11px]">
                          {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/admin/orders/${ord.id}`}
                              className="inline-flex items-center gap-1 bg-stone-100 hover:bg-amber-100 text-stone-700 hover:text-amber-900 px-2.5 py-1.5 rounded-lg font-bold text-xs transition"
                            >
                              <span>{followUp ? 'Review' : 'Fulfill'}</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                            {followUp && <a href={followUp} target="_blank" rel="noopener noreferrer"
                              className="inline-flex items-center whitespace-nowrap rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                              title="Open a payment-support draft; verify the payment before sending">WhatsApp draft</a>}
                            <button
                              type="button"
                              onClick={() => setLabelOrder({ id: ord.id, orderNumber: ord.orderNumber })}
                              className="inline-flex items-center justify-center rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-800 transition hover:bg-amber-100 hover:text-amber-950"
                              title={`Generate Shipping Label for ${ord.orderNumber}`}
                              aria-label={`Generate Shipping Label for ${ord.orderNumber}`}
                            >
                              <Tag className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteOrder(ord)}
                              disabled={deletingOrderId === ord.id}
                              className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 transition hover:bg-rose-100 hover:text-rose-900 disabled:cursor-not-allowed disabled:opacity-60"
                              title={`Delete order ${ord.orderNumber}`}
                              aria-label={`Delete order ${ord.orderNumber}`}
                            >
                              <Trash2 className={`h-3.5 w-3.5 ${deletingOrderId === ord.id ? 'animate-pulse' : ''}`} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {pagination.totalPages > 1 && (
            <div className="bg-[#FAF7F0] px-4 py-3 border-t border-stone-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
              <span className="text-stone-500">
                Showing page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong> ({pagination.totalCount} total orders)
              </span>

              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="bg-white hover:bg-stone-100 disabled:opacity-40 text-stone-700 px-3 py-1.5 rounded-lg border border-stone-300 font-bold flex items-center gap-1 transition"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Previous</span>
                </button>

                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {
                    const pageNum = i + 1;
                    return (
                      <button
                        key={pageNum}
                        onClick={() => setPage(pageNum)}
                        className={`w-7 h-7 rounded-lg font-bold text-xs transition ${
                          page === pageNum
                            ? 'bg-amber-500 text-amber-950 shadow-sm'
                            : 'bg-white hover:bg-stone-100 text-stone-700 border border-stone-300'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>

                <button
                  disabled={page >= pagination.totalPages || loading}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  className="bg-white hover:bg-stone-100 disabled:opacity-40 text-stone-700 px-3 py-1.5 rounded-lg border border-stone-300 font-bold flex items-center gap-1 transition"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      <AdminQrScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
      />

      {labelOrder && (
        <ShippingLabelModal
          isOpen={Boolean(labelOrder)}
          orderId={labelOrder.id}
          orderNumber={labelOrder.orderNumber}
          onClose={() => setLabelOrder(null)}
          showOpenOrderLink
        />
      )}
    </div>
  );
}

