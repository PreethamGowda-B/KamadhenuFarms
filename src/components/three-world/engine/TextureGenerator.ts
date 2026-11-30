import * as THREE from 'three';

/**
 * Advanced procedural PBR texture generator using HTML5 Canvas.
 * Generates photorealistic high-resolution PBR textures with specular, bump and roughness simulation.
 */
export class TextureGenerator {
  private static cache: Map<string, THREE.CanvasTexture> = new Map();

  private static createTexture(
    key: string,
    width: number,
    height: number,
    drawFn: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
  ): THREE.CanvasTexture {
    if (typeof document === 'undefined') {
      return new THREE.CanvasTexture({} as HTMLCanvasElement);
    }
    if (this.cache.has(key)) {
      return this.cache.get(key)!.clone();
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawFn(ctx, width, height);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    this.cache.set(key, texture);
    return texture;
  }

  /**
   * Photorealistic meadow turf & red loam soil texture (Karnataka agro-climate)
   */
  public static createGrassTexture(): THREE.CanvasTexture {
    return this.createTexture('grass_photoreal', 1024, 1024, (ctx, w, h) => {
      // 1. Base deep meadow green with red loam earthy undertones
      const bgGrad = ctx.createLinearGradient(0, 0, w, h);
      bgGrad.addColorStop(0, '#2d5a22');
      bgGrad.addColorStop(0.5, '#264e1c');
      bgGrad.addColorStop(1, '#1e3e16');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Earthy humus and organic soil patches
      ctx.fillStyle = '#4a3319';
      for (let i = 0; i < 40; i++) {
        const px = Math.random() * w;
        const py = Math.random() * h;
        const rad = 25 + Math.random() * 60;
        const grad = ctx.createRadialGradient(px, py, 2, px, py, rad);
        grad.addColorStop(0, 'rgba(74, 51, 25, 0.55)');
        grad.addColorStop(0.7, 'rgba(60, 42, 20, 0.2)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Dense grass blades with varied color gradients
      const bladeColors = ['#498a33', '#3a7228', '#5ca842', '#6ebc4e', '#315f21', '#88a834', '#b59e35'];
      for (let i = 0; i < 65000; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const length = 4 + Math.random() * 9;
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.9;
        ctx.strokeStyle = bladeColors[Math.floor(Math.random() * bladeColors.length)];
        ctx.lineWidth = 1 + Math.random() * 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
        ctx.stroke();
      }

      // 4. Wildflower florets (dandelion gold, white clover, red clover)
      for (let i = 0; i < 450; i++) {
        const fx = Math.random() * w;
        const fy = Math.random() * h;
        const ftype = Math.random();
        if (ftype > 0.6) {
          // Yellow dandelion
          ctx.fillStyle = '#ffd13b';
          ctx.beginPath();
          ctx.arc(fx, fy, 2.5 + Math.random() * 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (ftype > 0.25) {
          // White clover
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.arc(fx, fy, 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Blue wild chicory
          ctx.fillStyle = '#93c5fd';
          ctx.beginPath();
          ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });
  }

  /**
   * Weathered rustic flagstone cobblestone pathway
   */
  public static createCobblestoneTexture(): THREE.CanvasTexture {
    return this.createTexture('cobblestone_photoreal', 1024, 1024, (ctx, w, h) => {
      // Base dark earthy mortar
      ctx.fillStyle = '#26211c';
      ctx.fillRect(0, 0, w, h);

      // Irregular rustic stone layout
      const cols = 8;
      const rows = 12;
      const stoneW = w / cols;
      const stoneH = h / rows;

      for (let r = 0; r < rows; r++) {
        const rowOffset = (r % 2 === 0) ? 0 : stoneW * 0.5;
        for (let c = -1; c < cols + 1; c++) {
          const sx = c * stoneW + rowOffset + (Math.random() - 0.5) * 6;
          const sy = r * stoneH + (Math.random() - 0.5) * 6;
          const sw = stoneW - 8 + (Math.random() - 0.5) * 6;
          const sh = stoneH - 8 + (Math.random() - 0.5) * 6;

          // Stone base tone
          const stoneHue = 35 + (Math.random() - 0.5) * 15;
          const stoneSat = 15 + Math.random() * 15;
          const stoneLum = 45 + Math.random() * 20;
          ctx.fillStyle = `hsl(${stoneHue}, ${stoneSat}%, ${stoneLum}%)`;

          // Rounded flagstone
          ctx.beginPath();
          ctx.roundRect(sx, sy, sw, sh, [12, 12, 10, 10]);
          ctx.fill();

          // Stone chiseled bevel edge highlight
          ctx.strokeStyle = `rgba(255, 255, 255, 0.22)`;
          ctx.lineWidth = 2.5;
          ctx.stroke();

          // Surface mineral mottling and micro-cracks
          ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
          for (let p = 0; p < 35; p++) {
            ctx.beginPath();
            ctx.arc(sx + Math.random() * sw, sy + Math.random() * sh, 1 + Math.random() * 3, 0, Math.PI * 2);
            ctx.fill();
          }

          // Moss in crevice joints
          if (Math.random() > 0.45) {
            ctx.fillStyle = 'rgba(46, 85, 30, 0.75)';
            ctx.beginPath();
            ctx.arc(sx + sw + 2, sy + sh * 0.5, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    });
  }

  /**
   * Natural oak, cedar, or weathered teakwood grain
   */
  public static createWoodTexture(tint: 'pine' | 'cedar' | 'oak' = 'oak'): THREE.CanvasTexture {
    return this.createTexture(`wood_${tint}_photoreal`, 1024, 1024, (ctx, w, h) => {
      let baseColor = '#9c6644';
      let darkGrain = '#633c24';
      let knotColor = '#422413';

      if (tint === 'pine') {
        baseColor = '#dcb17a';
        darkGrain = '#b58548';
        knotColor = '#7a5124';
      } else if (tint === 'cedar') {
        baseColor = '#bd5c3b';
        darkGrain = '#7d351e';
        knotColor = '#4f1e0f';
      }

      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, w, h);

      // Fine parallel natural growth rings
      ctx.lineWidth = 1.2;
      for (let y = 0; y < h; y += 3) {
        const wave = Math.sin(y * 0.02) * 25 + Math.cos(y * 0.008) * 15;
        ctx.strokeStyle = darkGrain;
        ctx.globalAlpha = 0.25 + (Math.sin(y * 0.08) * 0.15);
        ctx.beginPath();
        ctx.moveTo(0, y + wave);
        ctx.bezierCurveTo(w * 0.33, y + wave + 12, w * 0.66, y + wave - 8, w, y + wave);
        ctx.stroke();
      }
      ctx.globalAlpha = 1.0;

      // Realistic tree branch knots
      for (let k = 0; k < 4; k++) {
        const kx = 180 + k * 240 + (Math.random() - 0.5) * 80;
        const ky = 200 + k * 200 + (Math.random() - 0.5) * 100;
        for (let r = 35; r > 2; r -= 3) {
          ctx.strokeStyle = knotColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(kx, ky, r * 1.5, r, Math.PI / 12, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    });
  }

  /**
   * Gnarled organic tree bark texture
   */
  public static createBarkTexture(): THREE.CanvasTexture {
    return this.createTexture('bark_photoreal', 512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#3a271d';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#22150e';
      for (let x = 0; x < w; x += 12) {
        for (let y = 0; y < h; y += 6) {
          const furrowW = 4 + Math.sin(y * 0.05 + x) * 3;
          ctx.fillRect(x, y, furrowW, 6);
        }
      }

      // Lichen & moss specks
      ctx.fillStyle = 'rgba(110, 140, 75, 0.4)';
      for (let i = 0; i < 300; i++) {
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h, 1.5 + Math.random() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  /**
   * Photorealistic hexagonal honeycomb lattice with glistening raw honey centers and wax capping
   */
  public static createHoneycombTexture(): THREE.CanvasTexture {
    return this.createTexture('honeycomb_photoreal', 1024, 1024, (ctx, w, h) => {
      // Golden honey foundation base
      ctx.fillStyle = '#b45309';
      ctx.fillRect(0, 0, w, h);

      const r = 26; // Hexagon radius
      const hexH = Math.sqrt(3) * r;
      const hexW = 2 * r;

      const drawHex = (cx: number, cy: number, isCapped: boolean) => {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = (i * Math.PI) / 3;
          const x = cx + r * Math.cos(angle);
          const y = cy + r * Math.sin(angle);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();

        if (isCapped) {
          // Creamy opaque beeswax capping
          ctx.fillStyle = '#fef08a';
          ctx.fill();
          ctx.strokeStyle = '#eab308';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        } else {
          // Liquid raw honey with meniscus reflection
          const honeyGrad = ctx.createRadialGradient(cx, cy, 3, cx, cy, r);
          honeyGrad.addColorStop(0, '#fde047');
          honeyGrad.addColorStop(0.6, '#f59e0b');
          honeyGrad.addColorStop(1, '#b45309');
          ctx.fillStyle = honeyGrad;
          ctx.fill();

          // Cell wall
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 3.2;
          ctx.stroke();

          // White highlight sparkle on liquid honey surface
          ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
          ctx.beginPath();
          ctx.ellipse(cx - 5, cy - 6, 4, 2, -Math.PI / 4, 0, Math.PI * 2);
          ctx.fill();
        }
      };

      for (let y = -hexH; y < h + hexH * 2; y += hexH) {
        let isRowOffset = false;
        for (let x = -hexW; x < w + hexW * 2; x += hexW * 0.75) {
          const cy = y + (isRowOffset ? hexH * 0.5 : 0);
          const isCapped = Math.random() > 0.45;
          drawHex(x, cy, isCapped);
          isRowOffset = !isRowOffset;
        }
      }
    });
  }

  /**
   * Brushed industrial stainless steel (food-grade 304/316)
   */
  public static createStainlessSteelTexture(): THREE.CanvasTexture {
    return this.createTexture('stainless_steel_photoreal', 1024, 1024, (ctx, w, h) => {
      ctx.fillStyle = '#e5e7eb';
      ctx.fillRect(0, 0, w, h);

      // Fine horizontal brushed grain
      for (let y = 0; y < h; y += 1) {
        const val = 210 + Math.floor(Math.random() * 42);
        ctx.strokeStyle = `rgb(${val}, ${val + 2}, ${val + 5})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Vertical anisotropic specular reflection band
      const specGrad = ctx.createLinearGradient(0, 0, w, 0);
      specGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      specGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.28)');
      specGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.45)');
      specGrad.addColorStop(0.65, 'rgba(255, 255, 255, 0.25)');
      specGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = specGrad;
      ctx.fillRect(0, 0, w, h);
    });
  }

  /**
   * Product label texture for 3D jar bottles with gold foil embossing & Kamadhenu shield crest
   */
  public static createProductLabelTexture(
    title: string,
    subtitle: string,
    weight: string = '500g'
  ): THREE.CanvasTexture {
    return this.createTexture(`label_${title}_${weight}`, 1024, 640, (ctx, w, h) => {
      // Clear transparent background outside shield border
      ctx.clearRect(0, 0, w, h);

      // Warm ivory label card with scalloped/chamfered corners
      const pad = 28;
      const r = 46;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pad + r, pad);
      ctx.lineTo(w - pad - r, pad);
      ctx.quadraticCurveTo(w - pad, pad, w - pad, pad + r);
      ctx.lineTo(w - pad, h - pad - r);
      ctx.quadraticCurveTo(w - pad, h - pad, w - pad - r, h - pad);
      ctx.lineTo(pad + r, h - pad);
      ctx.quadraticCurveTo(pad, h - pad, pad, h - pad - r);
      ctx.lineTo(pad, pad + r);
      ctx.quadraticCurveTo(pad, pad, pad + r, pad);
      ctx.closePath();

      const paperGrad = ctx.createLinearGradient(0, 0, 0, h);
      paperGrad.addColorStop(0, '#fffdf7');
      paperGrad.addColorStop(0.5, '#fbf4e4');
      paperGrad.addColorStop(1, '#f3e6ca');
      ctx.fillStyle = paperGrad;
      ctx.fill();

      // Double gold foil border
      ctx.strokeStyle = '#c58b28';
      ctx.lineWidth = 10;
      ctx.stroke();

      ctx.strokeStyle = '#e6b85c';
      ctx.lineWidth = 3;
      ctx.strokeRect(pad + 18, pad + 18, w - (pad + 18) * 2, h - (pad + 18) * 2);
      ctx.restore();

      // Golden Bee Emblem at Top Center
      this.drawBeeCrest(ctx, w / 2, 108, 1.1);

      // Brand Title
      ctx.fillStyle = '#3e2310';
      ctx.font = 'bold 42px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('KAMADHENU', w / 2, 178);
      ctx.font = 'bold 28px Georgia, serif';
      ctx.fillStyle = '#6f4219';
      ctx.fillText('HONEY FARMS', w / 2, 214);

      // Decorative Gold Divider
      ctx.strokeStyle = '#d49a35';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(w * 0.18, 238);
      ctx.lineTo(w * 0.82, 238);
      ctx.stroke();

      // Product Name (large crisp serif)
      ctx.fillStyle = '#241307';
      ctx.font = 'bold 64px Georgia, serif';
      ctx.fillText(title, w / 2, 326);

      // Subtitle
      ctx.fillStyle = '#7c4a1e';
      ctx.font = 'italic 30px Georgia, serif';
      ctx.fillText(subtitle, w / 2, 376);

      // Weight Pill
      ctx.fillStyle = '#4a2b13';
      ctx.font = 'bold 34px Georgia, serif';
      ctx.fillText(weight, w / 2, 444);

      // Est. 2016 Footer
      ctx.fillStyle = '#8b5e34';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('PURE & NATURAL • TRUSTED SINCE 2016', w / 2, 520);
    });
  }

  /**
   * Helper to draw crisp golden bee emblem on canvas textures
   */
  private static drawBeeCrest(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number = 1
  ): void {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Translucent golden wings
    ctx.fillStyle = 'rgba(245, 196, 81, 0.85)';
    ctx.strokeStyle = '#6b3e12';
    ctx.lineWidth = 2;
    [-1, 1].forEach((dir) => {
      ctx.save();
      ctx.scale(dir, 1);
      ctx.beginPath();
      ctx.ellipse(20, -8, 18, 9, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(15, 5, 12, 6, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    // Abdomen & Thorax
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.ellipse(0, 8, 10, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Stripes
    ctx.fillStyle = '#2d1b0e';
    [-2, 5, 12].forEach((sy) => {
      ctx.fillRect(-8, sy, 16, 3.5);
    });

    // Head & Antennae
    ctx.fillStyle = '#3b210e';
    ctx.beginPath();
    ctx.arc(0, -10, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3b210e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-3, -15);
    ctx.quadraticCurveTo(-9, -24, -14, -22);
    ctx.moveTo(3, -15);
    ctx.quadraticCurveTo(9, -24, 14, -22);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Warm sandstone/limestone stacked fieldstone masonry texture for entrance pillars & walls
   */
  public static createFieldstoneMasonryTexture(): {
    map: THREE.CanvasTexture;
    bumpMap: THREE.CanvasTexture;
  } {
    const map = this.createTexture('fieldstone_diff', 1024, 1024, (ctx, w, h) => {
      // Mortar base
      ctx.fillStyle = '#9b8b76';
      ctx.fillRect(0, 0, w, h);

      const rows = 9;
      const rowH = h / rows;
      for (let r = 0; r < rows; r++) {
        let x = r % 2 === 0 ? 0 : -70;
        while (x < w) {
          const stoneW = 135 + Math.random() * 110;
          const stoneH = rowH - 12;
          const sy = r * rowH + 6;
          const sx = x + 6;

          const hue = 32 + (Math.random() - 0.5) * 10;
          const sat = 24 + Math.random() * 14;
          const lum = 56 + Math.random() * 18;
          ctx.fillStyle = `hsl(${hue}, ${sat}%, ${lum}%)`;

          ctx.beginPath();
          ctx.roundRect(sx, sy, stoneW - 10, stoneH, 12);
          ctx.fill();

          // Warm top bevel highlight & bottom shadow
          ctx.strokeStyle = 'rgba(255, 245, 224, 0.35)';
          ctx.lineWidth = 3;
          ctx.stroke();

          // Mineral speckles
          for (let s = 0; s < 35; s++) {
            ctx.fillStyle = Math.random() > 0.5 ? 'rgba(62,43,24,0.12)' : 'rgba(255,248,230,0.14)';
            ctx.beginPath();
            ctx.arc(sx + Math.random() * (stoneW - 14), sy + Math.random() * stoneH, 1.5 + Math.random() * 4, 0, Math.PI * 2);
            ctx.fill();
          }
          x += stoneW;
        }
      }
    });

    const bumpMap = this.createTexture('fieldstone_bump', 512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#202020';
      ctx.fillRect(0, 0, w, h);
      const rows = 9;
      const rowH = h / rows;
      for (let r = 0; r < rows; r++) {
        let x = r % 2 === 0 ? 0 : -35;
        while (x < w) {
          const stoneW = 70 + Math.random() * 52;
          const stoneH = rowH - 6;
          ctx.fillStyle = `rgb(${175 + Math.floor(Math.random() * 55)},${175 + Math.floor(Math.random() * 55)},${175 + Math.floor(Math.random() * 55)})`;
          ctx.beginPath();
          ctx.roundRect(x + 3, r * rowH + 3, stoneW - 5, stoneH, 6);
          ctx.fill();
          x += stoneW;
        }
      }
    });

    return { map, bumpMap };
  }

  /**
   * Carved dark-walnut Entrance Arch Signboard texture matching reference image
   */
  public static createArchSignboardTexture(): THREE.CanvasTexture {
    return this.createTexture('arch_signboard_heritage', 1024, 384, (ctx, w, h) => {
      // Rich dark walnut timber plank background
      const woodGrad = ctx.createLinearGradient(0, 0, w, h);
      woodGrad.addColorStop(0, '#4e2c15');
      woodGrad.addColorStop(0.5, '#5c351a');
      woodGrad.addColorStop(1, '#3d210f');
      ctx.fillStyle = woodGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle horizontal plank grain lines
      for (let y = 0; y < h; y += 4) {
        ctx.strokeStyle = y % 96 < 4 ? 'rgba(20, 10, 4, 0.55)' : 'rgba(30, 14, 5, 0.16)';
        ctx.lineWidth = y % 96 < 4 ? 3 : 1.2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + Math.sin(y * 0.04) * 3);
        ctx.stroke();
      }

      // Carved inner beveled border
      ctx.strokeStyle = '#c8913a';
      ctx.lineWidth = 4;
      ctx.strokeRect(20, 20, w - 40, h - 40);

      // Golden Bee Emblem on Top
      this.drawBeeCrest(ctx, w / 2, 74, 1.15);

      // Crisp warm-ivory engraved typography
      ctx.fillStyle = '#fdf4df';
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      ctx.font = 'bold 72px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('KAMADHENU', w / 2, 186);

      ctx.font = 'bold 54px Georgia, serif';
      ctx.fillText('HONEY FARMS', w / 2, 254);

      ctx.shadowBlur = 3;
      ctx.fillStyle = '#f3d08a';
      ctx.font = '600 28px Georgia, serif';
      ctx.fillText('Pure & Natural  •  Trusted Since 2016', w / 2, 322);
    });
  }

  /**
   * Carved wooden directional signpost plank texture
   */
  public static createSignpostPlankTexture(label: string, iconChar: string): THREE.CanvasTexture {
    return this.createTexture(`signplank_${label}`, 512, 128, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#5a3418');
      grad.addColorStop(0.5, '#6b3e1d');
      grad.addColorStop(1, '#472711');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Wood grain
      for (let y = 0; y < h; y += 4) {
        ctx.strokeStyle = 'rgba(22, 11, 4, 0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Gold trim border
      ctx.strokeStyle = '#d49b3b';
      ctx.lineWidth = 3;
      ctx.strokeRect(8, 8, w - 16, h - 16);

      // Golden emblem circle on left
      ctx.fillStyle = '#e5a93b';
      ctx.beginPath();
      ctx.arc(62, h / 2, 26, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#3b1f0b';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(iconChar, 62, h / 2 + 2);

      // Label text
      ctx.fillStyle = '#fef6e4';
      ctx.font = 'bold 42px Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText(label, 108, h / 2 + 2);
    });
  }

  /**
   * Showroom Backlit Ivory Wall Heritage Crest Texture
   */
  public static createShowroomWallTexture(): THREE.CanvasTexture {
    return this.createTexture('showroom_wall_crest', 1024, 768, (ctx, w, h) => {
      // Warm sunlit ivory plaster gradient
      const bg = ctx.createRadialGradient(w / 2, h * 0.45, 40, w / 2, h * 0.45, w * 0.58);
      bg.addColorStop(0, '#fffaf0');
      bg.addColorStop(0.55, '#f6ebd5');
      bg.addColorStop(1, '#e7d4b3');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Bee crest
      this.drawBeeCrest(ctx, w / 2, 235, 1.8);

      // Brand Typography
      ctx.fillStyle = '#331d0e';
      ctx.font = 'bold 68px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('KAMADHENU', w / 2, 375);

      ctx.font = '600 44px Georgia, serif';
      ctx.fillStyle = '#4f2f17';
      ctx.fillText('HONEY FARMS', w / 2, 435);

      ctx.fillStyle = '#8b5e34';
      ctx.font = 'bold 22px Georgia, serif';
      ctx.fillText('PURE & NATURAL  •  TRUSTED SINCE 2016', w / 2, 495);
    });
  }

  /**
   * Maps a cropped region of an actual product packaging photo from public/assets
   * directly onto 3D showroom packaging (preserving real brand labels without invention).
   */
  public static createRealPackagingLabelTexture(
    key: string,
    imageUrl: string,
    crop: { sx: number; sy: number; sw: number; sh: number },
    fallbackTitle: string,
    fallbackSubtitle: string,
    fallbackWeight: string
  ): THREE.CanvasTexture {
    if (typeof document === 'undefined') {
      return new THREE.CanvasTexture({} as HTMLCanvasElement);
    }
    if (this.cache.has(key)) {
      return this.cache.get(key)!.clone();
    }

    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;

    if (ctx) {
      // Immediate warm fallback label until the actual packaging image loads
      ctx.fillStyle = '#fbf4e4';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = '#c58b28';
      ctx.lineWidth = 10;
      ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32);
      ctx.fillStyle = '#331d0e';
      ctx.font = 'bold 34px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('KAMADHENU HONEY FARMS', canvas.width / 2, 110);
      ctx.font = 'bold 48px Georgia, serif';
      ctx.fillText(fallbackTitle, canvas.width / 2, 230);
      ctx.fillStyle = '#7c4a1e';
      ctx.font = 'italic 26px Georgia, serif';
      ctx.fillText(fallbackSubtitle, canvas.width / 2, 290);
      ctx.fillStyle = '#4a2b13';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(`${fallbackWeight} • TRUSTED SINCE 2016`, canvas.width / 2, 390);
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const sx = Math.floor(img.naturalWidth * crop.sx);
      const sy = Math.floor(img.naturalHeight * crop.sy);
      const sw = Math.floor(img.naturalWidth * crop.sw);
      const sh = Math.floor(img.naturalHeight * crop.sh);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      tex.needsUpdate = true;
    };
    img.src = encodeURI(imageUrl);

    this.cache.set(key, tex);
    return tex;
  }

  /**
   * Fine woven hexagonal screen mesh alpha texture for the beekeeper veil
   */
  public static createVeilMeshTexture(): THREE.CanvasTexture {
    return this.createTexture('beekeeper_veil_mesh', 256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(20, 24, 30, 0.9)';
      ctx.lineWidth = 2.2;
      const step = 12;
      for (let x = -h; x < w + h; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + h, h);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(x + h, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
    });
  }

  /**
   * Veined translucent honeybee wing texture (alpha cutout/blended)
   */
  public static createBeeWingTexture(): THREE.CanvasTexture {
    return this.createTexture('bee_wing_veins', 256, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(w * 0.52, h * 0.5, w * 0.44, h * 0.36, -0.08, 0, Math.PI * 2);
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, 'rgba(255, 248, 232, 0.82)');
      grad.addColorStop(0.6, 'rgba(235, 246, 255, 0.52)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.35)');
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = 'rgba(110, 74, 30, 0.72)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Wing venation
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(w * 0.1, h * 0.52);
      ctx.quadraticCurveTo(w * 0.5, h * 0.28, w * 0.9, h * 0.42);
      ctx.moveTo(w * 0.22, h * 0.52);
      ctx.quadraticCurveTo(w * 0.55, h * 0.6, w * 0.84, h * 0.62);
      ctx.moveTo(w * 0.42, h * 0.42);
      ctx.lineTo(w * 0.66, h * 0.25);
      ctx.stroke();
      ctx.restore();
    });
  }

  /**
   * Golden Kamadhenu bee emblem decal for the beekeeper's canvas field backpack
   */
  public static createBackpackEmblemTexture(): THREE.CanvasTexture {
    return this.createTexture('backpack_bee_emblem', 256, 256, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      const cy = h / 2;

      // Translucent warm gold wings
      ctx.fillStyle = '#f8d275';
      ctx.beginPath();
      ctx.ellipse(cx - 42, cy - 18, 42, 22, -0.42, 0, Math.PI * 2);
      ctx.ellipse(cx + 42, cy - 18, 42, 22, 0.42, 0, Math.PI * 2);
      ctx.fill();

      // Golden thorax & striped abdomen
      ctx.fillStyle = '#e49f24';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 16, 24, 38, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#2c1c0e';
      ctx.fillRect(cx - 21, cy + 4, 42, 8);
      ctx.fillRect(cx - 21, cy + 20, 42, 8);
      ctx.fillRect(cx - 16, cy + 36, 32, 7);

      // Head & antennae
      ctx.fillStyle = '#e49f24';
      ctx.beginPath();
      ctx.arc(cx, cy - 28, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f8d275';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy - 41);
      ctx.quadraticCurveTo(cx - 18, cy - 60, cx - 28, cy - 58);
      ctx.moveTo(cx + 6, cy - 41);
      ctx.quadraticCurveTo(cx + 18, cy - 60, cx + 28, cy - 58);
      ctx.stroke();
    });
  }

  /**
   * Soft feathered circular smoke wisp sprite for bee smoker particles
   */
  public static createSoftSmokeSpriteTexture(): THREE.CanvasTexture {
    return this.createTexture('soft_smoke_wisp', 128, 128, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const grad = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w * 0.48);
      grad.addColorStop(0, 'rgba(248, 250, 252, 0.85)');
      grad.addColorStop(0.45, 'rgba(226, 232, 240, 0.42)');
      grad.addColorStop(1, 'rgba(226, 232, 240, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    });
  }

  /**
   * Organic botanical leaf-cluster texture (alpha cutout) for realistic tree canopies & vines
   */
  public static createLeafCanopyTexture(): THREE.CanvasTexture {
    return this.createTexture('leaf_canopy_alpha', 512, 512, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const greens = ['#1f4a19', '#2a5d21', '#346e28', '#3e7f2e', '#183b14', '#4d8c37'];
      for (let i = 0; i < 340; i++) {
        const cx = w / 2 + (Math.random() - 0.5) * (w * 0.76);
        const cy = h / 2 + (Math.random() - 0.5) * (h * 0.76);
        const dist = Math.hypot(cx - w / 2, cy - h / 2);
        if (dist > w * 0.46) continue;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.random() * Math.PI * 2);
        ctx.fillStyle = greens[Math.floor(Math.random() * greens.length)];
        ctx.beginPath();
        ctx.ellipse(0, 0, 20 + Math.random() * 18, 10 + Math.random() * 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    });
  }

  public static dispose(): void {
    this.cache.forEach((tex) => tex.dispose());
    this.cache.clear();
  }
}
