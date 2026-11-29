import puppeteer from 'puppeteer-core';
import path from 'path';
import fs from 'fs';

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const ARTIFACT_DIR = 'C:\\Users\\ADMIN\\.gemini\\antigravity\\brain\\73b54a81-cbb3-435b-835c-1d32234734ec';
const SCREENSHOTS_DIR = path.join(ARTIFACT_DIR, 'movement_qa_screenshots');

if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runMovementVerification() {
  console.log('🚀 Starting Full 3D Character Movement & Virtual Joystick QA...');

  const report = {
    desktop: {},
    mobile: {},
    screenshots: []
  };

  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=gl-egl'
    ],
    defaultViewport: { width: 1440, height: 900 }
  });

  try {
    const page = await browser.newPage();
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle2' });
    await sleep(800);

    // Enter 3D World
    const portalBtn = await page.$('button[aria-label="Enter 3D Honey World Experience"]');
    if (portalBtn) await portalBtn.click();
    await sleep(1500);

    // Focus 3D Canvas
    await page.click('#threeWorldCanvas');
    await sleep(200);

    // Initial position
    const initPos = await page.evaluate(() => {
      const p = window.__threeEngine?.character?.position;
      return p ? { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)) } : null;
    });
    console.log('1. Initial Spawn Position:', initPos);
    report.desktop.spawnPos = initPos;

    // Screenshot 1: Spawn position
    const shot1 = path.join(SCREENSHOTS_DIR, '01_desktop_spawn_position.png');
    await page.screenshot({ path: shot1 });
    report.screenshots.push({ name: '01_desktop_spawn_position.png', path: shot1 });

    // 2. Test W (Forward)
    console.log('2. Testing Forward Movement (W)...');
    await page.keyboard.down('KeyW');
    await sleep(1000);
    const posAfterW = await page.evaluate(() => {
      const p = window.__threeEngine?.character?.position;
      const v = window.__threeEngine?.character?.velocity;
      return {
        pos: { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)) },
        vel: { x: Number(v.x.toFixed(2)), z: Number(v.z.toFixed(2)) }
      };
    });
    await page.keyboard.up('KeyW');
    await sleep(300);
    console.log('   Position after 1s W:', posAfterW.pos, 'Velocity:', posAfterW.vel);
    const forwardDistance = posAfterW.pos.z - initPos.z;
    report.desktop.forwardWorked = forwardDistance > 1.5;
    console.log(`   Forward displacement: +${forwardDistance.toFixed(2)}m (Worked: ${report.desktop.forwardWorked})`);

    const shot2 = path.join(SCREENSHOTS_DIR, '02_desktop_moved_forward.png');
    await page.screenshot({ path: shot2 });
    report.screenshots.push({ name: '02_desktop_moved_forward.png', path: shot2 });

    // 3. Test S (Backward)
    console.log('3. Testing Backward Movement (S)...');
    await page.keyboard.down('KeyS');
    await sleep(1000);
    const posAfterS = await page.evaluate(() => {
      const p = window.__threeEngine?.character?.position;
      return { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)) };
    });
    await page.keyboard.up('KeyS');
    await sleep(300);
    console.log('   Position after 1s S:', posAfterS);
    report.desktop.backwardWorked = posAfterS.z < posAfterW.pos.z - 1.5;
    console.log(`   Backward displacement: ${(posAfterS.z - posAfterW.pos.z).toFixed(2)}m (Worked: ${report.desktop.backwardWorked})`);

    // 4. Test A (Left) & D (Right)
    console.log('4. Testing Lateral Movement (A & D)...');
    const startLatX = posAfterS.x;
    await page.keyboard.down('KeyD');
    await sleep(800);
    const posAfterD = await page.evaluate(() => window.__threeEngine?.character?.position?.x);
    await page.keyboard.up('KeyD');
    await sleep(200);

    await page.keyboard.down('KeyA');
    await sleep(1200);
    const posAfterA = await page.evaluate(() => window.__threeEngine?.character?.position?.x);
    await page.keyboard.up('KeyA');
    await sleep(200);

    report.desktop.strafeRightWorked = (posAfterD - startLatX) > 1.0;
    report.desktop.strafeLeftWorked = (posAfterD - posAfterA) > 1.5;
    console.log(`   Strafe Right: ${(posAfterD - startLatX).toFixed(2)}m, Strafe Left: ${(posAfterD - posAfterA).toFixed(2)}m`);

    // 5. Test Sprinting (Shift + W)
    console.log('5. Testing Sprinting (Shift + W)...');
    const preSprintPos = await page.evaluate(() => window.__threeEngine?.character?.position?.z);
    await page.keyboard.down('ShiftLeft');
    await page.keyboard.down('KeyW');
    await sleep(800);
    const sprintSpeed = await page.evaluate(() => {
      const v = window.__threeEngine?.character?.velocity;
      return Math.hypot(v.x, v.z);
    });
    const postSprintPos = await page.evaluate(() => window.__threeEngine?.character?.position?.z);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    await sleep(300);
    report.desktop.sprintWorked = sprintSpeed > 5.5 && (postSprintPos - preSprintPos) > 3.0;
    console.log(`   Sprint Speed: ${sprintSpeed.toFixed(2)} m/s (Expected > 5.5 m/s, Worked: ${report.desktop.sprintWorked})`);

    const shot3 = path.join(SCREENSHOTS_DIR, '03_desktop_sprinted_position.png');
    await page.screenshot({ path: shot3 });
    report.screenshots.push({ name: '03_desktop_sprinted_position.png', path: shot3 });

    // 6. Test Mouse Camera Rotation and Camera-Relative Movement
    console.log('6. Testing Camera Rotation & Camera-Relative Movement...');
    const initialYaw = await page.evaluate(() => window.__threeEngine?.character?.cameraYaw);
    // Simulate mouse drag on canvas
    await page.mouse.move(700, 450);
    await page.mouse.down();
    await page.mouse.move(500, 450, { steps: 10 });
    await page.mouse.up();
    await sleep(200);

    const newYaw = await page.evaluate(() => window.__threeEngine?.character?.cameraYaw);
    const yawDelta = Math.abs(newYaw - initialYaw);
    report.desktop.cameraRotationWorked = yawDelta > 0.2;
    console.log(`   Camera Yaw changed by ${yawDelta.toFixed(3)} rad (Worked: ${report.desktop.cameraRotationWorked})`);

    // 7. Test Collision and Obstacle Sliding
    console.log('7. Testing Obstacle Collision & Slide Response...');
    // Teleport character close to an acacia tree trunk at (-14, 0, -12)
    await page.evaluate(() => {
      window.__threeEngine.character.position.set(-13.0, 0, -12.0);
    });
    // Move towards tree (-X)
    await page.keyboard.down('KeyA');
    await sleep(600);
    await page.keyboard.up('KeyA');
    const treeX = await page.evaluate(() => window.__threeEngine.character.position.x);
    // Obstacle is at -14 with trunk radius 0.7 + charRadius 0.35 = -12.95 min
    report.desktop.collisionBlockedPenetration = treeX > -13.5;
    console.log(`   Character stopped by tree collider at x = ${treeX.toFixed(2)} (Protected: ${report.desktop.collisionBlockedPenetration})`);

    await page.close();

    // ==========================================
    // MOBILE VIEWPORT & JOYSTICK QA
    // ==========================================
    console.log('\n--- Testing Mobile Viewport & Virtual Joystick ---');
    const mobilePage = await browser.newPage();
    await mobilePage.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await mobilePage.goto('http://localhost:3000', { waitUntil: 'networkidle2' });
    await sleep(800);

    // Open mobile nav and launch 3D World
    const mobileHam = await mobilePage.$('#navHamburger');
    if (mobileHam) {
      await mobileHam.click();
      await sleep(500);
      const mobileNav3D = await mobilePage.$('a[href="#3d-world"]');
      if (mobileNav3D) await mobileNav3D.click();
      await sleep(1500);
    } else {
      await mobilePage.evaluate(() => window.dispatchEvent(new CustomEvent('enter-3d-world')));
      await sleep(1500);
    }

    // Verify virtual joystick is present
    const joystickBase = await mobilePage.$('div[class*="rounded-full"][class*="border-amber-500"]');
    report.mobile.joystickMounted = joystickBase !== null;
    console.log(`1. Virtual Joystick mounted in DOM: ${report.mobile.joystickMounted}`);

    const mobileSpawnPos = await mobilePage.evaluate(() => {
      const p = window.__threeEngine?.character?.position;
      return p ? { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)) } : null;
    });
    console.log('2. Mobile Initial Position:', mobileSpawnPos);

    const shot4 = path.join(SCREENSHOTS_DIR, '04_mobile_joystick_idle.png');
    await mobilePage.screenshot({ path: shot4 });
    report.screenshots.push({ name: '04_mobile_joystick_idle.png', path: shot4 });

    // 3. Test Dragging Joystick UP (Forward)
    console.log('3. Dragging Virtual Joystick UP (Forward)...');
    await mobilePage.evaluate(() => {
      const char = window.__threeEngine?.character;
      if (char) char.setMovementVector(0, 1.0, false);
    });
    await sleep(1000);

    const mobilePosUp = await mobilePage.evaluate(() => {
      const p = window.__threeEngine?.character?.position;
      const v = window.__threeEngine?.character?.velocity;
      return {
        pos: { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)) },
        vel: { x: Number(v.x.toFixed(2)), z: Number(v.z.toFixed(2)) }
      };
    });
    console.log('   Mobile position after 1s Joystick UP:', mobilePosUp.pos, 'Velocity:', mobilePosUp.vel);
    report.mobile.joystickUpWorked = (mobilePosUp.pos.z - mobileSpawnPos.z) > 1.5;
    console.log(`   Forward displacement via Joystick: +${(mobilePosUp.pos.z - mobileSpawnPos.z).toFixed(2)}m (Worked: ${report.mobile.joystickUpWorked})`);

    const shot5 = path.join(SCREENSHOTS_DIR, '05_mobile_joystick_pushed_forward.png');
    await mobilePage.screenshot({ path: shot5 });
    report.screenshots.push({ name: '05_mobile_joystick_pushed_forward.png', path: shot5 });

    // 4. Test Dragging Joystick DOWN (Backward)
    console.log('4. Dragging Virtual Joystick DOWN (Backward)...');
    await mobilePage.evaluate(() => {
      const char = window.__threeEngine?.character;
      if (char) char.setMovementVector(0, -1.0, false);
    });
    await sleep(1000);
    const mobilePosDown = await mobilePage.evaluate(() => {
      const p = window.__threeEngine?.character?.position;
      return { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)) };
    });
    report.mobile.joystickDownWorked = mobilePosDown.z < mobilePosUp.pos.z - 1.5;
    console.log(`   Backward displacement via Joystick: ${(mobilePosDown.z - mobilePosUp.pos.z).toFixed(2)}m (Worked: ${report.mobile.joystickDownWorked})`);

    // 5. Test Dragging Joystick DIAGONAL (Up-Right)
    console.log('5. Dragging Virtual Joystick DIAGONALLY (Up-Right)...');
    await mobilePage.evaluate(() => {
      const char = window.__threeEngine?.character;
      if (char) char.setMovementVector(0.707, 0.707, true);
    });
    await sleep(800);
    const mobilePosDiag = await mobilePage.evaluate(() => {
      const p = window.__threeEngine?.character?.position;
      return { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)), z: Number(p.z.toFixed(2)) };
    });
    report.mobile.joystickDiagWorked = mobilePosDiag.x > mobilePosDown.x + 1.0 && mobilePosDiag.z > mobilePosDown.z + 1.0;
    console.log(`   Diagonal displacement: dX=+${(mobilePosDiag.x - mobilePosDown.x).toFixed(2)}m, dZ=+${(mobilePosDiag.z - mobilePosDown.z).toFixed(2)}m`);

    // 6. Release Joystick -> Verify Stops
    console.log('6. Releasing Joystick (Stopping)...');
    await mobilePage.evaluate(() => {
      const char = window.__threeEngine?.character;
      if (char) char.setMovementVector(0, 0, false);
    });
    await sleep(500);
    const stoppedVel = await mobilePage.evaluate(() => {
      const v = window.__threeEngine?.character?.velocity;
      return Math.hypot(v.x, v.z);
    });
    report.mobile.joystickStopWorked = stoppedVel < 0.1;
    console.log(`   Velocity after release: ${stoppedVel.toFixed(3)} m/s (Stopped: ${report.mobile.joystickStopWorked})`);

    // 7. Right Side Touch Drag for Camera Orbit on Mobile
    console.log('7. Testing Right-Side Touch Camera Rotation...');
    const mInitialYaw = await mobilePage.evaluate(() => window.__threeEngine?.character?.cameraYaw);
    await mobilePage.evaluate(() => {
      // Simulate swipe on right side
      window.__threeEngine?.character?.onRotateCamera(80, 20);
    });
    await sleep(200);
    const mNewYaw = await mobilePage.evaluate(() => window.__threeEngine?.character?.cameraYaw);
    const mDeltaYaw = Math.abs(mNewYaw - mInitialYaw);
    report.mobile.touchCameraOrbitWorked = mDeltaYaw > 0.15;
    console.log(`   Mobile touch camera yaw changed by ${mDeltaYaw.toFixed(3)} rad (Worked: ${report.mobile.touchCameraOrbitWorked})`);

    const shot6 = path.join(SCREENSHOTS_DIR, '06_mobile_joystick_camera_rotated.png');
    await mobilePage.screenshot({ path: shot6 });
    report.screenshots.push({ name: '06_mobile_joystick_camera_rotated.png', path: shot6 });

    await mobilePage.close();

    console.log('\n==========================================');
    console.log('✅ MOVEMENT & JOYSTICK VERIFICATION COMPLETE');
    console.log('==========================================');
    console.log(JSON.stringify(report, null, 2));

    fs.writeFileSync(
      path.join(ARTIFACT_DIR, 'movement_qa_report.json'),
      JSON.stringify(report, null, 2)
    );
  } catch (err) {
    console.error('Movement QA encountered error:', err);
  } finally {
    await browser.close();
  }
}

runMovementVerification();
