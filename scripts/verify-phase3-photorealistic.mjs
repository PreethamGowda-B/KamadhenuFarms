import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ARTIFACT_DIR = 'C:\\Users\\ADMIN\\.gemini\\antigravity\\brain\\73b54a81-cbb3-435b-835c-1d32234734ec';
const SCREENSHOTS_DIR = path.join(ARTIFACT_DIR, 'phase3_qa_screenshots');

if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runPhase3VisualQA() {
  console.log('🌟 Starting Phase 3 Photorealistic 3D Environment QA Suite...');

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-gpu-sandbox',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=gl-egl'
    ],
    defaultViewport: { width: 1440, height: 900 }
  });

  try {
    const page = await browser.newPage();

    page.on('console', (msg) => {
      const type = msg.type();
      if (type === 'error') {
        console.error(`[Browser Console Error]:`, msg.text());
      }
    });

    console.log('1. Loading website at http://localhost:3000 ...');
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle2' });
    await sleep(1500);

    // Launch 3D world
    console.log('2. Entering 3D Honey World Experience ...');
    const portalBtn = await page.$('button[aria-label="Enter 3D Honey World Experience"]');
    if (portalBtn) {
      await portalBtn.click();
    } else {
      await page.evaluate(() => {
        const btn = Array.from(document.querySelectorAll('button')).find((b) =>
          b.textContent.includes('3D HONEY WORLD')
        );
        if (btn) btn.click();
      });
    }

    // Wait for 3D world canvas and 3D assets to load
    console.log('3. Waiting for 3D engine, HDRI, and GLTF models to load ...');
    await page.waitForSelector('canvas', { timeout: 30000 });
    await sleep(5000); // Allow HDRI environment and models to fully resolve

    // Screenshot 1: Entrance with PBR textures and 3D floral assets
    console.log('📸 Capturing 01: Entrance & PBR Farm Environment ...');
    const ss1 = path.join(SCREENSHOTS_DIR, '01_phase3_entrance_pbr_environment.png');
    await page.screenshot({ path: ss1 });

    // Switch to first person / look at character
    console.log('📸 Capturing 02: Beekeeper Character Model (Rigged Skeletal Human with Suit & Veil) ...');
    // Rotate camera to view character from front
    await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        // Mouse drag across canvas to swing camera
        const evtDown = new MouseEvent('mousedown', { clientX: rect.width * 0.5, clientY: rect.height * 0.5 });
        const evtMove = new MouseEvent('mousemove', { clientX: rect.width * 0.8, clientY: rect.height * 0.5 });
        const evtUp = new MouseEvent('mouseup', { clientX: rect.width * 0.8, clientY: rect.height * 0.5 });
        canvas.dispatchEvent(evtDown);
        canvas.dispatchEvent(evtMove);
        canvas.dispatchEvent(evtUp);
      }
    });
    await sleep(1200);
    const ss2 = path.join(SCREENSHOTS_DIR, '02_phase3_character_human_mesh.png');
    await page.screenshot({ path: ss2 });

    // Navigate to Beekeeping Zone via Guided Tour waypoint
    console.log('4. Navigating to Beekeeping Zone (Apiary) ...');
    await page.evaluate(() => {
      const tourBtn = Array.from(document.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Cinematic Tour') || b.textContent.includes('Tour')
      );
      if (tourBtn) tourBtn.click();
    });
    await sleep(3500); // Apiary waypoint

    console.log('📸 Capturing 03: Beekeeping Zone with PBR Langstroth Hives, 3D Crates & Gazania Flowers ...');
    const ss3 = path.join(SCREENSHOTS_DIR, '03_phase3_beekeeping_apiary.png');
    await page.screenshot({ path: ss3 });

    // Navigate to Extraction Zone
    console.log('5. Navigating to Cold Honey Extraction Pavilion ...');
    await sleep(4000); // Extraction waypoint
    console.log('📸 Capturing 04: Extraction Pavilion with Centrifugal Extractor & 3D Barrels ...');
    const ss4 = path.join(SCREENSHOTS_DIR, '04_phase3_extraction_pavilion.png');
    await page.screenshot({ path: ss4 });

    // Navigate to Packaging Zone
    console.log('6. Navigating to Packaging & Bottling Line ...');
    await sleep(4000); // Packaging waypoint
    console.log('📸 Capturing 05: Packaging Zone with Clarifier Tank, Conveyor & 3D Shelves ...');
    const ss5 = path.join(SCREENSHOTS_DIR, '05_phase3_packaging_line.png');
    await page.screenshot({ path: ss5 });

    // Navigate to Showroom Zone
    console.log('7. Navigating to Luxury Product Showroom Pavilion ...');
    await sleep(4000); // Showroom waypoint
    console.log('📸 Capturing 06: Luxury Product Showroom with Brass Diya Lanterns, Shelves & Honey Jars ...');
    const ss6 = path.join(SCREENSHOTS_DIR, '06_phase3_luxury_showroom.png');
    await page.screenshot({ path: ss6 });

    // Inspect Pure Raw Honey product in Showroom
    console.log('8. Interacting with Pure Raw Honey Pedestal ...');
    await page.keyboard.press('KeyE');
    await sleep(1500);
    console.log('📸 Capturing 07: Product Inspection & Cart Drawer with Authoritative Pricing ...');
    const ss7 = path.join(SCREENSHOTS_DIR, '07_phase3_product_modal_cart.png');
    await page.screenshot({ path: ss7 });

    console.log('✅ Phase 3 Photorealistic 3D Environment QA completed successfully!');
  } finally {
    await browser.close();
  }
}

runPhase3VisualQA().catch((err) => {
  console.error('❌ Phase 3 Visual QA Failed:', err);
  process.exit(1);
});
