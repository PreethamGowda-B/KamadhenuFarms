import * as THREE from 'three';

/**
 * Procedural texture generator using HTML5 Canvas.
 * Generates high-quality PBR textures client-side with 0 external network requests.
 */
export class TextureGenerator {
  private static cache: Map<string, THREE.CanvasTexture> = new Map();

  /**
   * Helper to create a canvas texture and cache it.
   */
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
   * Lush grass / meadow soil texture
   */
  public static createGrassTexture(): THREE.CanvasTexture {
    return this.createTexture('grass', 512, 512, (ctx, w, h) => {
      // Base dark meadow green
      ctx.fillStyle = '#2d5a27';
      ctx.fillRect(0, 0, w, h);

      // Noise speckles for organic variation
      for (let i = 0; i < 25000; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const shade = Math.random();
        ctx.fillStyle = shade > 0.6 ? '#417d35' : shade > 0.3 ? '#34662c' : '#234a1f';
        ctx.fillRect(x, y, 1 + Math.random() * 2, 1 + Math.random() * 2);
      }

      // Subtle yellow-green wildflower micro-specks
      ctx.fillStyle = '#88a834';
      for (let i = 0; i < 400; i++) {
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    });
  }

  /**
   * Cobblestone / flagstone path texture
   */
  public static createCobblestoneTexture(): THREE.CanvasTexture {
    return this.createTexture('cobble', 512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#8b8378';
      ctx.fillRect(0, 0, w, h);

      // Mortar background
      ctx.fillStyle = '#5c554c';
      ctx.fillRect(0, 0, w, h);

      // Stones grid
      const rows = 12;
      const cols = 12;
      const cellW = w / cols;
      const cellH = h / rows;

      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (cellW / 2);
        for (let c = -1; c <= cols; c++) {
          const x = c * cellW + offset + 2;
          const y = r * cellH + 2;
          const stoneW = cellW - 4;
          const stoneH = cellH - 4;

          // Subtle variation per stone
          const val = Math.floor(130 + Math.random() * 40);
          ctx.fillStyle = `rgb(${val}, ${val - 8}, ${val - 18})`;
          ctx.beginPath();
          ctx.roundRect(x, y, stoneW, stoneH, 4);
          ctx.fill();

          // Highlight
          ctx.fillStyle = 'rgba(255,255,255,0.1)';
          ctx.fillRect(x + 2, y + 2, stoneW - 4, 3);
        }
      }
    });
  }

  /**
   * Warm natural wood grain for beehives and furniture
   */
  public static createWoodTexture(tint: 'pine' | 'cedar' | 'oak' = 'pine'): THREE.CanvasTexture {
    return this.createTexture(`wood_${tint}`, 512, 512, (ctx, w, h) => {
      const baseColor = tint === 'cedar' ? '#a0522d' : tint === 'oak' ? '#8b5a2b' : '#c89d66';
      const grainColor = tint === 'cedar' ? '#6b3018' : tint === 'oak' ? '#5a3818' : '#8c6030';

      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, w, h);

      // Horizontal wood grain bands
      ctx.strokeStyle = grainColor;
      for (let y = 0; y < h; y += 3) {
        ctx.globalAlpha = 0.15 + Math.random() * 0.25;
        ctx.lineWidth = 1 + Math.random() * 2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        let cy = y;
        for (let x = 0; x < w; x += 30) {
          cy += (Math.random() - 0.5) * 3;
          ctx.lineTo(x, cy);
        }
        ctx.stroke();
      }

      // Wood plank divider lines
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = '#3d240c';
      ctx.lineWidth = 3;
      for (let y = 128; y < h; y += 128) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1.0;
    });
  }

  /**
   * Tree trunk bark texture
   */
  public static createBarkTexture(): THREE.CanvasTexture {
    return this.createTexture('bark', 256, 512, (ctx, w, h) => {
      ctx.fillStyle = '#4a3319';
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = '#2b1a0b';
      for (let x = 0; x < w; x += 4) {
        ctx.globalAlpha = 0.2 + Math.random() * 0.35;
        ctx.lineWidth = 1 + Math.random() * 3;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        let cx = x;
        for (let y = 0; y < h; y += 20) {
          cx += (Math.random() - 0.5) * 4;
          ctx.lineTo(cx, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1.0;
    });
  }

  /**
   * Honeycomb hexagonal lattice pattern
   */
  public static createHoneycombTexture(): THREE.CanvasTexture {
    return this.createTexture('honeycomb', 512, 512, (ctx, w, h) => {
      // Golden honey base
      ctx.fillStyle = '#e69f1d';
      ctx.fillRect(0, 0, w, h);

      const r = 18;
      const dx = r * 1.5;
      const dy = r * Math.sqrt(3);

      ctx.lineWidth = 2.5;

      for (let col = -1; col * dx < w + r * 2; col++) {
        for (let row = -1; row * dy < h + r * 2; row++) {
          const cx = col * dx;
          const cy = row * dy + (col % 2 === 0 ? 0 : dy / 2);

          // Honey cell interior gradient
          const cellGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, r - 2);
          cellGrad.addColorStop(0, '#ffcb47');
          cellGrad.addColorStop(0.7, '#f0a21a');
          cellGrad.addColorStop(1, '#b36d07');

          ctx.fillStyle = cellGrad;
          ctx.strokeStyle = '#fde68a';

          ctx.beginPath();
          for (let s = 0; s < 6; s++) {
            const angle = (Math.PI / 3) * s;
            const px = cx + r * Math.cos(angle);
            const py = cy + r * Math.sin(angle);
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    });
  }

  /**
   * Brushed stainless steel texture for extractor & tanks
   */
  public static createStainlessSteelTexture(): THREE.CanvasTexture {
    return this.createTexture('steel', 512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#c5c8cc';
      ctx.fillRect(0, 0, w, h);

      // Fine horizontal brushed lines
      for (let y = 0; y < h; y += 1) {
        ctx.fillStyle = Math.random() > 0.5 ? '#d8dbe0' : '#b2b5ba';
        ctx.globalAlpha = 0.25;
        ctx.fillRect(0, y, w, 1);
      }
      ctx.globalAlpha = 1.0;
    });
  }

  /**
   * Product label texture for 3D jar bottles
   */
  public static createProductLabelTexture(
    title: string,
    subtitle: string,
    weight: string = '500g'
  ): THREE.CanvasTexture {
    return this.createTexture(`label_${title}_${weight}`, 512, 256, (ctx, w, h) => {
      // Cream vintage label background
      ctx.fillStyle = '#fdf8ee';
      ctx.fillRect(0, 0, w, h);

      // Ornate gold border
      ctx.strokeStyle = '#b8860b';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, w - 20, h - 20);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(16, 16, w - 32, h - 32);

      // Top brand
      ctx.fillStyle = '#5c3a10';
      ctx.font = 'bold 16px serif';
      ctx.textAlign = 'center';
      ctx.fillText('KAMADHENU HONEY FARMS', w / 2, 48);

      ctx.font = 'italic 12px serif';
      ctx.fillStyle = '#8b6508';
      ctx.fillText('Pure & Natural · Est. 2016 · Bangalore South', w / 2, 68);

      // Divider line
      ctx.strokeStyle = '#b8860b';
      ctx.beginPath();
      ctx.moveTo(w / 2 - 80, 80);
      ctx.lineTo(w / 2 + 80, 80);
      ctx.stroke();

      // Product Title
      ctx.fillStyle = '#2b1a09';
      ctx.font = 'bold 26px serif';
      ctx.fillText(title, w / 2, 124);

      // Subtitle
      ctx.fillStyle = '#5a3b12';
      ctx.font = '14px sans-serif';
      ctx.fillText(subtitle, w / 2, 150);

      // Weight badge
      ctx.fillStyle = '#b8860b';
      ctx.beginPath();
      ctx.roundRect(w / 2 - 45, 175, 90, 26, 6);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(weight, w / 2, 193);

      // Footer seal
      ctx.fillStyle = '#7a5214';
      ctx.font = '10px sans-serif';
      ctx.fillText('100% RAW & UNFILTERED · ZERO ADDED SUGAR', w / 2, 226);
    });
  }

  /**
   * Clear cached textures to free memory
   */
  public static dispose(): void {
    this.cache.forEach((tex) => tex.dispose());
    this.cache.clear();
  }
}
