'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  ExternalLink,
  QrCode,
  Search,
  X,
} from 'lucide-react';

interface AdminQrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AdminQrScannerModal({ isOpen, onClose }: AdminQrScannerModalProps) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const scanningLockRef = useRef(false);

  const [cameraError, setCameraError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [manualOrderNumber, setManualOrderNumber] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState('');
  const [resolvedOrder, setResolvedOrder] = useState<any | null>(null);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const resolvePayload = async (payload: { scannedValue?: string; orderNumber?: string }) => {
    try {
      setResolving(true);
      setResolveError('');
      const res = await fetch('/api/admin/orders/qr-resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setResolveError(data.message || 'Could not verify QR code or Order ID.');
        scanningLockRef.current = false;
        return;
      }

      stopCamera();
      setResolvedOrder(data);
    } catch {
      setResolveError('Network error while resolving QR code.');
      scanningLockRef.current = false;
    } finally {
      setResolving(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setResolvedOrder(null);
      setResolveError('');
      setCameraError('');
      scanningLockRef.current = false;
      return;
    }

    let cancelled = false;

    const startCamera = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera access is not supported in this browser. Use manual Order ID lookup below.');
        return;
      }

      try {
        setCameraError('');
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);

        const scanLoop = () => {
          if (cancelled || !videoRef.current || !canvasRef.current) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video.readyState === video.HAVE_ENOUGH_DATA && !scanningLockRef.current) {
            const w = video.videoWidth;
            const h = video.videoHeight;
            if (w > 0 && h > 0) {
              canvas.width = w;
              canvas.height = h;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(video, 0, 0, w, h);
                const imgData = ctx.getImageData(0, 0, w, h);
                const code = jsQR(imgData.data, w, h, { inversionAttempts: 'dontInvert' });
                if (code && code.data) {
                  scanningLockRef.current = true;
                  resolvePayload({ scannedValue: code.data });
                  return;
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanLoop);
        };
        rafRef.current = requestAnimationFrame(scanLoop);
      } catch {
        setCameraError(
          'Camera permission denied or no camera available. Use manual Order ID lookup below.'
        );
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualOrderNumber.trim()) return;
    resolvePayload({ orderNumber: manualOrderNumber.trim() });
  };

  return (
    <div className="fixed inset-0 bg-stone-900/70 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[92vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between bg-[#FAF7F0]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-amber-950 flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-serif font-bold text-stone-900">
                Admin Shipping Label QR Scanner
              </h3>
              <p className="text-[11px] text-stone-500">
                Scan shipping label QR or enter Order ID manually
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center transition"
            aria-label="Close QR scanner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {!resolvedOrder ? (
            <>
              {/* Camera Viewport */}
              <div className="relative rounded-2xl overflow-hidden bg-stone-950 aspect-video flex items-center justify-center border border-stone-300">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                />
                <canvas ref={canvasRef} className="hidden" />
                {!cameraActive && (
                  <div className="p-4 text-center text-xs text-stone-300 space-y-2">
                    <Camera className="w-7 h-7 mx-auto text-amber-400" />
                    <p>{cameraError || 'Initializing camera...'}</p>
                  </div>
                )}
                {cameraActive && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="w-40 h-40 border-2 border-amber-400/90 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                  </div>
                )}
              </div>

              {resolveError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3 text-xs font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p>{resolveError}</p>
                  </div>
                </div>
              )}

              {/* Manual Order ID Fallback */}
              <form onSubmit={handleManualSubmit} className="space-y-2 pt-2 border-t border-stone-100">
                <label className="text-xs font-bold text-stone-700 block">
                  Manual Order ID Fallback
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualOrderNumber}
                    onChange={(e) => setManualOrderNumber(e.target.value)}
                    placeholder="e.g. KHF-ORD-261222-0001"
                    className="flex-1 bg-stone-50 border border-stone-200 rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  />
                  <button
                    type="submit"
                    disabled={resolving}
                    className="bg-stone-900 hover:bg-stone-800 text-white font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 transition disabled:opacity-60"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>{resolving ? 'Checking...' : 'Lookup'}</span>
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-emerald-950 text-sm">
                    {resolvedOrder.orderNumber}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white font-bold text-[10px]">
                    {resolvedOrder.order?.orderStatus}
                  </span>
                </div>
                <p className="text-stone-700">
                  <strong>Customer:</strong> {resolvedOrder.order?.customer?.name} (
                  {resolvedOrder.order?.customer?.mobile})
                </p>
                <p className="text-stone-700">
                  <strong>Ship To:</strong> {resolvedOrder.order?.shippingAddress?.addressLine1},{' '}
                  {resolvedOrder.order?.shippingAddress?.city} -{' '}
                  {resolvedOrder.order?.shippingAddress?.pincode}
                </p>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-emerald-200/70">
                  <div>
                    <span className="text-[10px] text-stone-500 block">Total</span>
                    <strong className="font-mono">₹{resolvedOrder.paymentSummary?.totalOrderAmount}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-stone-500 block">Paid</span>
                    <strong className="font-mono text-emerald-800">
                      ₹{resolvedOrder.paymentSummary?.actualAmountPaid}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-stone-500 block">Balance</span>
                    <strong className="font-mono text-amber-900">
                      ₹{resolvedOrder.paymentSummary?.remainingBalance}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setResolvedOrder(null);
                    scanningLockRef.current = false;
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-700 hover:bg-stone-100"
                >
                  Scan Another
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = resolvedOrder.adminOrderUrl;
                    onClose();
                    router.push(target);
                  }}
                  className="bg-amber-500 hover:bg-amber-400 text-amber-950 font-bold px-4 py-2 rounded-xl text-xs flex items-center gap-1.5 shadow-sm"
                >
                  <span>Open Order Details</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
