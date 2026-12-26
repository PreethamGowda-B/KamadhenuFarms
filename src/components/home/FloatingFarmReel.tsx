'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Film, Maximize2, Volume2, VolumeX, X } from 'lucide-react';

const REEL_VIDEO_SRC = '/videos/kamadhenu_honey_farms_reel_9x16.mp4';

/**
 * Floating 9:16 side-docked farm reel player for both mobile and laptop.
 * Auto-plays muted alongside page content with smooth show/hide toggle and click-to-expand cinema modal.
 */
export function FloatingFarmReel() {
  const prefersReducedMotion = useReducedMotion();
  const miniVideoRef = useRef<HTMLVideoElement | null>(null);
  const modalVideoRef = useRef<HTMLVideoElement | null>(null);

  const [isVisible, setIsVisible] = useState(true);
  const [hasDismissed, setHasDismissed] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isBlockedByModal, setIsBlockedByModal] = useState(false);
  const [isCompactScreen, setIsCompactScreen] = useState(false);

  // Allow the mini controls to keep clear of the real cart height, including
  // large text and other viewport-dependent sizing.
  useEffect(() => {
    const cart = document.getElementById('mobileFloatingCartBar');
    if (!cart || typeof ResizeObserver === 'undefined') return;
    const update = () => {
      const height = cart.offsetHeight;
      if (height > 0) {
        document.body.style.setProperty('--farm-mobile-cart-height', Math.max(72, height) + 'px');
      }
    };
    const observer = new ResizeObserver(update);
    observer.observe(cart);
    update();
    return () => {
      observer.disconnect();
      document.body.style.removeProperty('--farm-mobile-cart-height');
    };
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(max-height: 480px)');
    const sync = () => setIsCompactScreen(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  // Sync with body overflow-hidden when cart, checkout, or gallery lightbox opens
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncBody = () => {
      setIsBlockedByModal(document.body.classList.contains('overflow-hidden'));
    };
    syncBody();
    const obs = new MutationObserver(syncBody);
    obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);

  // Ensure muted autoplay kicks in reliably on mount & visibility restore
  useEffect(() => {
    const vid = miniVideoRef.current;
    if (!vid) return;
    if (!isVisible || isExpanded || isBlockedByModal || isCompactScreen) {
      vid.pause();
      return;
    }
    vid.muted = isMuted;
    const playPromise = vid.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Fallback to muted playback if browser blocks unmuted autoplay
        vid.muted = true;
        setIsMuted(true);
        vid.play().catch(() => {});
      });
    }
  }, [isVisible, isExpanded, isBlockedByModal, isMuted, isCompactScreen]);

  const handleHide = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsVisible(false);
    setHasDismissed(true);
  };

  const handleReopen = () => {
    setIsVisible(true);
    setHasDismissed(false);
  };

  const handleToggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (miniVideoRef.current) {
      miniVideoRef.current.muted = nextMuted;
      if (!nextMuted) {
        miniVideoRef.current.play().catch(() => {});
      }
    }
  };

  const handleExpand = () => {
    if (miniVideoRef.current) {
      miniVideoRef.current.pause();
    }
    setIsMuted(false);
    setIsExpanded(true);
  };

  const handleCloseExpanded = () => {
    setIsExpanded(false);
    setIsMuted(true);
  };

  useEffect(() => {
    if (!isExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseExpanded();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExpanded]);

  const showFloatingCard = isVisible && !isExpanded && !isBlockedByModal;

  return (
    <>
      {/* Side-docked 9:16 Autoplaying Reel Card (clears WhatsApp on desktop & bottom bar on mobile) */}
      <AnimatePresence mode="wait">
        {showFloatingCard && (
          <motion.aside
            key="farm-reel-card"
            aria-label="Kamadhenu Honey Farms reel"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, x: 40, scale: 0.92 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, x: 0, scale: 1 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, x: 48, scale: 0.86 }
            }
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            className="farm-reel-dock farm-reel-card fixed z-[965] select-none"
          >
            <button
              type="button"
              onClick={handleExpand}
              aria-label="Watch Farm Reel"
              className="farm-reel-compact-trigger items-center gap-1.5 px-3 py-2 rounded-xl border border-[#d8a64f]/70 bg-[#180e06] text-[#fef3d6] shadow-lg"
            >
              <Film className="w-3.5 h-3.5 text-[#f5bd45]" />
              <span className="text-[11px] font-semibold">Watch reel</span>
            </button>
            <div
              onClick={handleExpand}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleExpand();
                }
              }}
              aria-label="Watch Kamadhenu Honey Farms reel in full view"
              className="farm-reel-video-frame group relative aspect-[9/16] rounded-2xl overflow-hidden bg-[#160c04] border border-[#d8a64f]/55 shadow-[0_14px_38px_rgba(20,10,2,0.42)] cursor-pointer transition-transform duration-300 hover:scale-[1.02] hover:border-[#f5bd45]"
            >
              <video
                ref={miniVideoRef}
                src={REEL_VIDEO_SRC}
                autoPlay
                muted={isMuted}
                loop
                playsInline
                preload="auto"
                className="w-full h-full object-cover pointer-events-none"
              />

              {/* Subtle top & bottom protective gradients */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-black/70 via-black/30 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />

              {/* Top Badge + Smooth Close ("×") Button */}
              <div className="absolute top-1.5 inset-x-1.5 flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/55 border border-[#f5bd45]/40 text-[9px] md:text-[10px] font-semibold tracking-wide text-[#fef3d6] backdrop-blur-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#f5bd45] animate-pulse" />
                  <span className="hidden sm:inline">FARM REEL</span>
                  <span className="sm:hidden">REEL</span>
                </span>

                <button
                  type="button"
                  onClick={handleHide}
                  aria-label="Hide reel"
                  title="Hide reel"
                  className="w-6 h-6 rounded-full bg-black/65 hover:bg-[#3a200c] border border-[#f5bd45]/40 text-[#fef6e4] flex items-center justify-center transition-all duration-200 hover:scale-110 active:scale-95"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Bottom Tag & Quick Mute / Expand Controls */}
              <div className="absolute bottom-1.5 inset-x-1.5 flex items-end justify-between gap-1">
                <div className="pointer-events-none min-w-0">
                  <p className="text-[9px] md:text-[11px] font-semibold text-[#fef6e4] leading-tight truncate drop-shadow">
                    Apiary Tour
                  </p>
                  <p className="hidden md:block text-[9px] text-[#f5bd45]/95 leading-tight truncate">
                    Tap to expand
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    aria-label={isMuted ? 'Unmute reel audio' : 'Mute reel audio'}
                    title={isMuted ? 'Unmute' : 'Mute'}
                    className="w-6 h-6 rounded-full bg-black/65 hover:bg-[#3a200c] border border-white/20 text-[#fef6e4] flex items-center justify-center transition-transform duration-200 hover:scale-110"
                  >
                    {isMuted ? (
                      <VolumeX className="w-3 h-3 text-[#f5bd45]" />
                    ) : (
                      <Volume2 className="w-3 h-3 text-[#f5bd45]" />
                    )}
                  </button>
                  <span className="hidden md:flex w-6 h-6 rounded-full bg-black/65 border border-white/20 text-[#fef6e4] items-center justify-center opacity-85 group-hover:opacity-100 transition-opacity">
                    <Maximize2 className="w-3 h-3" />
                  </span>
                </div>
              </div>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Discreet Edge Restore Pill when user hides the reel */}
      <AnimatePresence>
        {!isVisible && hasDismissed && !isExpanded && !isBlockedByModal && (
          <motion.button
            key="farm-reel-reopen"
            type="button"
            onClick={handleReopen}
            aria-label="Show Farm Reel"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 24 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 24 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            style={{ background: 'rgba(24, 14, 6, 0.94)', color: '#fef3d6' }}
            className="farm-reel-dock farm-reel-reopen fixed z-[965] flex items-center gap-1.5 pl-3 pr-2.5 py-2 rounded-l-xl border border-r-0 border-[#d8a64f]/70 shadow-[0_10px_28px_rgba(20,10,2,0.3)] hover:brightness-110 transition-all duration-200"
          >
            <Film className="w-3.5 h-3.5 text-[#f5bd45]" />
            <span className="text-[11px] font-semibold tracking-wide">Farm Reel</span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Expanded 9:16 Cinema Lightbox Preview */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div
            key="farm-reel-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={handleCloseExpanded}
            className="fixed inset-0 z-[1200] bg-black/82 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[380px] aspect-[9/16] max-h-[88vh] rounded-3xl overflow-hidden bg-[#120a04] border border-[#d8a64f]/60 shadow-[0_24px_70px_rgba(0,0,0,0.75)]"
            >
              <video
                ref={modalVideoRef}
                src={REEL_VIDEO_SRC}
                autoPlay
                controls
                loop
                playsInline
                className="w-full h-full object-contain bg-[#120a04]"
              />
              <button
                type="button"
                onClick={handleCloseExpanded}
                aria-label="Close expanded reel"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/70 hover:bg-[#3a200c] border border-[#f5bd45]/50 text-[#fef6e4] flex items-center justify-center transition-transform duration-200 hover:scale-110"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
