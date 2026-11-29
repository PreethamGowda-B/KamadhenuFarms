import fs from 'fs';
import path from 'path';
import https from 'https';

const TEXTURES_DIR = path.resolve('public/textures');
if (!fs.existsSync(TEXTURES_DIR)) fs.mkdirSync(TEXTURES_DIR, { recursive: true });

function download(url, dest) {
  return new Promise((resolve, reject) => {
    if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) {
      return resolve();
    }
    const dir = path.dirname(dest);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const file = fs.createWriteStream(dest);
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return download(res.headers.location, dest).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }
      res.pipe(file);
      file.on('finish', () => {
        file.close();
        resolve();
      });
    }).on('error', (err) => {
      fs.unlink(dest, () => {});
      reject(err);
    });
  });
}

async function fetchTextureSet(name) {
  console.log(`Fetching texture manifest for ${name}...`);
  const apiUrl = `https://api.polyhaven.com/files/${name}`;
  const manifest = await new Promise((resolve, reject) => {
    https.get(apiUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });

  const targetDir = path.join(TEXTURES_DIR, name);
  if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

  // Download Diffuse, Normal, Roughness/ARM at 1k
  const diffUrl = manifest.Diffuse?.['1k']?.jpg?.url || manifest.Diffuse?.['1k']?.png?.url;
  const norUrl = manifest.nor_gl?.['1k']?.jpg?.url || manifest.nor_gl?.['1k']?.png?.url;
  const roughUrl = manifest.Rough?.['1k']?.jpg?.url || manifest.arm?.['1k']?.jpg?.url;

  if (diffUrl) {
    await download(diffUrl, path.join(targetDir, `${name}_diff_1k.jpg`));
    console.log(`  ✓ ${name}_diff_1k.jpg`);
  }
  if (norUrl) {
    await download(norUrl, path.join(targetDir, `${name}_nor_1k.jpg`));
    console.log(`  ✓ ${name}_nor_1k.jpg`);
  }
  if (roughUrl) {
    await download(roughUrl, path.join(targetDir, `${name}_rough_1k.jpg`));
    console.log(`  ✓ ${name}_rough_1k.jpg`);
  }
}

async function run() {
  await fetchTextureSet('aerial_grass_rock');
  await fetchTextureSet('cobblestone_large_01');
  await fetchTextureSet('brown_planks_08');
  console.log('--- All PBR Textures Ready ---');
}

run().catch(console.error);
