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
   * Product label texture for 3D jar bottles with gold foil embossing
   */
  public static createProductLabelTexture(
    title: string,
    subtitle: string,
    weight: string = '500g'
  ): THREE.CanvasTexture {
    return this.createTexture(`label_${title}_${weight}`, 1024, 512, (ctx, w, h) => {
      // Cream vintage paper background
      ctx.fillStyle = '#fdfbf7';
      ctx.fillRect(0, 0, w, h);

      // Ornate gold border
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 6;
      ctx.strokeRect(16, 16, w - 32, h - 32);

      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(26, 26, w - 52, h - 52);

      // Honeycomb watermarks in corners
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(60, 60, 24, 0, Math.PI * 2);
      ctx.arc(w - 60, 60, 24, 0, Math.PI * 2);
      ctx.fill();

      // Brand Title
      ctx.fillStyle = '#78350f';
      ctx.font = 'bold 36px serif';
      ctx.textAlign = 'center';
      ctx.fillText('KAMADHENU HONEY FARMS', w / 2, 75);

      // Sub-brand Est. 2016
      ctx.fillStyle = '#b45309';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('• BANGALORE SOUTH • EST. 2016 •', w / 2, 108);

      // Decorative divider
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w * 0.2, 125);
      ctx.lineTo(w * 0.8, 125);
      ctx.stroke();

      // Product Name
      ctx.fillStyle = '#1c1917';
      ctx.font = 'bold 52px serif';
      ctx.fillText(title.toUpperCase(), w / 2, 195);

      // Subtitle / Features
      ctx.fillStyle = '#451a03';
      ctx.font = 'italic 26px serif';
      ctx.fillText(subtitle, w / 2, 245);

      // Purity Seal
      ctx.fillStyle = '#15803d';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('✓ 100% PURE & NATURAL RAW HONEY', w / 2, 295);

      // Net Weight Badge
      ctx.fillStyle = '#92400e';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText(`NET WT: ${weight}`, w / 2, 350);

      // Origin details
      ctx.fillStyle = '#78716c';
      ctx.font = '16px sans-serif';
      ctx.fillText('Harvested & Bottled at Apiary Origin • Zero Added Sugar or Heat', w / 2, 395);
      ctx.fillText('Taverekere, Bangalore South, Karnataka 562130', w / 2, 425);
    });
  }

  public static dispose(): void {
    this.cache.forEach((tex) => tex.dispose());
    this.cache.clear();
  }
}
