'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ThreeEngine, EngineMode } from './engine/ThreeEngine';
import { InteractableObject } from './engine/InteractionSystem';
import { CinematicChapter } from './engine/CinematicDirector';

interface ProductInfo {
  id: 'p1' | 'p2' | 'p3' | 'p4';
  name: string;
  subtitle: string;
  sizes: { [size: string]: number };
  badgeText: string;
  rating: string;
  reviewsCount: number;
  features: string[];
  desc: string;
}

const PRODUCTS_DATABASE: { [id in 'p1' | 'p2' | 'p3' | 'p4']: ProductInfo } = {
  p1: {
    id: 'p1',
    name: 'Pure Raw Honey',
    subtitle: 'Direct From Our Bee Boxes',
    sizes: { '250g': 250, '500g': 399, '1kg': 749 },
    badgeText: 'Organic Harvest',
    rating: '4.9',
    reviewsCount: 342,
    features: [
      'Pure & Natural, Unheated & Cold-Filtered',
      'Zero Added Sugar, Syrups or Adulterants',
      'Rich in Live Enzymes, Pollen & Antioxidants',
      'Harvested & Bottled at Farm Origin (Est. 2016)'
    ],
    desc: 'Unprocessed, unheated raw honey harvested directly from pesticide-free bee colonies in Taverekere, Bangalore South.'
  },
  p2: {
    id: 'p2',
    name: 'Dry Fruits Raw Honey',
    subtitle: 'Nutrient-Rich Infusion',
    sizes: { '250g': 399, '500g': 599, '1kg': 999 },
    badgeText: 'Nutrient Infused',
    rating: '4.9',
    reviewsCount: 198,
    features: [
      'Infused with Whole Almonds, Cashews & Pistachios',
      'Sustained Physical Energy & Brain Food',
      '100% Raw Forest Wildflower Honey Base',
      'Zero Preservatives or Synthetic Additives'
    ],
    desc: 'Pure apiary honey steeped with California almonds, buttery cashews, and rich pistachios for daily stamina and vitality.'
  },
  p3: {
    id: 'p3',
    name: 'Bee-Crafted Honey Comb Jar',
    subtitle: 'Living Comb Built Directly Inside Glass',
    sizes: { '500g': 599 },
    badgeText: 'Artisanal Natural Comb',
    rating: '5.0',
    reviewsCount: 86,
    features: [
      '100% Untouched Comb Built by Honey Bees in Glass',
      'Edible Virgin Beeswax Rich in Propolis & Pollen',
      'Pure Floral Wildflower Liquid Nectar Filling',
      'Collector Edition Farm Harvest'
    ],
    desc: 'Bees build their hexagonal comb directly inside the glass jar, filling and capping each virgin cell with pure raw honey.'
  },
  p4: {
    id: 'p4',
    name: 'Honey Cake (Raw Comb)',
    subtitle: 'Fresh Virgin Honeycomb Block',
    sizes: { '500g': 899 },
    badgeText: 'Virgin Comb Cake',
    rating: '4.9',
    reviewsCount: 112,
    features: [
      'Direct Cut from Hive Super Frames',
      'Chewable Natural Beeswax Comb',
      'Bursting with Raw Wildflower Enzymes',
      'Perfect Gourmet Table Centerpiece'
    ],
    desc: 'Freshly cut virgin honeycomb slab, sealed with natural bee wax caps and overflowing with raw liquid gold.'
  }
};

export default function HoneyWorldExperience() {
  const [isActive, setIsActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(15);
  const [engineMode, setEngineMode] = useState<EngineMode>('interactive');
  const [isFirstPerson, setIsFirstPerson] = useState(false);
  const [isSoundMuted, setIsSoundMuted] = useState(false);
  const [quality, setQuality] = useState<'high' | 'medium' | 'low'>('high');

  // Interactive Prompt
  const [activePrompt, setActivePrompt] = useState<InteractableObject | null>(null);

  // Product Inspection Modal
  const [selectedProduct, setSelectedProduct] = useState<ProductInfo | null>(null);
  const [selectedSize, setSelectedSize] = useState<string>('500g');
  const [productQty, setProductQty] = useState<number>(1);
  const [addedToast, setAddedToast] = useState(false);

  // Cinematic State
  const [currentChapter, setCurrentChapter] = useState<CinematicChapter | null>(null);
  const [cinematicProgress, setCinematicProgress] = useState<number>(0);
  const [isCinematicPlaying, setIsCinematicPlaying] = useState<boolean>(true);

  // Mobile virtual touch controls
  const [isMobile, setIsMobile] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ThreeEngine | null>(null);
  const joystickBaseRef = useRef<HTMLDivElement>(null);
  const joystickTouchId = useRef<number | null>(null);
  const joystickStartPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joystickOffset, setJoystickOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Detect Mobile / Touch device
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(
        window.innerWidth <= 1024 ||
        'ontouchstart' in window ||
        Boolean(navigator.maxTouchPoints && navigator.maxTouchPoints > 0)
      );
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const returnToClassicWebsite = useCallback(() => {
    if (engineRef.current) {
      engineRef.current.dispose();
      engineRef.current = null;
    }
    setIsActive(false);
    setSelectedProduct(null);
    setActivePrompt(null);
    setEngineMode('interactive');
  }, []);

  const enter3DWorld = useCallback(() => {
    setIsActive(true);
    setIsLoading(true);
    setLoadingProgress(25);

    // Progressive loading indicator
    const timer1 = setTimeout(() => setLoadingProgress(60), 200);
    const timer2 = setTimeout(() => setLoadingProgress(90), 500);
    const timer3 = setTimeout(() => {
      setLoadingProgress(100);
      setIsLoading(false);
    }, 800);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  }, []);

  // Listen to external triggers to enter 3D world (e.g., from classic website buttons)
  useEffect(() => {
    const handleTrigger = () => {
      enter3DWorld();
    };
    const handleReturn = () => {
      returnToClassicWebsite();
    };
    const handleInspect = (e: any) => {
      const pid = e.detail?.productId;
      if (pid && PRODUCTS_DATABASE[pid as 'p1' | 'p2' | 'p3' | 'p4']) {
        const product = PRODUCTS_DATABASE[pid as 'p1' | 'p2' | 'p3' | 'p4'];
        setSelectedProduct(product);
        setSelectedSize(Object.keys(product.sizes)[0]);
        setProductQty(1);
      }
    };

    window.addEventListener('enter-3d-world', handleTrigger);
    window.addEventListener('return-to-classic', handleReturn);
    window.addEventListener('inspect-3d-product', handleInspect);
    return () => {
      window.removeEventListener('enter-3d-world', handleTrigger);
      window.removeEventListener('return-to-classic', handleReturn);
      window.removeEventListener('inspect-3d-product', handleInspect);
    };
  }, [enter3DWorld, returnToClassicWebsite]);

  // Initialize ThreeEngine when active & canvas is available
  useEffect(() => {
    if (!isActive || !canvasRef.current) return;

    try {
      const engine = new ThreeEngine({
        canvas: canvasRef.current,
        onHoverPrompt: (target) => {
          setActivePrompt(target);
        },
        onSelectProduct: (productId) => {
          const product = PRODUCTS_DATABASE[productId] || PRODUCTS_DATABASE['p1'];
          setSelectedProduct(product);
          setSelectedSize(Object.keys(product.sizes)[0]);
          setProductQty(1);
        },
        onCinematicChapter: (chapter, progress) => {
          setCurrentChapter(chapter);
          setCinematicProgress(progress);
        },
        onCinematicComplete: () => {
          setEngineMode('interactive');
          if (engineRef.current) {
            engineRef.current.setMode('interactive');
          }
        }
      });

      engineRef.current = engine;
      (window as any).__threeEngine = engine;
      engine.setQuality(quality);
    } catch (err) {
      console.error('Failed to initialize 3D Honey World Engine:', err);
      alert('Unable to start 3D Experience on this hardware. Returning to classic website.');
      returnToClassicWebsite();
    }

    return () => {
      (window as any).__threeEngine = null;
      if (engineRef.current) {
        engineRef.current.dispose();
        engineRef.current = null;
      }
    };
  }, [isActive, returnToClassicWebsite, quality]);

  // Handle Mode Toggle (Cinematic vs Free Roam)
  const toggleCinematicMode = () => {
    if (!engineRef.current) return;
    const newMode: EngineMode = engineMode === 'interactive' ? 'cinematic' : 'interactive';
    setEngineMode(newMode);
    engineRef.current.setMode(newMode);
    if (newMode === 'cinematic') {
      setIsCinematicPlaying(true);
      setCurrentChapter(engineRef.current.cinematic.getCurrentChapter());
    }
  };

  // Handle Camera Toggle (1st vs 3rd person)
  const toggleCameraMode = () => {
    if (!engineRef.current) return;
    const isFirst = engineRef.current.character.toggleCameraMode();
    setIsFirstPerson(isFirst);
  };

  // Handle Sound Mute
  const toggleSound = () => {
    if (!engineRef.current) return;
    const muted = !isSoundMuted;
    setIsSoundMuted(muted);
    engineRef.current.sound.setMuted(muted);
  };

  // Mobile Virtual Joystick Handlers (Pointer & Touch with PointerCapture)
  const updateJoystickPosition = (clientX: number, clientY: number) => {
    if (!joystickBaseRef.current) return;
    const rect = joystickBaseRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const maxRadius = rect.width * 0.38; // ~48px
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);

    const clampedX = Math.cos(angle) * clampedDist;
    const clampedY = Math.sin(angle) * clampedDist;
    setJoystickOffset({ x: clampedX, y: clampedY });

    if (engineRef.current) {
      const normX = clampedX / maxRadius;
      const normY = -clampedY / maxRadius; // Upward drag on screen is positive forward
      const isSprinting = clampedDist >= maxRadius * 0.88;
      engineRef.current.character.setMovementVector(normX, normY, isSprinting);
    }
  };

  const handleJoystickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignored if capture unsupported
    }
    joystickTouchId.current = e.pointerId;
    updateJoystickPosition(e.clientX, e.clientY);
  };

  const handleJoystickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joystickTouchId.current === e.pointerId) {
      e.stopPropagation();
      updateJoystickPosition(e.clientX, e.clientY);
    }
  };

  const handleJoystickPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joystickTouchId.current === e.pointerId) {
      e.stopPropagation();
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignored
      }
      joystickTouchId.current = null;
      setJoystickOffset({ x: 0, y: 0 });
      if (engineRef.current) {
        engineRef.current.character.setMovementVector(0, 0, false);
      }
    }
  };

  // Trigger Interaction via Button / Tap
  const handleTriggerInteraction = () => {
    if (!engineRef.current) return;
    engineRef.current.interaction.interact(engineRef.current.character.handsAnchor);
  };

  // Add Product to Real Shopping Cart
  const handleAddToCart = (openDrawer: boolean = false) => {
    if (!selectedProduct) return;

    const win = window as any;
    if (typeof win.addItemToCart === 'function') {
      win.addItemToCart(selectedProduct.id, selectedSize, productQty, openDrawer);
      if (openDrawer && typeof win.openCart === 'function') {
        win.openCart();
      }
    } else {
      window.dispatchEvent(
        new CustomEvent('add-to-cart', {
          detail: {
            id: selectedProduct.id,
            size: selectedSize,
            qty: productQty
          }
        })
      );
    }

    setAddedToast(true);
    setTimeout(() => setAddedToast(false), 2400);
  };

  // If not in 3D mode, display the floating portal banner / CTA
  if (!isActive) {
    return (
      <div className="fixed bottom-6 right-6 z-40 animate-bounce-subtle">
        <button
          onClick={enter3DWorld}
          className="group relative flex items-center gap-3 px-5 py-3.5 rounded-full font-semibold text-sm md:text-base text-amber-950 shadow-2xl transition-all duration-300 transform hover:scale-105 active:scale-95"
          style={{
            background: 'linear-gradient(135deg, #fef08a 0%, #f59e0b 50%, #d97706 100%)',
            boxShadow: '0 10px 25px -5px rgba(217, 119, 6, 0.4), 0 0 15px rgba(254, 240, 138, 0.5)',
            border: '1.5px solid rgba(255, 255, 255, 0.6)'
          }}
          aria-label="Enter 3D Honey World Experience"
        >
          <span className="flex h-3 w-3 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-700"></span>
          </span>
          <span className="text-xl">🐝</span>
          <span className="tracking-wide uppercase font-extrabold text-xs md:text-sm drop-shadow-sm">
            ENTER 3D HONEY WORLD
          </span>
          <span className="text-xs bg-amber-950/20 px-2 py-0.5 rounded-full font-bold ml-1">
            EST. 2016
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[9999] w-screen h-screen bg-black overflow-hidden select-none font-sans">
      {/* 3D WebGL Canvas */}
      <canvas
        id="threeWorldCanvas"
        ref={canvasRef}
        tabIndex={0}
        onClick={(e) => (e.target as HTMLElement)?.focus?.()}
        className="w-full h-full block cursor-grab active:cursor-grabbing outline-none"
      />

      {/* Loading Overlay */}
      {isLoading && (
        <div className="absolute inset-0 bg-stone-900/95 backdrop-blur-md flex flex-col items-center justify-center z-50 text-amber-50">
          <div className="relative mb-6">
            <div className="w-20 h-20 border-4 border-amber-500/30 border-t-amber-400 rounded-full animate-spin"></div>
            <div className="absolute inset-0 flex items-center justify-center text-2xl">🍯</div>
          </div>
          <h2 className="text-2xl font-serif font-bold text-amber-300 tracking-wider mb-2">
            KAMADHENU HONEY FARMS
          </h2>
          <p className="text-sm text-stone-300 mb-6">Entering Bangalore South Apiary & Honey World...</p>
          <div className="w-64 h-2 bg-stone-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-amber-600 transition-all duration-300 ease-out"
              style={{ width: `${loadingProgress}%` }}
            ></div>
          </div>
          <span className="text-xs text-amber-400 mt-2 font-mono">{loadingProgress}%</span>
        </div>
      )}

      {/* Top Header Navigation HUD */}
      <div className="absolute top-4 left-4 right-4 flex items-center justify-between pointer-events-none z-20">
        {/* Brand Badge */}
        <div className="pointer-events-auto flex items-center gap-3 bg-stone-900/80 backdrop-blur-md px-4 py-2 rounded-2xl border border-amber-500/30 shadow-lg">
          <span className="text-2xl">🐝</span>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Kamadhenu Honey Farms
            </div>
            <div className="text-[10px] text-stone-300">Pure & Natural • Est. 2016</div>
          </div>
        </div>

        {/* Central Mode & Camera Controls */}
        <div className="pointer-events-auto hidden md:flex items-center gap-2 bg-stone-900/80 backdrop-blur-md px-3 py-1.5 rounded-2xl border border-stone-700/60 shadow-lg text-xs">
          <button
            onClick={toggleCinematicMode}
            className={`px-3 py-1.5 rounded-xl font-medium transition-colors ${
              engineMode === 'cinematic'
                ? 'bg-amber-500 text-stone-950 font-bold'
                : 'text-stone-200 hover:bg-stone-800'
            }`}
          >
            🎬 {engineMode === 'cinematic' ? 'Tour Active' : 'Cinematic Tour'}
          </button>

          {engineMode === 'interactive' && (
            <button
              onClick={toggleCameraMode}
              className="px-3 py-1.5 rounded-xl text-stone-200 hover:bg-stone-800 transition-colors"
            >
              📷 {isFirstPerson ? '1st Person' : '3rd Person'} (V)
            </button>
          )}

          <button
            onClick={toggleSound}
            className="p-1.5 rounded-xl text-stone-200 hover:bg-stone-800 transition-colors"
            title="Toggle Sound Effects"
          >
            {isSoundMuted ? '🔇' : '🔊'}
          </button>
        </div>

        {/* Return to Classic Website Button */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            id="returnToClassicBtn"
            onClick={returnToClassicWebsite}
            className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 active:scale-95 text-stone-950 px-4 py-2 rounded-2xl font-bold text-xs md:text-sm shadow-xl transition-all border border-amber-300"
          >
            <span>↩</span>
            <span className="hidden sm:inline">RETURN TO CLASSIC WEBSITE</span>
            <span className="sm:hidden">CLASSIC</span>
          </button>
        </div>
      </div>

      {/* Center Contextual Interaction Prompt */}
      {activePrompt && engineMode === 'interactive' && !selectedProduct && (
        <div className="absolute bottom-28 left-1/2 transform -translate-x-1/2 pointer-events-auto z-20 animate-fade-in">
          <button
            onClick={handleTriggerInteraction}
            className="flex items-center gap-3 px-6 py-3 rounded-full bg-stone-900/90 backdrop-blur-md border border-amber-400/80 shadow-2xl text-amber-200 hover:bg-amber-500 hover:text-stone-950 transition-all duration-200 transform hover:scale-105 active:scale-95"
          >
            <span className="px-2 py-0.5 rounded bg-amber-400 text-stone-950 font-mono font-extrabold text-xs">
              E / TAP
            </span>
            <span className="font-semibold text-sm tracking-wide">{activePrompt.actionPrompt}</span>
          </button>
        </div>
      )}

      {/* Cinematic Walkthrough Subtitle & Controls HUD */}
      {engineMode === 'cinematic' && currentChapter && (
        <div className="absolute bottom-6 left-4 right-4 md:left-1/4 md:right-1/4 pointer-events-auto z-20 bg-stone-900/90 backdrop-blur-md border border-amber-500/40 rounded-3xl p-5 shadow-2xl text-stone-100 animate-slide-up">
          <div className="flex items-center justify-between mb-2">
            <div>
              <span className="text-[10px] uppercase font-bold tracking-widest text-amber-400">
                {currentChapter.subtitle}
              </span>
              <h3 className="text-base md:text-lg font-bold font-serif text-amber-100">
                {currentChapter.title}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  if (engineRef.current) {
                    engineRef.current.cinematic.prevChapter();
                  }
                }}
                className="p-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-xs"
                title="Previous Stop"
              >
                ⏮
              </button>
              <button
                onClick={() => {
                  if (engineRef.current) {
                    const playing = engineRef.current.cinematic.togglePlay();
                    setIsCinematicPlaying(playing);
                  }
                }}
                className="p-2 rounded-lg bg-amber-500 text-stone-950 hover:bg-amber-400 text-xs font-bold"
                title="Play / Pause"
              >
                {isCinematicPlaying ? '⏸' : '▶'}
              </button>
              <button
                onClick={() => {
                  if (engineRef.current) {
                    engineRef.current.cinematic.nextChapter();
                  }
                }}
                className="p-2 rounded-lg bg-stone-800 hover:bg-stone-700 text-xs"
                title="Next Stop"
              >
                ⏭
              </button>
              <button
                onClick={toggleCinematicMode}
                className="px-3 py-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-xs text-stone-300 font-medium ml-2"
              >
                Exit Tour
              </button>
            </div>
          </div>
          <p className="text-xs md:text-sm text-stone-300 leading-relaxed font-light">
            {currentChapter.narration}
          </p>
          <div className="w-full bg-stone-800 h-1 rounded-full mt-3 overflow-hidden">
            <div
              className="bg-amber-400 h-full transition-all duration-150"
              style={{ width: `${Math.min(100, Math.max(0, cinematicProgress * 100))}%` }}
            ></div>
          </div>
        </div>
      )}

      {/* Desktop Key Helper HUD */}
      {engineMode === 'interactive' && !isMobile && (
        <div className="absolute bottom-4 left-4 pointer-events-none z-10 hidden sm:flex items-center gap-3 bg-stone-900/60 backdrop-blur-sm px-3 py-1.5 rounded-xl border border-stone-800 text-[11px] text-stone-300">
          <span>
            <strong className="text-amber-400 font-mono">WASD</strong> Move
          </span>
          <span>•</span>
          <span>
            <strong className="text-amber-400 font-mono">SHIFT</strong> Sprint
          </span>
          <span>•</span>
          <span>
            <strong className="text-amber-400 font-mono">MOUSE</strong> Look
          </span>
          <span>•</span>
          <span>
            <strong className="text-amber-400 font-mono">E</strong> Interact
          </span>
          <span>•</span>
          <span>
            <strong className="text-amber-400 font-mono">V</strong> Camera
          </span>
        </div>
      )}

      {/* Mobile Touch Joystick Controls */}
      {isMobile && engineMode === 'interactive' && (
        <>
          {/* Virtual Joystick Touch Base */}
          <div
            ref={joystickBaseRef}
            className="absolute bottom-8 left-8 w-32 h-32 rounded-full bg-stone-900/75 backdrop-blur-md border-2 border-amber-500/40 flex items-center justify-center touch-none select-none z-30 pointer-events-auto shadow-2xl"
            onPointerDown={handleJoystickPointerDown}
            onPointerMove={handleJoystickPointerMove}
            onPointerUp={handleJoystickPointerUp}
            onPointerCancel={handleJoystickPointerUp}
          >
            {/* Directional Accent Markings */}
            <div className="absolute top-1.5 text-[9px] font-bold text-amber-500/60 pointer-events-none">▲</div>
            <div className="absolute bottom-1.5 text-[9px] font-bold text-amber-500/60 pointer-events-none">▼</div>
            <div className="absolute left-2 text-[9px] font-bold text-amber-500/60 pointer-events-none">◀</div>
            <div className="absolute right-2 text-[9px] font-bold text-amber-500/60 pointer-events-none">▶</div>
            <div className="w-14 h-14 rounded-full border border-amber-500/20 pointer-events-none"></div>

            {/* Draggable Knob Handle */}
            <div
              className="absolute w-14 h-14 rounded-full bg-gradient-to-tr from-amber-600 via-amber-500 to-amber-300 border-2 border-white/80 shadow-2xl flex items-center justify-center pointer-events-none transform transition-transform ease-out"
              style={{
                transform: `translate(${joystickOffset.x}px, ${joystickOffset.y}px)`
              }}
            >
              <div className="w-5 h-5 rounded-full bg-amber-800/40 border border-white/40"></div>
            </div>
          </div>

          {/* Quick Action Button for Mobile */}
          <div className="absolute bottom-8 right-8 flex flex-col gap-3 z-20 pointer-events-auto">
            {activePrompt && (
              <button
                onClick={handleTriggerInteraction}
                className="w-16 h-16 rounded-full bg-amber-500 active:bg-amber-600 text-stone-950 font-extrabold text-sm shadow-2xl flex flex-col items-center justify-center border-2 border-white"
              >
                <span>✋</span>
                <span className="text-[9px] uppercase tracking-wider">ACTION</span>
              </button>
            )}

            <button
              onClick={toggleCameraMode}
              className="w-12 h-12 rounded-full bg-stone-900/80 backdrop-blur-md text-amber-400 font-bold text-xs shadow-lg flex items-center justify-center border border-stone-700 self-end"
            >
              {isFirstPerson ? '1P' : '3P'}
            </button>
          </div>
        </>
      )}

      {/* Product Inspection & Shopping Cart Drawer Modal */}
      {selectedProduct && (
        <div className="absolute inset-0 bg-stone-950/70 backdrop-blur-md flex items-center justify-center p-4 z-40 animate-fade-in pointer-events-auto">
          <div className="bg-stone-900 border border-amber-500/40 rounded-3xl max-w-lg w-full p-6 text-stone-100 shadow-2xl relative max-h-[90vh] overflow-y-auto">
            {/* Close Modal */}
            <button
              onClick={() => setSelectedProduct(null)}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-stone-800 hover:bg-stone-700 flex items-center justify-center text-stone-400 hover:text-white transition-colors"
            >
              ✕
            </button>

            {/* Badge */}
            <div className="inline-block px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 font-bold text-[10px] uppercase tracking-wider mb-2">
              {selectedProduct.badgeText}
            </div>

            <h3 className="text-2xl font-serif font-extrabold text-amber-100 mb-1">
              {selectedProduct.name}
            </h3>
            <p className="text-xs text-stone-400 mb-4">{selectedProduct.subtitle}</p>

            {/* Rating */}
            <div className="flex items-center gap-2 mb-4 text-xs text-stone-300">
              <span className="text-amber-400 font-bold">★ {selectedProduct.rating}</span>
              <span>•</span>
              <span>({selectedProduct.reviewsCount} customer reviews)</span>
              <span>•</span>
              <span className="text-emerald-400 font-medium">In Stock at Farm</span>
            </div>

            <p className="text-xs text-stone-300 leading-relaxed mb-4">{selectedProduct.desc}</p>

            {/* Features List */}
            <div className="bg-stone-800/60 rounded-2xl p-3 mb-4 space-y-1.5 border border-stone-700/50">
              {selectedProduct.features.map((feat, idx) => (
                <div key={idx} className="flex items-start gap-2 text-xs text-amber-200/90">
                  <span className="text-amber-400">✓</span>
                  <span>{feat}</span>
                </div>
              ))}
            </div>

            {/* Size Selector */}
            <div className="mb-4">
              <label className="text-[11px] uppercase tracking-wider text-stone-400 font-bold block mb-2">
                Select Harvest Size:
              </label>
              <div className="flex gap-2">
                {Object.keys(selectedProduct.sizes).map((size) => (
                  <button
                    key={size}
                    onClick={() => setSelectedSize(size)}
                    className={`flex-1 py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                      selectedSize === size
                        ? 'bg-amber-500 text-stone-950 border-amber-400 shadow-md'
                        : 'bg-stone-800 text-stone-300 border-stone-700 hover:bg-stone-700'
                    }`}
                  >
                    <span>{size}</span>
                    <span className="block text-[10px] font-normal opacity-90">
                      ₹{selectedProduct.sizes[size]}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Price and Cart Actions */}
            <div className="pt-2 border-t border-stone-800 flex items-center justify-between gap-4">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-stone-400 block">
                  Total Price
                </span>
                <span className="text-2xl font-extrabold text-amber-400">
                  ₹{(selectedProduct.sizes[selectedSize] || 449) * productQty}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleAddToCart(false)}
                  className="px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-stone-950 font-bold text-xs uppercase tracking-wider shadow-lg transition-all"
                >
                  Add to Cart
                </button>
                <button
                  onClick={() => handleAddToCart(true)}
                  className="px-5 py-3 rounded-xl bg-stone-100 hover:bg-white active:scale-95 text-stone-950 font-bold text-xs uppercase tracking-wider shadow-lg transition-all"
                >
                  Buy Now
                </button>
              </div>
            </div>

            {/* Added Confirmation Banner */}
            {addedToast && (
              <div className="mt-4 p-3 bg-emerald-950/80 border border-emerald-500/50 rounded-xl text-center text-xs font-bold text-emerald-300 animate-pulse">
                ✓ Added to your real cart! You can view it in the classic cart drawer anytime.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
