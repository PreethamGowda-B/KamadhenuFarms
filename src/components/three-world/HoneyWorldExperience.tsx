'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  ShoppingBag,
  User,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Camera,
  Film,
  X,
  Plus,
  Minus,
  Check,
  Sparkles,
  ShieldCheck,
  Droplets,
  ArrowRight,
  Compass,
  RotateCcw
} from 'lucide-react';
import { ThreeEngine, EngineMode } from './engine/ThreeEngine';
import { AssetLoader } from './engine/AssetLoader';
import { InteractableObject } from './engine/InteractionSystem';
import { CinematicChapter } from './engine/CinematicDirector';
import { FarmZoneId } from './engine/WorldEnvironment';
import { PRODUCTS } from '@/lib/products';

type ProductId = 'p1' | 'p2' | 'p3' | 'p4';

interface ProductMeta {
  id: ProductId;
  name: string;
  subtitle: string;
  sizes: Record<string, number>;
  badgeText: string;
  rating: string;
  reviewsCount: number;
  highlights: { label: string; icon: 'sugar' | 'preservative' | 'antioxidant' }[];
  desc: string;
}

const SHOWROOM_PRODUCTS: Record<ProductId, ProductMeta> = {
  p1: {
    id: 'p1',
    name: PRODUCTS.p1.name,
    subtitle: PRODUCTS.p1.subtitle || 'Direct From Our Bee Boxes',
    sizes: PRODUCTS.p1.prices,
    badgeText: '100% Pure Raw Harvest',
    rating: '4.9',
    reviewsCount: 342,
    highlights: [
      { label: 'No Added Sugar', icon: 'sugar' },
      { label: 'No Preservatives', icon: 'preservative' },
      { label: 'Rich in Antioxidants', icon: 'antioxidant' }
    ],
    desc: '100% natural, unprocessed raw honey harvested directly from our Bangalore South apiaries (Est. 2016).'
  },
  p2: {
    id: 'p2',
    name: PRODUCTS.p2.name,
    subtitle: PRODUCTS.p2.subtitle || 'Nutrient-Rich Infusion',
    sizes: PRODUCTS.p2.prices,
    badgeText: 'Whole Nuts & Raw Honey',
    rating: '4.9',
    reviewsCount: 198,
    highlights: [
      { label: 'No Added Sugar', icon: 'sugar' },
      { label: 'Hand-Sorted Nuts', icon: 'preservative' },
      { label: 'Rich in Antioxidants', icon: 'antioxidant' }
    ],
    desc: 'Raw forest honey infused with whole California almonds, cashews, pistachios, and walnuts for daily vitality.'
  },
  p3: {
    id: 'p3',
    name: PRODUCTS.p3.name,
    subtitle: PRODUCTS.p3.subtitle || 'Built by Bees Inside Glass',
    sizes: PRODUCTS.p3.prices,
    badgeText: 'Artisanal Living Comb',
    rating: '5.0',
    reviewsCount: 86,
    highlights: [
      { label: 'No Added Sugar', icon: 'sugar' },
      { label: 'Edible Virgin Beeswax', icon: 'preservative' },
      { label: 'Rich in Propolis', icon: 'antioxidant' }
    ],
    desc: 'Honeybees naturally construct hexagonal comb inside the glass jar and cap each cell with pure raw nectar.'
  },
  p4: {
    id: 'p4',
    name: PRODUCTS.p4.name,
    subtitle: PRODUCTS.p4.subtitle || 'Straight From The Hive',
    sizes: PRODUCTS.p4.prices,
    badgeText: 'Virgin Honeycomb Block',
    rating: '4.9',
    reviewsCount: 112,
    highlights: [
      { label: '100% Unfiltered Comb', icon: 'sugar' },
      { label: 'Zero Heat Processing', icon: 'preservative' },
      { label: 'Rich in Live Enzymes', icon: 'antioxidant' }
    ],
    desc: 'Freshly cut virgin honeycomb slab packed straight from hive super frames with natural golden nectar.'
  }
};

const ZONE_META: Record<
  FarmZoneId,
  { label: string; title: string; desc: string; next?: FarmZoneId }
> = {
  entrance: {
    label: 'Entrance',
    title: 'Kamadhenu Heritage Gate',
    desc: 'Walk along the cobblestone path or click the wooden signpost to explore our farm.',
    next: 'apiary'
  },
  apiary: {
    label: 'Apiary',
    title: 'Apiary Zone',
    desc: 'Explore our Langstroth bee colonies, inspect honeycomb frames, and puff the smoker.',
    next: 'extraction'
  },
  extraction: {
    label: 'Extraction',
    title: 'Extraction Zone',
    desc: 'See how we spin and cold-extract pure raw honey in food-grade stainless centrifuges.',
    next: 'packaging'
  },
  packaging: {
    label: 'Packaging',
    title: 'Packaging Zone',
    desc: 'From gravity settling tanks to hygienic glass jar filling and golden sealing.',
    next: 'showroom'
  },
  showroom: {
    label: 'Showroom',
    title: 'Product Showroom',
    desc: 'Click or press [E] near any glass jar on the tasting counter to inspect & order.',
    next: 'entrance'
  }
};

export default function HoneyWorldExperience() {
  const [isActive, setIsActive] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingProgress, setLoadingProgress] = useState(25);
  const [engineMode, setEngineMode] = useState<EngineMode>('interactive');
  const [activeZone, setActiveZone] = useState<FarmZoneId>('entrance');
  const [isFirstPerson, setIsFirstPerson] = useState(false);
  const [isSoundMuted, setIsSoundMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cartCount, setCartCount] = useState(0);

  const [activePrompt, setActivePrompt] = useState<InteractableObject | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<ProductMeta | null>(null);
  const [selectedSize, setSelectedSize] = useState<string>('1kg');
  const [productQty, setProductQty] = useState<number>(1);
  const [addedToast, setAddedToast] = useState(false);

  const [currentChapter, setCurrentChapter] = useState<CinematicChapter | null>(null);
  const [cinematicProgress, setCinematicProgress] = useState<number>(0);
  const [isCinematicPlaying, setIsCinematicPlaying] = useState<boolean>(true);
  const [isMobile, setIsMobile] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<ThreeEngine | null>(null);

  const joystickBaseRef = useRef<HTMLDivElement>(null);
  const joystickTouchId = useRef<number | null>(null);
  const [joystickOffset, setJoystickOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // Sync live cart badge count from localStorage & script.js events
  useEffect(() => {
    const syncCartCount = () => {
      try {
        const raw = localStorage.getItem('kamadhenu_cart');
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) {
          const total = parsed.reduce((sum, item) => sum + (Number(item?.qty) || 1), 0);
          setCartCount(total);
        }
      } catch {
        setCartCount(0);
      }
    };

    syncCartCount();
    const onCartUpdate = (e: Event) => {
      const detailCount = (e as CustomEvent<{ count?: number }>).detail?.count;
      if (typeof detailCount === 'number') {
        setCartCount(detailCount);
      } else {
        syncCartCount();
      }
    };
    window.addEventListener('kamadhenu-cart-updated', onCartUpdate);
    window.addEventListener('storage', syncCartCount);
    return () => {
      window.removeEventListener('kamadhenu-cart-updated', onCartUpdate);
      window.removeEventListener('storage', syncCartCount);
    };
  }, []);

  // Detect Mobile / Tablet viewport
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

  // Body/html scroll lock while 3D world is open
  useEffect(() => {
    if (!isActive) return;
    document.documentElement.classList.add('khf-3d-active');
    document.body.classList.add('khf-3d-active');
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    return () => {
      document.documentElement.classList.remove('khf-3d-active');
      document.body.classList.remove('khf-3d-active');
    };
  }, [isActive]);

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
  }, []);

  // Global event bridge
  useEffect(() => {
    const handleTrigger = () => enter3DWorld();
    const handleReturn = () => returnToClassicWebsite();
    const handleInspect = (e: Event) => {
      const pid = (e as CustomEvent<{ productId?: ProductId }>).detail?.productId;
      if (pid && SHOWROOM_PRODUCTS[pid]) {
        const product = SHOWROOM_PRODUCTS[pid];
        const sizes = Object.keys(product.sizes);
        setSelectedProduct(product);
        setSelectedSize(sizes.includes('1kg') ? '1kg' : sizes[0]);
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

  // Initialize ThreeEngine
  useEffect(() => {
    if (!isActive || !canvasRef.current) return;

    try {
      const engine = new ThreeEngine({
        canvas: canvasRef.current,
        onHoverPrompt: (target) => setActivePrompt(target),
        onZoneChange: (zone) => setActiveZone(zone),
        onSelectProduct: (productId) => {
          const product = SHOWROOM_PRODUCTS[productId] || SHOWROOM_PRODUCTS.p1;
          const sizes = Object.keys(product.sizes);
          setSelectedProduct(product);
          setSelectedSize(sizes.includes('1kg') ? '1kg' : sizes[0]);
          setProductQty(1);
        },
        onCinematicChapter: (chapter, progress) => {
          setCurrentChapter(chapter);
          setCinematicProgress(progress);
        },
        onCinematicComplete: () => {
          setEngineMode('interactive');
          engineRef.current?.setMode('interactive');
        }
      });

      engineRef.current = engine;
      (window as unknown as { __threeEngine: ThreeEngine | null }).__threeEngine = engine;

      // Wait until initial GLTF models, rigged beekeeper & HDRI finish loading before hiding splash
      setIsLoading(true);
      setLoadingProgress(40);
      let splashCancelled = false;
      const midTimer = setTimeout(() => {
        if (!splashCancelled) setLoadingProgress(78);
      }, 350);

      AssetLoader.waitForPending(9500).then(() => {
        if (splashCancelled) return;
        setLoadingProgress(100);
        setTimeout(() => {
          if (!splashCancelled) setIsLoading(false);
        }, 180);
      });

      return () => {
        splashCancelled = true;
        clearTimeout(midTimer);
        (window as unknown as { __threeEngine: ThreeEngine | null }).__threeEngine = null;
        if (engineRef.current) {
          engineRef.current.dispose();
          engineRef.current = null;
        }
      };
    } catch (err) {
      console.error('Failed to initialize 3D Honey World Engine:', err);
      returnToClassicWebsite();
    }

    return () => {
      (window as unknown as { __threeEngine: ThreeEngine | null }).__threeEngine = null;
      if (engineRef.current) {
        engineRef.current.dispose();
        engineRef.current = null;
      }
    };
  }, [isActive, returnToClassicWebsite]);

  // [E] key interaction listener
  useEffect(() => {
    if (!isActive) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'KeyE' && engineRef.current && engineMode === 'interactive') {
        engineRef.current.character.playInspectGesture();
        engineRef.current.interaction.interact(engineRef.current.character.handsAnchor);
      } else if (e.code === 'Escape' && selectedProduct) {
        setSelectedProduct(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isActive, engineMode, selectedProduct]);

  const navigateToZone = (zone: FarmZoneId) => {
    if (!engineRef.current) return;
    setEngineMode('interactive');
    engineRef.current.navigateToZone(zone);
  };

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

  const toggleCameraMode = () => {
    if (!engineRef.current) return;
    setIsFirstPerson(engineRef.current.character.toggleCameraMode());
  };

  const toggleSound = () => {
    if (!engineRef.current) return;
    const muted = !isSoundMuted;
    setIsSoundMuted(muted);
    engineRef.current.sound.setMuted(muted);
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fullscreen unsupported or denied
    }
  };

  const updateJoystickPosition = (clientX: number, clientY: number) => {
    if (!joystickBaseRef.current) return;
    const rect = joystickBaseRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const dx = clientX - centerX;
    const dy = clientY - centerY;
    const maxRadius = rect.width * 0.36;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);

    const clampedX = Math.cos(angle) * clampedDist;
    const clampedY = Math.sin(angle) * clampedDist;
    setJoystickOffset({ x: clampedX, y: clampedY });

    if (engineRef.current) {
      const normX = clampedX / maxRadius;
      const normY = -clampedY / maxRadius;
      const isSprinting = clampedDist >= maxRadius * 0.88;
      engineRef.current.character.setMovementVector(normX, normY, isSprinting);
    }
  };

  const handleJoystickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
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
      } catch {}
      joystickTouchId.current = null;
      setJoystickOffset({ x: 0, y: 0 });
      engineRef.current?.character.setMovementVector(0, 0, false);
    }
  };

  const handleOpenCart = () => {
    const win = window as unknown as { openCart?: () => void };
    if (typeof win.openCart === 'function') {
      win.openCart();
    } else {
      returnToClassicWebsite();
    }
  };

  const handleOpenAccount = () => {
    const win = window as unknown as { openOrders?: () => void };
    if (typeof win.openOrders === 'function') {
      win.openOrders();
    } else {
      returnToClassicWebsite();
    }
  };

  const handleAddToCart = (openDrawer: boolean = false) => {
    if (!selectedProduct) return;
    const win = window as unknown as {
      addItemToCart?: (id: string, size: string, qty: number, openDrawer: boolean) => void;
      openCart?: () => void;
    };

    if (typeof win.addItemToCart === 'function') {
      win.addItemToCart(selectedProduct.id, selectedSize, productQty, openDrawer);
      if (openDrawer && typeof win.openCart === 'function') {
        win.openCart();
      }
    } else {
      // Direct localStorage fallback if classic script hasn't finished hydrating
      try {
        const raw = localStorage.getItem('kamadhenu_cart');
        const cart = raw ? JSON.parse(raw) : [];
        const unitPrice = selectedProduct.sizes[selectedSize] || Object.values(selectedProduct.sizes)[0];
        const existing = cart.find(
          (item: { id: string; size: string }) =>
            item.id === selectedProduct.id && item.size === selectedSize
        );
        if (existing) {
          existing.qty += productQty;
        } else {
          cart.push({
            id: selectedProduct.id,
            name: selectedProduct.name,
            size: selectedSize,
            price: unitPrice,
            qty: productQty
          });
        }
        localStorage.setItem('kamadhenu_cart', JSON.stringify(cart));
        const total = cart.reduce((s: number, i: { qty?: number }) => s + (Number(i.qty) || 1), 0);
        setCartCount(total);
      } catch {}
    }

    setAddedToast(true);
    setTimeout(() => setAddedToast(false), 2600);
  };

  if (!isActive) {
    return (
      <div className="fixed bottom-6 right-6 z-40">
        <button
          onClick={enter3DWorld}
          className="group flex items-center gap-3 px-5 py-3.5 rounded-full font-semibold text-xs md:text-sm text-amber-950 shadow-2xl transition-all duration-300 hover:scale-105 active:scale-95"
          style={{
            background: 'linear-gradient(135deg, #fef08a 0%, #f59e0b 50%, #d97706 100%)',
            boxShadow: '0 10px 25px -5px rgba(217, 119, 6, 0.45)',
            border: '1.5px solid rgba(255, 255, 255, 0.65)'
          }}
          aria-label="Enter 3D Honey World Experience"
        >
          <span className="text-lg">🐝</span>
          <span className="tracking-wide uppercase font-extrabold">ENTER 3D HONEY WORLD</span>
          <span className="text-[11px] bg-amber-950/20 px-2 py-0.5 rounded-full font-bold">
            EST. 2016
          </span>
        </button>
      </div>
    );
  }

  const activeZoneMeta = ZONE_META[activeZone];

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[1000] bg-[#1a120b] overflow-hidden select-none font-sans"
    >
      {/* 3D WebGL Canvas */}
      <canvas
        id="threeWorldCanvas"
        ref={canvasRef}
        tabIndex={0}
        onClick={(e) => (e.target as HTMLElement)?.focus?.()}
        className="w-full h-full block cursor-grab active:cursor-grabbing outline-none"
      />

      {/* Warm Loading Splash */}
      {isLoading && (
        <div className="absolute inset-0 bg-[#1c120a]/95 backdrop-blur-md flex flex-col items-center justify-center z-50 text-[#fdf6e7]">
          <div className="relative mb-5">
            <div className="w-16 h-16 border-4 border-amber-500/25 border-t-amber-400 rounded-full animate-spin" />
            <div className="absolute inset-0 flex items-center justify-center text-2xl">🍯</div>
          </div>
          <h2 className="text-2xl font-serif font-bold text-[#f7d996] tracking-wider mb-1">
            KAMADHENU HONEY FARMS
          </h2>
          <p className="text-xs text-amber-100/75 mb-5">
            Pure &amp; Natural • Trusted Since 2016 • Entering 3D Apiary Estate...
          </p>
          <div className="w-56 h-1.5 bg-stone-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-400 to-amber-600 transition-all duration-300"
              style={{ width: `${loadingProgress}%` }}
            />
          </div>
        </div>
      )}

      {/* Top Floating Header HUD (matching Reference Image, mobile flex-wrap safe) */}
      <div
        role="banner"
        className="absolute top-3 left-3 right-3 md:top-5 md:left-6 md:right-6 flex flex-wrap md:flex-nowrap items-start justify-between gap-2 md:gap-3 pointer-events-none z-20"
      >
        {/* Top-Left Brand Lockup */}
        <div className="order-1 pointer-events-auto flex items-center gap-2 bg-[#1e150e]/80 backdrop-blur-md px-3 py-1.5 md:px-3.5 md:py-2 rounded-2xl border border-amber-400/25 shadow-xl">
          <svg viewBox="0 0 36 36" className="w-7 h-7 md:w-8 md:h-8 shrink-0" aria-hidden="true">
            <ellipse cx="11" cy="14" rx="7" ry="4" transform="rotate(-24 11 14)" fill="#f7c863" opacity="0.9" />
            <ellipse cx="25" cy="14" rx="7" ry="4" transform="rotate(24 25 14)" fill="#f7c863" opacity="0.9" />
            <ellipse cx="18" cy="21" rx="5.5" ry="8" fill="#e5951a" />
            <rect x="13" y="17" width="10" height="2" rx="1" fill="#2b190b" />
            <rect x="13" y="21" width="10" height="2" rx="1" fill="#2b190b" />
            <circle cx="18" cy="11" r="3.5" fill="#2b190b" />
          </svg>
          <div>
            <div className="text-xs md:text-sm font-serif font-bold tracking-wider text-[#fdf5e2] leading-tight">
              KAMADHENU
            </div>
            <div className="text-[9px] md:text-[10px] tracking-[0.12em] uppercase text-amber-300/90 font-semibold">
              Honey Farms • Trusted Since 2016
            </div>
          </div>
        </div>

        {/* Center Floating Pill Nav + Quick Zone Selector */}
        <div className="order-3 w-full md:order-2 md:w-auto pointer-events-auto flex flex-col items-center gap-1.5 md:gap-2">
          <nav className="hidden md:flex items-center gap-1 bg-[#1e150e]/80 backdrop-blur-md px-2.5 py-1.5 rounded-full border border-amber-200/20 shadow-2xl text-xs font-medium text-[#f8efdc]">
            <button
              onClick={() => navigateToZone('entrance')}
              className={`px-3.5 py-1.5 rounded-full transition-colors ${
                activeZone === 'entrance'
                  ? 'bg-amber-500/25 text-amber-200'
                  : 'hover:bg-white/10 text-[#f8efdc]/90'
              }`}
            >
              Explore
            </button>
            <button
              onClick={toggleCinematicMode}
              className={`px-3.5 py-1.5 rounded-full transition-colors ${
                engineMode === 'cinematic'
                  ? 'bg-amber-500 text-[#1c1208] font-bold'
                  : 'hover:bg-white/10 text-[#f8efdc]/90'
              }`}
            >
              Our Process
            </button>
            <button
              onClick={() => navigateToZone('showroom')}
              className={`px-3.5 py-1.5 rounded-full transition-colors ${
                activeZone === 'showroom'
                  ? 'bg-amber-500/25 text-amber-200'
                  : 'hover:bg-white/10 text-[#f8efdc]/90'
              }`}
            >
              Products
            </button>
            <button
              onClick={returnToClassicWebsite}
              className="px-3.5 py-1.5 rounded-full hover:bg-white/10 text-[#f8efdc]/90 transition-colors"
            >
              About
            </button>
          </nav>

          {/* Compact Zone Pills for Instant Teleport on Desktop & Mobile */}
          <div className="flex items-center gap-1 bg-[#1e150e]/80 backdrop-blur-md p-1 rounded-full border border-amber-200/15 shadow-lg overflow-x-auto max-w-full">
            {(['entrance', 'apiary', 'extraction', 'packaging', 'showroom'] as FarmZoneId[]).map(
              (zoneId) => (
                <button
                  key={zoneId}
                  onClick={() => navigateToZone(zoneId)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-all ${
                    activeZone === zoneId
                      ? 'bg-amber-500 text-[#1b1107] shadow'
                      : 'text-[#efe4cc]/85 hover:bg-white/10'
                  }`}
                >
                  {ZONE_META[zoneId].label}
                </button>
              )
            )}
          </div>
        </div>

        {/* Top-Right Shopping Cart & Account Pills */}
        <div className="order-2 md:order-3 pointer-events-auto flex items-center gap-1.5 md:gap-2">
          <button
            onClick={handleOpenCart}
            className="relative flex items-center justify-center w-10 h-10 md:w-11 md:h-11 rounded-full bg-[#1e150e]/75 backdrop-blur-md border border-amber-200/20 text-[#fdf5e2] hover:bg-amber-500/25 transition-colors shadow-xl"
            aria-label="Open Shopping Cart"
            title="Shopping Cart"
          >
            <ShoppingBag className="w-4 h-4 md:w-5 md:h-5" />
            <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-amber-500 text-[#1c1208] text-[11px] font-extrabold flex items-center justify-center shadow">
              {cartCount}
            </span>
          </button>

          <button
            onClick={handleOpenAccount}
            className="flex items-center justify-center w-10 h-10 md:w-11 md:h-11 rounded-full bg-[#1e150e]/75 backdrop-blur-md border border-amber-200/20 text-[#fdf5e2] hover:bg-amber-500/25 transition-colors shadow-xl"
            aria-label="Orders & Account"
            title="Orders & Account"
          >
            <User className="w-4 h-4 md:w-5 md:h-5" />
          </button>

          <button
            id="returnToClassicBtn"
            onClick={returnToClassicWebsite}
            className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-full bg-[#1e150e]/75 backdrop-blur-md border border-amber-300/25 text-[11px] font-semibold text-amber-200 hover:bg-amber-500 hover:text-[#1c1208] transition-colors shadow-xl"
            title="Switch to Classic Storefront"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Classic</span>
          </button>
        </div>
      </div>

      {/* Active Zone Information Badge (matching Reference Zone Cards) */}
      {engineMode === 'interactive' && !selectedProduct && activeZone !== 'entrance' && (
        <div className="absolute top-28 right-4 md:right-6 pointer-events-auto z-20 max-w-xs bg-[#1b120b]/90 backdrop-blur-md border border-amber-400/30 rounded-2xl p-3.5 text-[#fdf6e6] shadow-2xl">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0 text-amber-400">
              <Compass className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold text-amber-300 tracking-wide">
                {activeZoneMeta.title}
              </div>
              <p className="text-[11px] text-[#e7dac1]/85 leading-snug mt-0.5">
                {activeZoneMeta.desc}
              </p>
              {activeZoneMeta.next && (
                <button
                  onClick={() => navigateToZone(activeZoneMeta.next!)}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 hover:text-amber-300"
                >
                  <span>Next: {ZONE_META[activeZoneMeta.next].label}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Contextual Interaction Pill or Bottom-Center Cinematic Tour Trigger */}
      {engineMode === 'interactive' && !selectedProduct && (
        <div className="pointer-events-auto">
          {activePrompt && (
            <div className="absolute bottom-32 md:bottom-16 left-1/2 -translate-x-1/2 z-20 max-w-[90vw]">
              <button
                onClick={() =>
                  engineRef.current?.interaction.interact(engineRef.current.character.handsAnchor)
                }
                className="flex items-center gap-2.5 px-5 py-2.5 rounded-full bg-[#1a110a]/90 backdrop-blur-md border border-amber-400/75 shadow-2xl text-amber-100 hover:bg-amber-500 hover:text-[#1b1006] transition-all hover:scale-105 active:scale-95"
              >
                <span className="px-2 py-0.5 rounded-md bg-amber-400 text-[#1b1006] font-mono font-extrabold text-[11px]">
                  E / CLICK
                </span>
                <span className="font-semibold text-xs md:text-sm">{activePrompt.actionPrompt}</span>
              </button>
            </div>
          )}
          {!activePrompt && (
            <div className="hidden md:block absolute bottom-6 left-1/2 -translate-x-1/2 z-20">
              <button
                onClick={toggleCinematicMode}
                className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#1a110a]/85 backdrop-blur-md border border-amber-400/45 shadow-xl text-amber-200 hover:bg-amber-500 hover:text-[#1b1006] transition-all text-xs font-bold tracking-wide"
              >
                <Film className="w-3.5 h-3.5 text-amber-400" />
                <span>Cinematic Tour</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Guided Cinematic Walkthrough Overlay */}
      {engineMode === 'cinematic' && currentChapter && (
        <div className="absolute bottom-6 left-4 right-4 md:left-1/4 md:right-1/4 pointer-events-auto z-20 bg-[#1a110a]/90 backdrop-blur-md border border-amber-500/35 rounded-3xl p-4 md:p-5 shadow-2xl text-[#fdf6e6]">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div>
              <span className="text-[10px] uppercase font-bold tracking-widest text-amber-400">
                {currentChapter.subtitle}
              </span>
              <h3 className="text-base md:text-lg font-bold font-serif text-amber-100">
                {currentChapter.title}
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => engineRef.current?.cinematic.prevChapter()}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs"
              >
                Prev
              </button>
              <button
                onClick={() => {
                  if (engineRef.current) {
                    setIsCinematicPlaying(engineRef.current.cinematic.togglePlay());
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-[#1a110a] font-bold text-xs"
              >
                {isCinematicPlaying ? 'Pause' : 'Play'}
              </button>
              <button
                onClick={() => engineRef.current?.cinematic.nextChapter()}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs"
              >
                Next
              </button>
              <button
                onClick={toggleCinematicMode}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs ml-1"
              >
                Exit
              </button>
            </div>
          </div>
          <p className="text-xs md:text-sm text-[#e6d7bd] leading-relaxed">
            {currentChapter.narration}
          </p>
          <div className="w-full bg-white/10 h-1 rounded-full mt-3 overflow-hidden">
            <div
              className="bg-amber-400 h-full transition-all duration-150"
              style={{ width: `${Math.min(100, Math.max(0, cinematicProgress * 100))}%` }}
            />
          </div>
        </div>
      )}

      {/* Bottom-Left Circular Virtual Joystick + Keyboard Hints (matching Reference Image) */}
      {engineMode === 'interactive' && (
        <div className="absolute bottom-5 left-4 md:bottom-6 md:left-6 flex flex-col items-start gap-2.5 z-20 pointer-events-none">
          <div
            ref={joystickBaseRef}
            className="pointer-events-auto relative w-24 h-24 md:w-28 md:h-28 rounded-full bg-[#1e150e]/45 backdrop-blur-md border border-white/30 flex items-center justify-center touch-none shadow-2xl cursor-pointer"
            onPointerDown={handleJoystickPointerDown}
            onPointerMove={handleJoystickPointerMove}
            onPointerUp={handleJoystickPointerUp}
            onPointerCancel={handleJoystickPointerUp}
            title="Drag to Move Beekeeper"
          >
            <div className="absolute top-1.5 text-[9px] text-white/60 pointer-events-none">▲</div>
            <div className="absolute bottom-1.5 text-[9px] text-white/60 pointer-events-none">▼</div>
            <div className="absolute left-2 text-[9px] text-white/60 pointer-events-none">◀</div>
            <div className="absolute right-2 text-[9px] text-white/60 pointer-events-none">▶</div>
            <div
              className="w-7 h-7 md:w-8 md:h-8 rounded-full bg-white/85 border-2 border-amber-400 shadow-lg pointer-events-none"
              style={{
                transform: `translate(${joystickOffset.x}px, ${joystickOffset.y}px)`
              }}
            />
          </div>

          {!isMobile && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 bg-[#160f09]/70 backdrop-blur-md px-3 py-1.5 rounded-xl border border-white/10 text-[11px] text-[#f5ebd6]/90">
                <span className="flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-[10px] font-bold">W</kbd>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-[10px] font-bold">A</kbd>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-[10px] font-bold">S</kbd>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-[10px] font-bold">D</kbd>
                  <span className="ml-0.5">Move</span>
                </span>
                <span className="opacity-40">•</span>
                <span>
                  <kbd className="px-1.5 py-0.5 rounded bg-white/15 font-mono text-[10px] font-bold mr-1">
                    Shift
                  </kbd>
                  Sprint
                </span>
                <span className="opacity-40">•</span>
                <span>Drag Look Around</span>
              </div>
              <div className="flex items-center gap-2 bg-[#1e150e]/75 backdrop-blur-md px-3 py-1.5 rounded-xl border border-amber-400/20 text-[11px] font-semibold text-amber-200">
                <span>Trusted Since 2016</span>
                <span className="opacity-40">•</span>
                <span>100% Natural</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom-Right Floating Utility Controls (Audio, Fullscreen, Camera, Tour) */}
      <div className="absolute bottom-5 right-4 md:bottom-6 md:right-6 flex flex-col gap-2.5 z-20 pointer-events-auto">
        {isMobile && activePrompt && engineMode === 'interactive' && !selectedProduct && (
          <button
            onClick={() =>
              engineRef.current?.interaction.interact(engineRef.current.character.handsAnchor)
            }
            className="w-14 h-14 rounded-full bg-amber-500 text-[#1b1006] font-extrabold text-[10px] shadow-2xl flex flex-col items-center justify-center border-2 border-white/80"
          >
            <span>TAP</span>
            <span>ACT</span>
          </button>
        )}

        <button
          onClick={toggleSound}
          className="w-10 h-10 md:w-11 md:h-11 rounded-full bg-[#1e150e]/75 backdrop-blur-md border border-white/20 text-[#fdf5e2] hover:bg-amber-500/30 flex items-center justify-center shadow-xl transition-colors"
          title={isSoundMuted ? 'Unmute Sound' : 'Mute Sound'}
          aria-label="Toggle Sound"
        >
          {isSoundMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          onClick={toggleCameraMode}
          className="w-10 h-10 md:w-11 md:h-11 rounded-full bg-[#1e150e]/75 backdrop-blur-md border border-white/20 text-[#fdf5e2] hover:bg-amber-500/30 flex items-center justify-center shadow-xl transition-colors"
          title={`Switch Camera (${isFirstPerson ? '1st Person' : '3rd Person'})`}
          aria-label="Toggle Camera Perspective"
        >
          <Camera className="w-4 h-4" />
        </button>

        <button
          onClick={toggleCinematicMode}
          className={`w-10 h-10 md:w-11 md:h-11 rounded-full backdrop-blur-md border flex items-center justify-center shadow-xl transition-colors ${
            engineMode === 'cinematic'
              ? 'bg-amber-500 text-[#1b1006] border-amber-300'
              : 'bg-[#1e150e]/75 border-white/20 text-[#fdf5e2] hover:bg-amber-500/30'
          }`}
          title="Guided Farm Tour"
          aria-label="Toggle Guided Tour"
        >
          <Film className="w-4 h-4" />
        </button>

        <button
          onClick={toggleFullscreen}
          className="w-10 h-10 md:w-11 md:h-11 rounded-full bg-[#1e150e]/75 backdrop-blur-md border border-white/20 text-[#fdf5e2] hover:bg-amber-500/30 flex items-center justify-center shadow-xl transition-colors"
          title="Toggle Fullscreen"
          aria-label="Toggle Fullscreen"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Interactive Product Details & Shopping Panel (matching Bottom-Right Reference Card) */}
      {selectedProduct && (
        <div className="absolute inset-0 md:inset-auto md:bottom-8 md:right-20 z-40 flex items-end md:items-center justify-center p-4 pointer-events-auto bg-black/50 md:bg-transparent backdrop-blur-sm md:backdrop-blur-none">
          <div
            className="relative w-full max-w-sm backdrop-blur-xl border border-amber-400/40 rounded-3xl p-5 md:p-6 text-[#fdf6e6] shadow-2xl max-h-[88vh] overflow-y-auto"
            style={{ backgroundColor: 'rgba(26, 17, 10, 0.94)' }}
          >
            <button
              onClick={() => setSelectedProduct(null)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#fdf6e6]/80"
              aria-label="Close Product Details"
            >
              <X className="w-4 h-4" />
            </button>

            <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/35 text-amber-300 text-[10px] font-bold uppercase tracking-wider mb-2">
              {selectedProduct.badgeText}
            </span>

            <div className="flex items-start gap-3 mb-2">
              <img
                src={
                  selectedProduct.id === 'p3'
                    ? '/assets/opt/chatgpt_image_jun_13_2026_07_29_45_pm.webp'
                    : selectedProduct.id === 'p4'
                      ? '/assets/opt/chatgpt_image_jun_13_2026_07_39_22_pm.webp'
                      : `/${PRODUCTS[selectedProduct.id].image}`
                }
                alt={selectedProduct.name}
                className="w-16 h-16 rounded-2xl object-cover border border-amber-400/30 shrink-0 shadow-lg"
              />
              <div>
                <h3 className="text-xl md:text-2xl font-serif font-bold text-[#fef6e4] pr-7 leading-tight">
                  {selectedProduct.name}
                </h3>
                <div className="text-[10px] uppercase tracking-wider text-amber-300/80 font-semibold mt-0.5">
                  Trusted Since 2016
                </div>
              </div>
            </div>

            <div className="flex items-baseline gap-1.5 mt-1.5 mb-2">
              <span className="text-2xl font-extrabold text-amber-400">
                ₹{selectedProduct.sizes[selectedSize] ?? Object.values(selectedProduct.sizes)[0]}
              </span>
              <span className="text-xs text-[#e7dac1]/70">/ {selectedSize}</span>
            </div>

            <p className="text-xs text-[#e7dac1]/85 leading-relaxed mb-4">
              {selectedProduct.desc}
            </p>

            {/* Purity Highlights */}
            <div className="space-y-2 mb-4 border-y border-white/10 py-3">
              {selectedProduct.highlights.map((h, i) => (
                <div key={i} className="flex items-center gap-2.5 text-xs text-[#fdf6e6]">
                  <span className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                    {h.icon === 'sugar' && <ShieldCheck className="w-3.5 h-3.5" />}
                    {h.icon === 'preservative' && <Droplets className="w-3.5 h-3.5" />}
                    {h.icon === 'antioxidant' && <Sparkles className="w-3.5 h-3.5" />}
                  </span>
                  <span>{h.label}</span>
                </div>
              ))}
            </div>

            {/* Jar Weight Selector */}
            <div className="mb-4">
              <div className="text-[10px] uppercase tracking-wider text-amber-200/70 font-bold mb-1.5">
                Select Pack Size
              </div>
              <div className="flex gap-2">
                {Object.keys(selectedProduct.sizes).map((size) => (
                  <button
                    key={size}
                    onClick={() => setSelectedSize(size)}
                    className={`flex-1 py-2 px-2.5 rounded-xl border text-xs font-bold transition-all ${
                      selectedSize === size
                        ? 'bg-amber-500 text-[#1a1109] border-amber-400 shadow'
                        : 'bg-white/5 text-[#fdf6e6]/85 border-white/15 hover:bg-white/10'
                    }`}
                  >
                    <div>{size}</div>
                    <div className="text-[10px] font-normal opacity-90">
                      ₹{selectedProduct.sizes[size]}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Quantity Stepper + Add to Cart */}
            <div className="flex items-center gap-3 mb-3">
              <div className="flex items-center bg-white/10 border border-white/15 rounded-xl px-2 py-1.5">
                <button
                  onClick={() => setProductQty((q) => Math.max(1, q - 1))}
                  className="p-1 text-amber-300 hover:text-white"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 text-center text-sm font-bold">{productQty}</span>
                <button
                  onClick={() => setProductQty((q) => Math.min(10, q + 1))}
                  className="p-1 text-amber-300 hover:text-white"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                onClick={() => handleAddToCart(false)}
                className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-[#1a1109] font-extrabold text-xs uppercase tracking-wider shadow-lg transition-all"
              >
                Add to Cart
              </button>
            </div>

            <button
              onClick={() => handleAddToCart(true)}
              className="w-full py-2.5 px-4 rounded-xl bg-[#fdf5e2] hover:bg-white text-[#1a1109] font-bold text-xs uppercase tracking-wider transition-all"
            >
              Buy Now • ₹
              {(selectedProduct.sizes[selectedSize] ?? Object.values(selectedProduct.sizes)[0]) *
                productQty}
            </button>

            {addedToast && (
              <div className="mt-3 p-2.5 rounded-xl bg-emerald-950/85 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5">
                <Check className="w-4 h-4" />
                <span>Added to your Kamadhenu cart!</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
