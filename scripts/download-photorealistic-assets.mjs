import fs from 'fs';
import path from 'path';
import https from 'https';

const PUBLIC_DIR = path.resolve('public');
const MODELS_DIR = path.join(PUBLIC_DIR, 'models');
const TEXTURES_DIR = path.join(PUBLIC_DIR, 'textures');

if (!fs.existsSync(MODELS_DIR)) fs.mkdirSync(MODELS_DIR, { recursive: true });
if (!fs.existsSync(TEXTURES_DIR)) fs.mkdirSync(TEXTURES_DIR, { recursive: true });

function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    if (fs.existsSync(destPath) && fs.statSync(destPath).size > 1000) {
      console.log(`✓ Already downloaded: ${path.basename(destPath)}`);
      return resolve(destPath);
    }

    console.log(`Downloading: ${url} -> ${path.basename(destPath)}...`);
    const file = fs.createWriteStream(destPath);
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return downloadFile(res.headers.location, destPath).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }
      res.pipe(file);
      file.on('finish', () => {
        file.close();
        console.log(`✓ Completed: ${path.basename(destPath)} (${fs.statSync(destPath).size} bytes)`);
        resolve(destPath);
      });
    }).on('error', (err) => {
      fs.unlink(destPath, () => {});
      reject(err);
    });
  });
}

async function fetchAssets() {
  console.log('--- Fetching CC0 / Permissive Photorealistic Assets ---');

  // 1. HDRI Sunlit Rural Farm Landscape (Poly Haven CC0)
  const hdriUrl = 'https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_1k.hdr';
  await downloadFile(hdriUrl, path.join(TEXTURES_DIR, 'farm_sky_1k.hdr'));

  // 2. Rigged Human Character Model (Khronos Apache 2.0)
  const humanGlbUrl = 'https://raw.githubusercontent.com/KhronosGroup/glTF-Sample-Models/master/2.0/CesiumMan/glTF-Binary/CesiumMan.glb';
  await downloadFile(humanGlbUrl, path.join(MODELS_DIR, 'beekeeper_human.glb'));

  console.log('\n--- Assets Successfully Cached Locally ---');
}

fetchAssets().catch(console.error);
