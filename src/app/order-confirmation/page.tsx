'use client';

import React, { Suspense, useEffect, useState, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import CustomerNotificationBanner from '@/components/CustomerNotificationBanner';
import GoogleCustomerReviewOptIn from '@/components/GoogleCustomerReviewOptIn';
import { reportConfirmedPurchase } from '@/lib/purchase-analytics-client';
import {
  CheckCircle2,
  Download,
  Printer,
  Package,
  Truck,
  ShieldCheck,
  Home,
  Phone,
  Sparkles,
  ArrowDown,
  Clock,
  CreditCard,
  FileText,
  BadgePercent,
  Check,
  MapPin,
  Mail,
  User,
  Loader2,
} from 'lucide-react';

interface OrderItem {
  id: string;
  productId?: string;
  productName: string;
  weightVariant: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

interface OrderData {
  id: string;
  orderNumber: string;
  createdAt: string;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  subtotal: number;
  shippingFee: number;
  discount: number;
  couponCode?: string | null;
  total: number;
  currency: string;
  customer: {
    name: string;
    email: string;
    mobile: string;
  };
  shippingAddress: {
    addressLine1: string;
    area?: string | null;
    city: string;
    state: string;
    pincode: string;
    landmark?: string | null;
  };
  items: OrderItem[];
  advanceAmount?: number | null;
  advancePaidAmount?: number | null;
  codRemainingAmount?: number | null;
  codBalanceCollectedAt?: string | null;
  payment?: {
    provider: string;
    paymentId: string;
    status: string;
    amount: number;
    paidAt: string;
  } | null;
  shipment?: {
    courier: string;
    trackingNumber: string;
    status: string;
  } | null;
}

function ConfirmationContent() {
  const searchParams = useSearchParams();
  const orderNumber =
    searchParams.get('orderNumber') ||
    searchParams.get('order') ||
    searchParams.get('order_id') ||
    '';
  const orderToken = searchParams.get('token') || '';
  const completedAttemptHint = searchParams.get('attempted') === '1';
  const tokenQuery = orderToken ? `&token=${encodeURIComponent(orderToken)}` : '';
  const [order, setOrder] = useState<OrderData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPendingVerification, setIsPendingVerification] = useState<boolean>(Boolean(orderNumber));
  const [pendingPollCount, setPendingPollCount] = useState<number>(0);
  const [resumablePayment, setResumablePayment] = useState<{ amount: number; currency: string } | null>(null);
  const [resuming, setResuming] = useState(false);
  const [resumeError, setResumeError] = useState('');
  const [resumeStatusCheckReady, setResumeStatusCheckReady] = useState(false);
  const resumeLaunchRef = useRef<object | null>(null);
  const resumeCleanupRef = useRef<(() => void) | null>(null);
  const resumeCheckRef = useRef<(() => Promise<void>) | null>(null);
  const isResumingRef = useRef(false);
  const invoiceRef = useRef<HTMLDivElement>(null);
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isVerifyingRef = useRef<boolean>(false);
  // UX-only grace period: the SDK may report completion before Cashfree's
  // order/payments API reflects the attempt. Never use this as proof of payment.
  const settlementGraceRef = useRef(0);

  const redirectBackToCheckout = (status: 'cancelled' | 'failed') => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem('kamadhenu_pending_order');
      localStorage.removeItem('kamadhenu_pending_order_time');
    } catch {}
    const params = new URLSearchParams();
    params.set('checkoutStatus', status);
    if (orderNumber) params.set('orderNumber', orderNumber);
    if (orderToken) params.set('token', orderToken);
    window.location.replace(`/?${params.toString()}`);
  };

  const verifyAndLoadInvoice = async (isBackgroundPoll = false) => {
    if (isVerifyingRef.current || isResumingRef.current) return;
    setResumablePayment(null);
    isVerifyingRef.current = true;
    if (!isBackgroundPoll) {
      setLoading(true);
    }

    try {

    // 1. Instant Direct Load: Fetch official invoice directly from DB (instant ~40ms if already confirmed)
    try {
      const fastRes = await fetch(`/api/orders/invoice?orderNumber=${encodeURIComponent(orderNumber)}${tokenQuery}`, {
        headers: { 'Cache-Control': 'no-cache' },
        signal: AbortSignal.timeout(10000),
      });
      const fastData = await fastRes.json();
      if (fastRes.ok && fastData.success && fastData.order && ['PAID', 'COD_ADVANCE_PAID', 'COD_BALANCE_PENDING', 'FULLY_PAID'].includes(fastData.order.paymentStatus)) {
        setOrder(fastData.order);
        setIsPendingVerification(false);
        setLoading(false);

        if (typeof window !== 'undefined') {
          try {
            if (fastData.order.customer?.mobile) {
              localStorage.setItem('kamadhenu_customer_mobile', fastData.order.customer.mobile);
            }
            if (fastData.order.orderNumber) {
              localStorage.setItem('kamadhenu_last_order', fastData.order.orderNumber);
            }
            localStorage.removeItem('kamadhenu_pending_order');
            localStorage.removeItem('kamadhenu_pending_order_time');
            localStorage.removeItem('kamadhenu_checkout_draft');
          } catch (e) {}
        }

        // Fire verify in background to ensure customer session cookie is attached
        fetch('/api/checkout/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderNumber, token: orderToken || undefined }),
        }).catch(() => {});
        return;
      }
    } catch (e) {
      // Fallback to active verification
    }

    // 2. Active server-side verification against Cashfree API
    try {
      const verifyRes = await fetch('/api/checkout/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNumber, token: orderToken || undefined }),
        signal: AbortSignal.timeout(15000),
      });
      const verifyData = await verifyRes.json();

      if (verifyRes.status === 200 && verifyData.success && verifyData.order && ['PAID', 'COD_ADVANCE_PAID', 'COD_BALANCE_PENDING', 'FULLY_PAID'].includes(verifyData.order.paymentStatus)) {
        setOrder(verifyData.order);
        setIsPendingVerification(false);
        setLoading(false);
        if (typeof window !== 'undefined') {
          try {
            if (verifyData.order.customer?.mobile) {
              localStorage.setItem('kamadhenu_customer_mobile', verifyData.order.customer.mobile);
            }
            if (verifyData.order.orderNumber) {
              localStorage.setItem('kamadhenu_last_order', verifyData.order.orderNumber);
            }
            localStorage.removeItem('kamadhenu_pending_order');
            localStorage.removeItem('kamadhenu_pending_order_time');
            localStorage.removeItem('kamadhenu_checkout_draft');
          } catch (e) {}
        }
        return;
      }

      if (verifyRes.status === 200 && verifyData.cancelled === true && verifyData.status === 'CANCELLED') {
        redirectBackToCheckout('cancelled');
        return;
      }

      if (verifyRes.status === 200 && verifyData.failed === true && verifyData.status === 'FAILED') {
        redirectBackToCheckout('failed');
        return;
      }

      if (verifyRes.status === 202 && verifyData.status === 'NOT_STARTED' && verifyData.canResume === true &&
          typeof verifyData.amount === 'number' && verifyData.amount > 0 && verifyData.currency === 'INR') {
        if (Date.now() < settlementGraceRef.current) {
          // The provider just returned a completion event. Keep reconciling
          // instead of immediately inviting the customer to pay again.
          setIsPendingVerification(true);
          setLoading(false);
          return;
        }
        setResumablePayment({ amount: verifyData.amount, currency: verifyData.currency });
        setIsPendingVerification(false);
        setLoading(false);
        return;
      }

      if (verifyRes.status === 202 || verifyData.pending || verifyData.status === 'PENDING') {
        setIsPendingVerification(true);
        setLoading(false);
        return;
      }
    } catch (e) {
      console.warn('Verify call on confirmation page:', e);
    }

    setIsPendingVerification(true);
    setLoading(false);
    } finally {
      isVerifyingRef.current = false;
    }
  };

  const resumeExistingPayment = async () => {
    if (!resumablePayment || isResumingRef.current || isVerifyingRef.current) return;
    const launch = {};
    resumeLaunchRef.current = launch;
    isResumingRef.current = true;
    setResuming(true);
    setResumeStatusCheckReady(false);
    setResumeError('');
    const isCurrentResume = () => resumeLaunchRef.current === launch && isResumingRef.current;
    const finishResume = async () => {
      if (!isCurrentResume()) return;
      resumeCleanupRef.current?.();
      resumeCleanupRef.current = null;
      resumeCheckRef.current = null;
      resumeLaunchRef.current = null;
      isResumingRef.current = false;
      setResuming(false);
      setResumeStatusCheckReady(false);
      setPendingPollCount(0);
      await verifyAndLoadInvoice();
    };
    try {
      const response = await fetch('/api/checkout/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNumber, token: orderToken || undefined, resumeExisting: true }),
        signal: AbortSignal.timeout(25000),
      });
      const data = await response.json();
      if (!isCurrentResume()) return;
      if (response.status !== 200 || data.status !== 'NOT_STARTED' || data.canResume !== true ||
          typeof data.paymentSessionId !== 'string' || !data.paymentSessionId ||
          data.orderNumber !== orderNumber || data.amount !== resumablePayment.amount ||
          data.currency !== resumablePayment.currency) {
        // Payment may have been made after the last check. Do not reopen checkout;
        // fetch current authoritative status instead.
        await finishResume();
        return;
      }
      type CashfreeCheckout = { checkout: (options: { paymentSessionId: string; redirectTarget: '_modal' }) => Promise<{ error?: unknown; redirect?: boolean; paymentDetails?: unknown } | undefined> };
      const paymentWindow = window as Window & { Cashfree?: (options: { mode: string }) => CashfreeCheckout };
      if (!paymentWindow.Cashfree) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
          script.async = true;
          const timeout = window.setTimeout(() => { script.remove(); reject(new Error('Cashfree could not load')); }, 12000);
          script.onload = () => { window.clearTimeout(timeout); resolve(); };
          script.onerror = () => { window.clearTimeout(timeout); script.remove(); reject(new Error('Cashfree could not load')); };
          document.head.appendChild(script);
        });
      }
      if (!isCurrentResume()) return;
      if (!paymentWindow.Cashfree || !['production', 'sandbox'].includes(data.environment)) throw new Error('Payment gateway unavailable');

      // Keep the original payment session and merchant confirmation page alive.
      // Watch committed settlement before invoking the SDK: a lost callback or
      // a UPI app return must not require a manual page refresh.
      let stopped = false;
      let running = false;
      let remaining = 36;
      let timer: number | null = null;
      const clearTimer = () => {
        if (timer !== null) window.clearTimeout(timer);
        timer = null;
      };
      const schedule = (delay = 6000) => {
        if (stopped || running || timer !== null || !isCurrentResume() || remaining <= 0 ||
            document.visibilityState === 'hidden') return;
        timer = window.setTimeout(checkConfirmed, delay);
      };
      const checkConfirmed = async () => {
        timer = null;
        if (stopped || running || !isCurrentResume() || remaining <= 0 ||
            document.visibilityState === 'hidden') return;
        remaining--;
        running = true;
        try {
          const invoice = await fetch(`/api/orders/invoice?orderNumber=${encodeURIComponent(orderNumber)}${tokenQuery}`, {
            cache: 'no-store',
            signal: AbortSignal.timeout(10000),
          });
          if (invoice.ok) {
            const result = await invoice.json();
            if (!stopped && isCurrentResume() && result.success &&
                result.order?.orderNumber === orderNumber &&
                ['PAID', 'COD_ADVANCE_PAID', 'COD_BALANCE_PENDING', 'FULLY_PAID'].includes(result.order.paymentStatus)) {
              await finishResume();
              return;
            }
          }
        } catch {
          // Read-only observer: a network failure/unsettled order is not failure.
        } finally {
          running = false;
          schedule();
        }
      };
      const visibility = () => {
        clearTimer();
        if (document.visibilityState === 'visible') schedule(0);
      };
      const pageshow = (event: PageTransitionEvent) => {
        if (event.persisted && isCurrentResume()) void finishResume();
      };
      document.addEventListener('visibilitychange', visibility);
      window.addEventListener('pageshow', pageshow);
      const readyTimer = window.setTimeout(() => {
        if (isCurrentResume()) setResumeStatusCheckReady(true);
      }, 15000);
      resumeCleanupRef.current = () => {
        stopped = true;
        clearTimer();
        window.clearTimeout(readyTimer);
        document.removeEventListener('visibilitychange', visibility);
        window.removeEventListener('pageshow', pageshow);
      };
      resumeCheckRef.current = finishResume;
      schedule();
      const result = await paymentWindow.Cashfree({ mode: data.environment }).checkout({
        paymentSessionId: data.paymentSessionId,
        redirectTarget: '_modal',
      });
      if (!isCurrentResume()) return;
      if (result?.redirect || (!result?.paymentDetails && !result?.error)) {
        // Redirect/ambiguous callback: do not unlock repayment or interrupt UPI.
        // The registered return URL and the settlement observer remain armed.
        return;
      }
      // Explicit completion/close: verify, regardless of the reported result.
      if (result?.paymentDetails) settlementGraceRef.current = Date.now() + 30000;
      await finishResume();
    } catch {
      if (!isCurrentResume()) return;
      setResumeError('Cashfree could not open right now. Check your payment status before trying again.');
      await finishResume();
    }
  };

  useEffect(() => {
    if (!orderNumber) {
      setLoading(false);
      return;
    }
    settlementGraceRef.current = completedAttemptHint ? Date.now() + 30000 : 0;
    setResuming(false);
    setResumeStatusCheckReady(false);
    verifyAndLoadInvoice(false);

    return () => {
      resumeCleanupRef.current?.();
      resumeCleanupRef.current = null;
      resumeLaunchRef.current = null;
      resumeCheckRef.current = null;
      isResumingRef.current = false;
      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [orderNumber]);

  // Poll whenever server confirmation is unresolved.
  useEffect(() => {
    if (!isPendingVerification || order || !orderNumber || pendingPollCount >= 20) {
      return;
    }

    pollTimerRef.current = setTimeout(async () => {
      setPendingPollCount((c) => c + 1);
      await verifyAndLoadInvoice(true);
    }, 3000);

    return () => {
      if (pollTimerRef.current) {
        clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [isPendingVerification, order, orderNumber, pendingPollCount]);

  const isConfirmedPaid = order && (
    order.paymentStatus === 'PAID' ||
    order.paymentStatus === 'COD_ADVANCE_PAID' ||
    order.paymentStatus === 'COD_BALANCE_PENDING' ||
    order.paymentStatus === 'FULLY_PAID'
  );

  // Report only a verified, fully paid order via a same-origin server endpoint.
  // The Google script remains disabled on this private confirmation page.
  useEffect(() => {
    if (order && ['PAID', 'FULLY_PAID'].includes(order.paymentStatus)) {
      void reportConfirmedPurchase(order.orderNumber, orderToken);
    }
  }, [order, orderToken]);

  // Clear cart ONLY when order is confirmed as PAID
  useEffect(() => {
    if (isConfirmedPaid && typeof window !== 'undefined') {
      try {
        const basket = JSON.parse(localStorage.getItem('kamadhenu_cart') || '[]');
        const bought = order?.items || [];
        const basketKeys = Array.isArray(basket) ? basket.map((i: { id: string; size: string; qty: number }) => `${i.id}:${i.size}:${Number(i.qty)}`).sort() : [];
        const boughtKeys = bought.map(i => `${i.productId}:${i.weightVariant}:${Number(i.quantity)}`).sort();
        if (bought.length && bought.every(i => i.productId) && JSON.stringify(basketKeys) === JSON.stringify(boughtKeys)) {
          localStorage.removeItem('kamadhenu_cart');
          localStorage.removeItem('cart');
          localStorage.removeItem('currentCoupon');
        }
        if (order?.customer?.mobile) {
          localStorage.setItem('kamadhenu_customer_mobile', order.customer.mobile);
        }
        if (order?.orderNumber) {
          localStorage.setItem('kamadhenu_last_order', order.orderNumber);
        }
      } catch (e) {}
    }
  }, [isConfirmedPaid, order]);

  // Smooth scroll down to invoice
  const scrollToInvoice = () => {
    if (invoiceRef.current) {
      invoiceRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);

  // Print / Direct PDF download handler across Mobile and Desktop
  const handleDownloadInvoice = async () => {
    const invoiceEl = document.getElementById('official-invoice');
    if (!invoiceEl) {
      window.print();
      return;
    }

    setDownloadingPdf(true);

    try {
      if (typeof window !== 'undefined' && !(window as any).html2pdf) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load html2pdf'));
          document.head.appendChild(script);
        });
      }

      if ((window as any).html2pdf) {
        const opt = {
          margin: [8, 8, 8, 8],
          filename: `Kamadhenu-Invoice-${displayOrderNum}.pdf`,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2, useCORS: true, logging: false, backgroundColor: '#ffffff', scrollY: 0 },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        };

        await (window as any).html2pdf().set(opt).from(invoiceEl).save();
      } else {
        window.print();
      }
    } catch (e) {
      console.warn('html2pdf failed or blocked, falling back to window.print()', e);
      window.print();
    } finally {
      setDownloadingPdf(false);
    }
  };

  const formattedDate = order?.createdAt
    ? new Date(order.createdAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

  const displayOrderNum = order?.orderNumber || orderNumber || 'KHF-CONFIRMED';
  const displayTotal = order ? order.total : 0;
  const displaySubtotal = order ? order.subtotal : displayTotal;
  const displayShipping = order ? order.shippingFee : 0;
  const displayDiscount = order ? order.discount : 0;
  const isCodOrder = (order?.paymentMethod || '').toUpperCase() === 'COD';
  const advancePaid = order?.advancePaidAmount ?? (isCodOrder ? (order?.advanceAmount ?? Math.ceil(displayTotal * 0.5)) : displayTotal);
  const codRemaining = order?.codRemainingAmount ?? (isCodOrder ? Math.max(0, displayTotal - advancePaid) : 0);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-14 h-14 border-4 border-amber-300 border-t-amber-600 rounded-full animate-spin mb-5"></div>
        <h2 className="text-xl sm:text-2xl font-serif font-bold text-amber-950 mb-2">Verifying Payment Confirmation...</h2>
        <p className="text-stone-600 text-sm max-w-md">
          We are checking your order with Cashfree. An order is confirmed only after payment succeeds.
        </p>
      </div>
    );
  }

  if (!isConfirmedPaid) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] text-[#2C2416] py-12 px-4 sm:px-6 flex items-center justify-center">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-amber-200/80 shadow-xl shadow-amber-900/5 text-center space-y-6">
          <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto text-2xl">
            ⏳
          </div>
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-3 py-1 rounded-full border border-amber-200 inline-block mb-3">
              {resumablePayment ? 'Existing checkout ready' : 'Payment Verification Pending'}
            </span>
            <h2 className="text-2xl font-serif font-bold text-stone-900 mb-2">
              {resumablePayment ? 'Continue Your Payment' : 'Payment Status Awaiting Confirmation'}
            </h2>
            <p className="text-stone-600 text-xs sm:text-sm leading-relaxed">
              {resumablePayment ? 'Cashfree has not recorded a payment attempt for order ' : 'We are still checking payment status for order '}
              <strong className="font-mono text-amber-950">{orderNumber || 'reference'}</strong>.{resumablePayment && ' You can reopen its original payment session.'}
            </p>
            <p className="text-stone-500 text-xs mt-2">
              If your account was debited, do not pay again. Check your payment status or contact support with your order reference.
            </p>
          </div>
          <div className="space-y-3 pt-2">
            {resumeError && <p role="alert" className="text-sm text-red-700">{resumeError}</p>}
            {resumablePayment && (
              <button
                disabled={resuming}
                onClick={resumeExistingPayment}
                className="w-full py-3 px-4 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold text-sm rounded-xl transition"
              >
                {resuming ? 'Opening Cashfree...' : `Continue existing payment · ₹${resumablePayment.amount.toFixed(2)}`}
              </button>
            )}
            <button
              disabled={resuming && !resumeStatusCheckReady}
              onClick={() => {
                if (isResumingRef.current) {
                  void resumeCheckRef.current?.();
                  return;
                }
                setPendingPollCount(0);
                void verifyAndLoadInvoice();
              }}
              className="w-full py-3 px-4 bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm rounded-xl transition shadow-md shadow-amber-600/20 cursor-pointer"
            >
              Check Payment Status Again
            </button>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                window.location.href = '/';
              }}
              className="block w-full py-3 px-4 bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold text-sm rounded-xl transition cursor-pointer"
            >
              Return to Store (Do not repay if debited)
            </a>
          </div>
          <p className="text-[11px] text-stone-400">
            Need instant help? WhatsApp support: <strong>+91 9980114675</strong>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#2C2416] py-8 sm:py-16 px-4 sm:px-6 lg:px-8 relative overflow-hidden print:p-0 print:bg-white">
      {order && <GoogleCustomerReviewOptIn orderNumber={order.orderNumber} />}
      {/* Print Specific CSS to isolate the Tax Invoice on clean A4 page */}
      <style jsx global>{`
        @keyframes confettiFall {
          0% { transform: translateY(-100px) rotate(0deg); opacity: 1; }
          100% { transform: translateY(800px) rotate(720deg); opacity: 0; }
        }
        @keyframes pulseGlow {
          0%, 100% { transform: scale(1); opacity: 0.6; }
          50% { transform: scale(1.08); opacity: 1; }
        }
        @keyframes floatSlow {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }
        .confetti-particle {
          position: absolute;
          width: 8px;
          height: 14px;
          border-radius: 2px;
          animation: confettiFall 4s linear infinite;
          z-index: 1;
          pointer-events: none;
        }
        @media print {
          *, *::before, *::after {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color-adjust: exact !important;
          }
          html, body {
            background: #ffffff !important;
            color: #1a202c !important;
            padding: 0 !important;
            margin: 0 !important;
            width: 100% !important;
          }
          .no-print,
          header,
          footer,
          nav,
          .confetti-particle,
          .non-print-section {
            display: none !important;
          }
          .print-only-invoice {
            display: block !important;
            box-shadow: none !important;
            border: 2px solid #d8a64f !important;
            border-radius: 16px !important;
            width: 100% !important;
            max-width: 800px !important;
            margin: 0 auto !important;
            padding: 24px !important;
            background: #ffffff !important;
            page-break-after: avoid !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Decorative Golden Celebration Confetti Elements */}
      <div className="no-print pointer-events-none" aria-hidden="true">
        <div className="confetti-particle bg-amber-400 left-[10%]" style={{ animationDelay: '0.2s' }}></div>
        <div className="confetti-particle bg-yellow-500 left-[25%]" style={{ animationDelay: '1.2s' }}></div>
        <div className="confetti-particle bg-emerald-400 left-[40%]" style={{ animationDelay: '0.7s' }}></div>
        <div className="confetti-particle bg-amber-300 left-[58%]" style={{ animationDelay: '1.8s' }}></div>
        <div className="confetti-particle bg-yellow-600 left-[75%]" style={{ animationDelay: '0.4s' }}></div>
        <div className="confetti-particle bg-amber-500 left-[90%]" style={{ animationDelay: '1.5s' }}></div>
      </div>

      <div className="max-w-3xl mx-auto space-y-8 relative z-10">
        
        {/* ==============================================================
             TOP LEVEL ANIMATED SUCCESS CELEBRATION HERO CARD
             ============================================================== */}
        <div className="non-print-section bg-white rounded-3xl p-6 sm:p-10 shadow-2xl shadow-amber-900/10 border border-amber-200/70 relative overflow-hidden text-center">
          {/* Top Gold Foil Gradient Ribbon */}
          <div className="absolute top-0 left-0 right-0 h-2.5 bg-gradient-to-r from-amber-400 via-yellow-500 to-amber-600"></div>

          {/* Animated Glowing Success Badge with Rings */}
          <div className="relative w-24 h-24 mx-auto mb-6 flex items-center justify-center">
            <div className="absolute inset-0 rounded-full bg-emerald-400/20 animate-ping"></div>
            <div className="absolute -inset-2 rounded-full bg-gradient-to-tr from-amber-400/30 to-emerald-400/20 blur-md" style={{ animation: 'pulseGlow 2.5s infinite ease-in-out' }}></div>
            <div className="w-20 h-20 rounded-full bg-gradient-to-b from-emerald-500 to-emerald-600 shadow-xl shadow-emerald-500/30 flex items-center justify-center text-white relative z-10">
              <CheckCircle2 className="w-11 h-11" strokeWidth={2.5} />
            </div>
          </div>

          {/* Headline & Verification Badge */}
          <div className="inline-flex items-center gap-2 bg-gradient-to-r from-amber-50 to-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-bold tracking-wide uppercase px-4 py-1.5 rounded-full mb-3 shadow-sm">
            <Sparkles className="w-4 h-4 text-amber-600" />
            <span>
              {isCodOrder
                ? order?.paymentStatus === 'FULLY_PAID'
                  ? '50% Advance + 50% After Dispatch • Fully Paid'
                  : '50% Advance + 50% After Dispatch • Advance Received'
                : 'Payment Verified • Order Placed Successfully'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-serif font-bold text-[#1C170E] mb-3">
            Thank you for ordering, {order?.customer?.name || 'Valued Customer'}!
          </h1>
          <p className="text-stone-600 text-sm sm:text-base max-w-xl mx-auto leading-relaxed">
            {isCodOrder
              ? order?.paymentStatus === 'FULLY_PAID'
                ? `Your full order payment of ₹${displayTotal} (50% Cashfree advance + 50% direct UPI balance) has been verified.`
                : `Your 50% advance payment of ₹${advancePaid} has been verified and confirmed. Once we dispatch your order and share tracking details, please pay the remaining ₹${codRemaining} directly to Kamadhenu Honey Farms via UPI. Do not pay the courier delivery person.`
              : 'Your payment has been captured and confirmed. Our apiary team in Thavarekere, Bangalore has received your order and is preparing your pure honey for cushioned dispatch.'}
          </p>

          {/* Order Quick Details Pill Bar */}
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#FAF7F0] rounded-2xl p-4 border border-amber-200/80 text-left">
            <div className="p-2 border-b sm:border-b-0 sm:border-r border-amber-200/60">
              <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider block">Order Reference</span>
              <span className="text-base sm:text-lg font-mono font-bold text-amber-900 break-all">{displayOrderNum}</span>
            </div>
            <div className="p-2 border-b sm:border-b-0 sm:border-r border-amber-200/60">
              <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider block">
                {isCodOrder ? '50% Advance Paid Online' : 'Total Amount Paid'}
              </span>
              <span className="text-base sm:text-lg font-bold text-emerald-800">
                ₹{isCodOrder ? advancePaid : displayTotal}{' '}
                <span className="text-xs font-normal text-stone-500">
                  {isCodOrder ? `(Total ₹${displayTotal})` : '(All Taxes Incl.)'}
                </span>
              </span>
            </div>
            <div className="p-2">
              <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wider block">
                {isCodOrder ? 'Balance After Dispatch' : 'Payment Status'}
              </span>
              {isCodOrder ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900 bg-amber-100/90 px-2 py-0.5 rounded-md mt-0.5">
                  <CreditCard className="w-3.5 h-3.5 text-amber-700" />
                  <span>
                    {order?.paymentStatus === 'FULLY_PAID'
                      ? '₹0 (Paid via UPI)'
                      : `₹${codRemaining} via UPI (Do not pay courier)`}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-md mt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>100% Secured</span>
                </span>
              )}
            </div>
          </div>

          {/* Order Live Journey Stepper */}
          <div className="mt-8 pt-6 border-t border-amber-100 text-left">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-900 block mb-4">
              Live Order Fulfillment Journey
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Step 1 */}
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-2">
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center text-xs font-bold">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-[10px] font-bold text-emerald-700 uppercase">Step 1</span>
                </div>
                <span className="text-xs font-bold text-emerald-950">
                  {isCodOrder ? '50% Advance Paid' : 'Payment Verified'}
                </span>
                <span className="text-[11px] text-emerald-700">
                  {isCodOrder ? `₹${advancePaid} advance captured` : 'Bank captured'}
                </span>
              </div>

              {/* Step 2 */}
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex flex-col justify-between shadow-sm shadow-amber-200/50 relative overflow-hidden">
                <div className="absolute top-0 right-0 w-2 h-2 rounded-full bg-amber-500 animate-ping"></div>
                <div className="flex items-center justify-between mb-2">
                  <span className="w-6 h-6 rounded-full bg-amber-500 text-white flex items-center justify-center text-xs font-bold">
                    2
                  </span>
                  <span className="text-[10px] font-bold text-amber-800 uppercase">In Progress</span>
                </div>
                <span className="text-xs font-bold text-amber-950">Order Processing</span>
                <span className="text-[11px] text-amber-800">Apiary packaging</span>
              </div>

              {/* Step 3 */}
              <div className="bg-stone-50 border border-stone-200/80 rounded-xl p-3 flex flex-col justify-between opacity-70">
                <div className="flex items-center justify-between mb-2">
                  <span className="w-6 h-6 rounded-full bg-stone-200 text-stone-600 flex items-center justify-center text-xs font-bold">
                    3
                  </span>
                  <span className="text-[10px] font-bold text-stone-500 uppercase">Upcoming</span>
                </div>
                <span className="text-xs font-bold text-stone-800">Glass Cushioning</span>
                <span className="text-[11px] text-stone-500">Shockproof pack</span>
              </div>

              {/* Step 4 */}
              <div className="bg-stone-50 border border-stone-200/80 rounded-xl p-3 flex flex-col justify-between opacity-70">
                <div className="flex items-center justify-between mb-2">
                  <span className="w-6 h-6 rounded-full bg-stone-200 text-stone-600 flex items-center justify-center text-xs font-bold">
                    4
                  </span>
                  <span className="text-[10px] font-bold text-stone-500 uppercase">Upcoming</span>
                </div>
                <span className="text-xs font-bold text-stone-800">
                  {isCodOrder ? 'Delivery & Balance' : 'Courier Dispatch'}
                </span>
                <span className="text-[11px] text-stone-500">
                  {isCodOrder ? `Pay ₹${codRemaining} on arrival` : 'AWB Tracking SMS'}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Action Navigation Bar */}
          <div className="mt-8 grid grid-cols-1 sm:flex sm:flex-wrap gap-3 justify-center items-stretch sm:items-center">
            {/* 1-Tap WhatsApp Order Notification */}
            <a
              href={`https://wa.me/919980114675?text=${encodeURIComponent(
                `Hi Kamadhenu Honey Farms, I have placed an order!\n\n` +
                `*Order Number:* ${displayOrderNum}\n` +
                `*Customer:* ${order?.customer?.name || 'Customer'} (+91 ${order?.customer?.mobile || ''})\n` +
                `*Items:* ${order?.items?.map(it => `${it.productName} (${it.weightVariant}) x${it.quantity}`).join(', ') || 'Pure Raw Honey'}\n` +
                `*Amount:* ₹${displayTotal} (${isCodOrder ? `₹${advancePaid} Advance Paid, ₹${codRemaining} COD Balance` : 'Paid Online'})\n` +
                `*Delivery Address:* ${order?.shippingAddress ? `${order.shippingAddress.addressLine1}, ${order.shippingAddress.city} - ${order.shippingAddress.pincode}` : ''}\n\n` +
                `Please confirm dispatch and send live tracking details. Thank you! 🍯`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto justify-center min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-6 rounded-xl flex items-center gap-2 shadow-lg shadow-emerald-600/25 transition active:scale-[0.98] text-sm"
            >
              <svg fill="currentColor" viewBox="0 0 24 24" className="w-4 h-4 shrink-0">
                <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946C.06 5.348 5.397.01 12.008.01c3.202.001 6.212 1.244 8.477 3.513 2.266 2.268 3.507 5.28 3.505 8.484-.004 6.657-5.34 11.997-11.953 11.997-2.005-.001-3.973-.501-5.734-1.453L0 24zm6.59-4.846c1.6.95 3.188 1.449 4.825 1.451 5.436 0 9.86-4.37 9.864-9.799.002-2.623-1.023-5.09-2.885-6.956C16.63 2.029 14.162.999 11.536.999c-5.438 0-9.863 4.372-9.867 9.802-.001 1.767.487 3.491 1.415 5.011L2.091 22.09l6.556-1.714z" />
              </svg>
              <span>Send Order to WhatsApp</span>
            </a>

            <button
              onClick={scrollToInvoice}
              className="w-full sm:w-auto justify-center min-h-[44px] bg-amber-600 hover:bg-amber-500 text-white font-bold py-3 px-6 rounded-xl flex items-center gap-2 shadow-lg shadow-amber-600/25 transition active:scale-[0.98] text-sm"
            >
              <FileText className="w-4 h-4" />
              <span>Scroll to Official Invoice</span>
              <ArrowDown className="w-4 h-4 animate-bounce" />
            </button>

            <button
              onClick={handleDownloadInvoice}
              disabled={downloadingPdf}
              className="w-full sm:w-auto justify-center min-h-[44px] bg-stone-900 hover:bg-stone-800 disabled:opacity-75 text-white font-bold py-3 px-6 rounded-xl flex items-center gap-2 shadow-md transition active:scale-[0.98] text-sm cursor-pointer"
            >
              {downloadingPdf ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                  <span>Generating Invoice PDF...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>Download Invoice PDF</span>
                </>
              )}
            </button>

            <button
              onClick={() => window.print()}
              className="w-full sm:w-auto justify-center min-h-[44px] bg-stone-200/80 hover:bg-stone-300 text-stone-900 font-bold py-3 px-5 rounded-xl flex items-center gap-2 shadow-sm transition active:scale-[0.98] text-sm cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Bill</span>
            </button>

            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                window.location.href = '/';
              }}
              className="w-full sm:w-auto justify-center min-h-[44px] bg-stone-100 hover:bg-stone-200 text-stone-800 font-semibold py-3 px-6 rounded-xl flex items-center gap-2 transition active:scale-[0.98] text-sm cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>Return to Store</span>
            </a>
          </div>
        </div>

        {/* Live Delivery Push Notification Permission Banner */}
        <CustomerNotificationBanner orderNumber={displayOrderNum} />

        {/* ==============================================================
             OFFICIAL SCROLLING TAX INVOICE & RECEIPT (DOWNLOADABLE / PRINTABLE)
             ============================================================== */}
        <div
          ref={invoiceRef}
          id="official-invoice"
          className="print-only-invoice bg-white rounded-3xl p-6 sm:p-12 shadow-2xl shadow-stone-900/10 border-2 border-stone-200/90 relative text-stone-900"
        >
          {/* Top Invoice Decorative Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-8 border-b-2 border-stone-100 gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-2xl">🍯</span>
                <span className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-amber-950">
                  KAMADHENU <span className="text-amber-600">HONEY FARMS</span>
                </span>
              </div>
              <p className="text-xs text-stone-500">
                Pure Natural Honey & Apiary Delicacies • Certified Organic Sourcing
              </p>
              <p className="text-xs text-stone-500">
                Magadi Main Road, Cross, Thavarekere, Lakshmipura (Bychaguppe), Karnataka 562130
              </p>
              <p className="text-xs text-stone-500 font-mono">
                Support: contact@kamadhenuhoneyfarms.in • WhatsApp: +91 9980114675
              </p>
            </div>

            {/* Invoice Stamp Title */}
            <div className="text-left sm:text-right bg-amber-50/70 border border-amber-200 rounded-2xl p-4 sm:min-w-[200px]">
              <span className="text-xs font-bold uppercase tracking-widest text-amber-800 block">
                Tax Invoice / Official Bill
              </span>
              <span className="text-xl font-mono font-bold text-stone-900 block mt-1">
                {displayOrderNum}
              </span>
              <span className="text-xs text-stone-500 block mt-0.5">
                Date: {formattedDate}
              </span>
            </div>
          </div>

          {/* Customer & Payment Meta Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 border-b border-stone-100 text-xs sm:text-sm">
            {/* Customer Billed & Shipped To */}
            <div className="space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-400 block mb-1">
                Billed & Shipped To:
              </span>
              <div className="font-bold text-stone-900 text-base flex items-center gap-1.5">
                <User className="w-4 h-4 text-amber-700" />
                <span>{order?.customer?.name || 'Customer'}</span>
              </div>
              {order?.customer?.mobile && (
                <div className="text-stone-600 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-stone-400" />
                  <span>+91 {order.customer.mobile}</span>
                </div>
              )}
              {order?.customer?.email && (
                <div className="text-stone-600 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-stone-400" />
                  <span>{order.customer.email}</span>
                </div>
              )}
              <div className="text-stone-600 flex items-start gap-1.5 pt-1">
                <MapPin className="w-3.5 h-3.5 text-stone-400 mt-0.5 shrink-0" />
                <span>
                  {order?.shippingAddress
                    ? `${order.shippingAddress.addressLine1}${order.shippingAddress.area ? ', ' + order.shippingAddress.area : ''}, ${order.shippingAddress.city}, ${order.shippingAddress.state} - ${order.shippingAddress.pincode}`
                    : 'Delivery Address on Record'}
                  {order?.shippingAddress?.landmark ? ` (Landmark: ${order.shippingAddress.landmark})` : ''}
                </span>
              </div>
            </div>

            {/* Payment & Transaction Info */}
            <div className="space-y-2 sm:text-right flex flex-col justify-center sm:items-end">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-400 block mb-1">
                Payment Information:
              </span>
              <div className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-800 px-3 py-1.5 rounded-lg border border-emerald-200 text-xs font-bold">
                <CreditCard className="w-4 h-4 text-emerald-600" />
                <span>
                  Payment Mode:{' '}
                  {isCodOrder
                    ? '50% Advance + 50% After Dispatch (Bangalore Only)'
                    : 'Cashfree Secure Checkout (UPI/Cards/Netbanking)'}
                </span>
              </div>
              {order?.payment?.paymentId && (
                <div className="text-stone-500 font-mono text-xs">
                  Txn ID: <strong>{order.payment.paymentId}</strong>
                </div>
              )}
              <div className="text-stone-500 text-xs">
                Payment Verification:{' '}
                <strong className="text-emerald-700">
                  {isCodOrder
                    ? order?.paymentStatus === 'FULLY_PAID'
                      ? `100% FULLY PAID (₹${displayTotal})`
                      : `50% ADVANCE PAID (₹${advancePaid})`
                    : 'PAID & CAPTURED'}
                </strong>
              </div>
              {isCodOrder && order?.paymentStatus !== 'FULLY_PAID' && (
                <div className="text-amber-900 font-medium text-xs">
                  Remaining 50% Balance:{' '}
                  <strong className="text-amber-950">₹{codRemaining} via UPI after dispatch (Do not pay courier)</strong>
                </div>
              )}
            </div>
          </div>

          {/* Itemized Invoice Table */}
          <div className="py-6 border-b border-stone-100 overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b-2 border-stone-200 text-stone-500 uppercase text-[11px] tracking-wider">
                  <th className="py-3 px-2">#</th>
                  <th className="py-3 px-2">Item Description</th>
                  <th className="py-3 px-2 text-center">Variant</th>
                  <th className="py-3 px-2 text-center">Qty</th>
                  <th className="py-3 px-2 text-right">Unit Rate</th>
                  <th className="py-3 px-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {order && order.items && order.items.length > 0 ? (
                  order.items.map((item, index) => (
                    <tr key={item.id || index} className="text-stone-800">
                      <td className="py-3 px-2 font-mono text-stone-400">{index + 1}</td>
                      <td className="py-3 px-2 font-semibold text-amber-950">
                        {item.productName}
                      </td>
                      <td className="py-3 px-2 text-center">
                        <span className="bg-stone-100 text-stone-700 px-2 py-0.5 rounded text-xs font-medium">
                          {item.weightVariant}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-center font-bold text-stone-700">
                        {item.quantity}
                      </td>
                      <td className="py-3 px-2 text-right font-mono text-stone-600">
                        ₹{item.unitPrice}
                      </td>
                      <td className="py-3 px-2 text-right font-mono font-bold text-stone-900">
                        ₹{item.totalPrice}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr className="text-stone-800">
                    <td className="py-3 px-2 font-mono text-stone-400">1</td>
                    <td className="py-3 px-2 font-semibold text-amber-950">
                      Pure Raw Honey (Apiary Glass Jar)
                    </td>
                    <td className="py-3 px-2 text-center">
                      <span className="bg-stone-100 text-stone-700 px-2 py-0.5 rounded text-xs font-medium">
                        Standard
                      </span>
                    </td>
                    <td className="py-3 px-2 text-center font-bold text-stone-700">1</td>
                    <td className="py-3 px-2 text-right font-mono text-stone-600">₹{displayTotal}</td>
                    <td className="py-3 px-2 text-right font-mono font-bold text-stone-900">₹{displayTotal}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Subtotal, Shipping, Discount & Grand Total Breakdown */}
          <div className="py-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 border-b border-stone-100">
            {/* Security Guarantee & Watermark Stamp */}
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 border-2 border-emerald-600/30 rounded-xl px-4 py-2 bg-emerald-50/50 text-emerald-800">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <div className="text-left">
                  <span className="text-[11px] font-bold uppercase tracking-wider block">Official Receipt Stamp</span>
                  <span className="text-xs font-mono font-bold text-emerald-900">VERIFIED AUTHENTIC HONEY</span>
                </div>
              </div>
              <p className="text-[11px] text-stone-400 max-w-xs">
                This is a computer-generated tax bill authorized by Kamadhenu Honey Farms. No signature required.
              </p>
            </div>

            {/* Calculations Column */}
            <div className="w-full sm:w-64 space-y-2 text-xs sm:text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Items Subtotal:</span>
                <span className="font-mono font-bold text-stone-800">₹{displaySubtotal}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Shipping & Delivery:</span>
                <span className="font-mono font-bold text-emerald-700">
                  {displayShipping === 0 ? 'FREE (Promotion)' : `₹${displayShipping}`}
                </span>
              </div>
              {displayDiscount > 0 && (
                <div className="flex justify-between text-amber-700">
                  <span>Coupon Discount:</span>
                  <span className="font-mono font-bold">-₹{displayDiscount}</span>
                </div>
              )}
              {isCodOrder ? (
                <>
                  <div className="pt-2 border-t-2 border-stone-200 flex justify-between items-center text-sm font-bold text-stone-900">
                    <span>Total Order Value:</span>
                    <span className="font-mono text-base">₹{displayTotal}</span>
                  </div>
                  <div className="flex justify-between items-center text-sm font-semibold text-emerald-700">
                    <span>50% Advance Paid (Cashfree):</span>
                    <span className="font-mono text-base">-₹{advancePaid}</span>
                  </div>
                  <div className="pt-2 border-t border-dashed border-stone-300 flex justify-between items-center text-base sm:text-lg font-bold text-amber-950">
                    <span>
                      {order?.paymentStatus === 'FULLY_PAID'
                        ? 'Remaining 50% (Paid via UPI):'
                        : 'Due via UPI After Dispatch (Do not pay courier):'}
                    </span>
                    <span className="text-amber-900 font-mono text-xl">
                      {order?.paymentStatus === 'FULLY_PAID' ? '₹0' : `₹${codRemaining}`}
                    </span>
                  </div>
                </>
              ) : (
                <div className="pt-2 border-t-2 border-stone-200 flex justify-between items-center text-base sm:text-lg font-bold text-stone-950">
                  <span>Total Paid:</span>
                  <span className="text-amber-900 font-mono text-xl">₹{displayTotal}</span>
                </div>
              )}
            </div>
          </div>

          {/* Invoice Footer Details */}
          <div className="pt-6 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-stone-500 text-center sm:text-left">
            <div>
              <p className="font-semibold text-stone-700">Thank you for supporting Karnataka beekeepers!</p>
              <p>For re-orders and gift hampers, visit kamadhenuhoneyfarms.in</p>
            </div>
            <div className="no-print flex items-center gap-2">
              <button
                onClick={handleDownloadInvoice}
                disabled={downloadingPdf}
                className="bg-stone-900 hover:bg-stone-800 disabled:opacity-75 text-white font-bold py-2.5 px-4 rounded-xl inline-flex items-center gap-2 shadow-sm transition active:scale-95 text-xs cursor-pointer"
              >
                {downloadingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>Download PDF</span>
              </button>
              <button
                onClick={() => window.print()}
                className="bg-stone-200 hover:bg-stone-300 text-stone-800 font-bold py-2.5 px-4 rounded-xl inline-flex items-center gap-2 shadow-sm transition active:scale-95 text-xs cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>
            </div>
          </div>
        </div>

        {/* ==============================================================
             GOOGLE REVIEWS CALL TO ACTION
             ============================================================== */}
        <div className="non-print-section my-6 p-5 bg-amber-50/70 border border-amber-200/80 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-full bg-white shadow-sm border border-stone-200 flex items-center justify-center text-lg flex-shrink-0">
              ⭐
            </div>
            <div>
              <h4 className="font-bold text-stone-900 text-sm">How was your honey experience?</h4>
              <p className="text-xs text-stone-600">Share your honest experience on Google Maps once you have tried your honey.</p>
            </div>
          </div>
          <a
            href="https://g.page/r/CXhHm9VpMOH6EBM/review"
            target="_blank"
            rel="noopener noreferrer"
            className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-full shadow transition whitespace-nowrap"
          >
            Review on Google Maps ↗
          </a>
        </div>

        {/* ==============================================================
             BOTTOM RETURN TO STORE & ASSISTANCE BAR
             ============================================================== */}
        <div className="non-print-section text-center space-y-4 pt-4">
          <p className="text-xs text-stone-500">
            A confirmation receipt has also been logged. Need any assistance? Call or WhatsApp us at <strong>+91 9980114675</strong>.
          </p>
          <div className="flex justify-center gap-4">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                window.location.href = '/';
              }}
              className="text-amber-800 hover:text-amber-900 font-bold text-sm underline underline-offset-4 cursor-pointer"
            >
              ← Return to Kamadhenu Honey Farms Home
            </a>
            <span className="text-stone-300">•</span>
            <a
              href={`/track-order?orderNumber=${encodeURIComponent(displayOrderNum)}&mobile=${encodeURIComponent(order?.customer?.mobile || '')}`}
              className="text-amber-800 hover:text-amber-900 font-bold text-sm underline underline-offset-4"
            >
              Track Live Courier Status →
            </a>
          </div>
        </div>

      </div>
    </div>
  );
}

export default function OrderConfirmationPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F2] flex flex-col items-center justify-center p-4">
          <div className="w-12 h-12 border-4 border-amber-400 border-t-amber-600 rounded-full animate-spin mb-4"></div>
          <p className="text-amber-950 font-serif font-bold text-lg">Generating your official tax invoice...</p>
        </div>
      }
    >
      <ConfirmationContent />
    </Suspense>
  );
}
