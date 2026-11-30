import fs from 'fs';
import path from 'path';
import https from 'https';

const PUBLIC_DIR = path.resolve('public');
const MODELS_DIR = path.join(PUBLIC_DIR, 'models');
const TEXTURES_DIR = path.join(PUBLIC_DIR, 'textures');

function download(url, dest) {
  return new Promise((resolve, reject) => {
    if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) {
      return resolve();
    }
    const dir = path.dirname(dest);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const file = fs.createWriteStream(dest);
    https
      .get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          file.close();
          return download(res.headers.location, dest).then(resolve).catch(reject);
        }
        if (res.statusCode !== 200) {
          file.close();
          return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        }
        res.pipe(file);
        file.on('finish', () => {
          file.close();
          resolve();
        });
      })
      .on('error', (err) => {
        fs.unlink(dest, () => {});
        reject(err);
      });
  });
}

async function fetchJSON(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function fetchPolyHavenModel(assetName) {
  const manifest = await fetchJSON(`https://api.polyhaven.com/files/${assetName}`);
  const gltfInfo = manifest.gltf?.['1k'];
  if (!gltfInfo) throw new Error(`No 1k gltf for ${assetName}`);

  const targetDir = path.join(MODELS_DIR, assetName);
  fs.mkdirSync(targetDir, { recursive: true });

  await download(gltfInfo.gltf.url, path.join(targetDir, `${assetName}.gltf`));
  for (const [relPath, fileInfo] of Object.entries(gltfInfo.gltf.include || {})) {
    await download(fileInfo.url, path.join(targetDir, relPath));
  }
  console.log(`✓ Model: ${assetName}`);
}

async function fetchPolyHavenTexture(name) {
  const manifest = await fetchJSON(`https://api.polyhaven.com/files/${name}`);
  const targetDir = path.join(TEXTURES_DIR, name);
  fs.mkdirSync(targetDir, { recursive: true });

  const diffUrl = manifest.Diffuse?.['1k']?.jpg?.url || manifest.Diffuse?.['1k']?.png?.url;
  const norUrl = manifest.nor_gl?.['1k']?.jpg?.url || manifest.nor_gl?.['1k']?.png?.url;
  const roughUrl = manifest.Rough?.['1k']?.jpg?.url || manifest.arm?.['1k']?.jpg?.url;
  const aoUrl = manifest.AO?.['1k']?.jpg?.url;

  if (diffUrl) await download(diffUrl, path.join(targetDir, `${name}_diff_1k.jpg`));
  if (norUrl) await download(norUrl, path.join(targetDir, `${name}_nor_1k.jpg`));
  if (roughUrl) await download(roughUrl, path.join(targetDir, `${name}_rough_1k.jpg`));
  if (aoUrl) await download(aoUrl, path.join(targetDir, `${name}_ao_1k.jpg`));
  console.log(`✓ Texture Set: ${name}`);
}

async function run() {
  // 1. Golden Hour 2K HDRI
  const hdriManifest = await fetchJSON('https://api.polyhaven.com/files/grasslands_sunset');
  const hdriUrl = hdriManifest.hdri?.['2k']?.hdr?.url || hdriManifest.hdri?.['1k']?.hdr?.url;
  if (hdriUrl) {
    await download(hdriUrl, path.join(TEXTURES_DIR, 'grasslands_sunset_2k.hdr'));
    console.log('✓ HDRI: grasslands_sunset_2k.hdr');
  }

  // 2. Rigged Human Character with Idle/Walk/Run Animations (Three.js MIT)
  await download(
    'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/models/gltf/Xbot.glb',
    path.join(MODELS_DIR, 'xbot_rigged.glb')
  );
  console.log('✓ Rigged Character: xbot_rigged.glb');

  // 3. PBR Texture Sets (CC0)
  const textures = [
    'rustic_stone_wall_02',
    'clay_roof_tiles_02',
    'concrete_floor_02',
    'marble_01',
    'plastered_wall_02'
  ];
  for (const t of textures) {
    await fetchPolyHavenTexture(t);
  }

  // 4. Lightweight 3D Models (CC0, < 5 MB each)
  const models = [
    'wine_barrel_01',
    'Lantern_01',
    'lantern_chandelier_01',
    'industrial_wall_lamp',
    'shrub_02',
    'shrub_03',
    'periwinkle_plant',
    'fern_02',
    'flower_ursinia',
    'grass_medium_01',
    'potted_plant_02',
    'potted_plant_04',
    'namaqualand_boulder_02'
  ];
  for (const m of models) {
    await fetchPolyHavenModel(m);
  }

  console.log('\n=== All Upgrade Assets Cached Successfully ===');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
