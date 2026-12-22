'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Download,
  ExternalLink,
  Printer,
  QrCode,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';

interface ShippingLabelModalProps {
  isOpen: boolean;
  orderId: string;
  orderNumber: string;
  onClose: () => void;
  showOpenOrderLink?: boolean;
}

export default function ShippingLabelModal({
  isOpen,
  orderId,
  orderNumber,
  onClose,
  showOpenOrderLink = false,
}: ShippingLabelModalProps) {
  const [format, setFormat] = useState<'4x6' | 'a4'>('4x6');
  const [loadingToken, setLoadingToken] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [error, setError] = useState('');
  const [tokenReady, setTokenReady] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(true);
  const [cacheBust, setCacheBust] = useState(0);

  const ensureToken = async () => {
    try {
      setLoadingToken(true);
      setError('');
      const res = await fetch(`/api/admin/orders/${orderId}/label/token`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.message || 'Failed to prepare shipping label QR token.');
        setTokenReady(false);
        return;
      }
      setTokenReady(true);
      setPdfLoading(true);
      setCacheBust(Date.now());
    } catch {
      setError('Network error preparing shipping label QR token.');
      setTokenReady(false);
    } finally {
      setLoadingToken(false);
    }
  };

  useEffect(() => {
    if (isOpen && orderId) {
      ensureToken();
    } else {
      setTokenReady(false);
      setError('');
    }
  }, [isOpen, orderId]);

  if (!isOpen) return null;

  const pdfUrl = `/api/admin/orders/${orderId}/label?format=${format}&v=${cacheBust}`;
  const downloadUrl = `/api/admin/orders/${orderId}/label?format=${format}&download=1&v=${cacheBust}`;

  const handlePrint = () => {
    const win = window.open(pdfUrl, '_blank', 'noopener,noreferrer');
    if (win) {
      win.addEventListener('load', () => {
        try {
          win.print();
        } catch {
          // Browser PDF viewer handles print button directly
        }
      });
    }
  };

  const handleRevokeReplace = async () => {
    if (
      !confirm(
        `Revoke the existing QR code for ${orderNumber} and generate a new one? Any previously printed label QR code will stop working.`
      )
    ) {
      return;
    }

    try {
      setRevoking(true);
      setError('');
      const res = await fetch(`/api/admin/orders/${orderId}/label/revoke`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.message || 'Failed to revoke QR token.');
        return;
      }
      setTokenReady(true);
      setPdfLoading(true);
      setCacheBust(Date.now());
    } catch {
      setError('Network error while revoking QR token.');
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-stone-900/65 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-3 bg-[#FAF7F0]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-amber-950 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-serif font-bold text-stone-900 truncate">
                Shipping Label — {orderNumber}
              </h3>
              <p className="text-[11px] text-stone-500">
                Print-ready B&amp;W courier label with encrypted order QR &amp; Code 128 barcode
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center transition shrink-0"
            aria-label="Close shipping label modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Format & Action Toolbar */}
        <div className="px-5 py-3 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2 bg-white">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (format !== '4x6') {
                  setPdfLoading(true);
                  setFormat('4x6');
                }
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                format === '4x6'
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
              }`}
            >
              Generate 4 × 6 Label
            </button>
            <button
              type="button"
              onClick={() => {
                if (format !== 'a4') {
                  setPdfLoading(true);
                  setFormat('a4');
                }
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                format === 'a4'
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
              }`}
            >
              Generate A4 Label
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {tokenReady && (
              <>
                <a
                  href={downloadUrl}
                  download={`KMD-Label-${orderNumber}-${format}.pdf`}
                  className="bg-amber-500 hover:bg-amber-400 text-amber-950 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </a>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="bg-stone-100 hover:bg-stone-200 text-stone-800 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Label</span>
                </button>
              </>
            )}

            <button
              type="button"
              disabled={revoking || loadingToken}
              onClick={handleRevokeReplace}
              className="bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition disabled:opacity-60"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>{revoking ? 'Revoking...' : 'Revoke / Replace QR'}</span>
            </button>

            {showOpenOrderLink && (
              <Link
                href={`/admin/orders/${orderId}`}
                className="bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 transition"
              >
                <span>Open Order Details</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </div>

        {/* Preview Area */}
        <div className="flex-1 overflow-y-auto p-4 bg-stone-100 min-h-[360px] flex items-center justify-center">
          {error ? (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 text-xs font-semibold max-w-md text-center space-y-2">
              <p>{error}</p>
              <button
                type="button"
                onClick={ensureToken}
                className="inline-flex items-center gap-1 bg-rose-700 text-white px-3 py-1.5 rounded-lg"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          ) : loadingToken || !tokenReady ? (
            <div className="text-xs text-stone-500 flex items-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-amber-700" />
              <span>Preparing secure QR token &amp; PDF preview...</span>
            </div>
          ) : (
            <div className="relative w-full h-[58vh]">
              {pdfLoading && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/80 rounded-xl text-xs text-stone-600 gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-amber-700" />
                  <span>Rendering {format.toUpperCase()} PDF label...</span>
                </div>
              )}
              <iframe
                key={pdfUrl}
                src={pdfUrl}
                onLoad={() => setPdfLoading(false)}
                title={`Shipping Label Preview ${orderNumber}`}
                className="w-full h-full rounded-xl border border-stone-300 bg-white shadow-sm"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
