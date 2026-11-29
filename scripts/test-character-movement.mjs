import puppeteer from 'puppeteer-core';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function testMovement() {
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--enable-webgl', '--ignore-gpu-blocklist']
  });

  const page = await browser.newPage();
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle2' });

  // Enter 3D World
  await page.click('button[aria-label="Enter 3D Honey World Experience"]');
  await new Promise(r => setTimeout(r, 1500));

  // Check initial state
  const state0 = await page.evaluate(() => {
    const char = window.__threeEngine?.character;
    return {
      pos: char ? { x: char.position.x, y: char.position.y, z: char.position.z } : null,
      keys: char ? char.keys : null,
      collidersCount: char ? char.colliders?.length : 0,
      mode: window.__threeEngine?.getMode()
    };
  });
  console.log('Initial State:', JSON.stringify(state0));

  // Press 'KeyW' for 2.5 seconds
  console.log('\n--- Pressing KeyW continuously for 2.5s ---');
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 5; i++) {
    await new Promise(r => setTimeout(r, 500));
    const p = await page.evaluate(() => {
      const char = window.__threeEngine?.character;
      return {
        pos: char ? { x: char.position.x, y: char.position.y, z: char.position.z } : null,
        vel: char ? { x: char.velocity.x, y: char.velocity.y, z: char.velocity.z } : null
      };
    });
    console.log(`t = ${(i + 1) * 0.5}s:`, JSON.stringify(p));
  }
  await page.keyboard.up('KeyW');

  // Press 'KeyS'
  console.log('\n--- Pressing KeyS ---');
  await page.keyboard.down('KeyS');
  await new Promise(r => setTimeout(r, 600));

  const stateS = await page.evaluate(() => {
    const char = window.__threeEngine?.character;
    return {
      pos: char ? { x: char.position.x, y: char.position.y, z: char.position.z } : null,
      vel: char ? { x: char.velocity.x, y: char.velocity.y, z: char.velocity.z } : null,
      keys: char ? char.keys : null
    };
  });
  console.log('State while holding S:', JSON.stringify(stateS));
  await page.keyboard.up('KeyS');

  // Test colliders detail
  const colliderHit = await page.evaluate(() => {
    const char = window.__threeEngine?.character;
    if (!char) return null;
    const charRadius = 0.35;
    const pos = char.position;
    const hits = [];
    for (let i = 0; i < char.colliders.length; i++) {
      const c = char.colliders[i];
      if (
        pos.x + charRadius > c.min.x &&
        pos.x - charRadius < c.max.x &&
        pos.z + charRadius > c.min.z &&
        pos.z - charRadius < c.max.z
      ) {
        hits.push({ index: i, min: c.min, max: c.max });
      }
    }
    return hits;
  });
  console.log('\nColliders overlapping current position:', JSON.stringify(colliderHit));

  await browser.close();
}

testMovement().catch(console.error);
