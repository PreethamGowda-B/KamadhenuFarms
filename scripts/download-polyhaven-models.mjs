import fs from 'fs';
import path from 'path';
import https from 'https';

const PUBLIC_DIR = path.resolve('public');
const MODELS_DIR = path.join(PUBLIC_DIR, 'models');

function download(url, dest) {
  return new Promise((resolve, reject) => {
    if (fs.existsSync(dest) && fs.statSync(dest).size > 100) {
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

async function fetchPolyHavenModel(assetName) {
  console.log(`Fetching manifest for ${assetName}...`);
  const apiUrl = `https://api.polyhaven.com/files/${assetName}`;
  const manifest = await new Promise((resolve, reject) => {
    https.get(apiUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve(JSON.parse(data)));
    }).on('error', reject);
  });

  const gltfInfo = manifest.gltf?.['1k'] || manifest.gltf?.['2k'] || manifest.gltf?.['8k'];
  if (!gltfInfo) throw new Error(`No gltf found for ${assetName}`);

  const targetDir = path.join(MODELS_DIR, assetName);
  if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

  // Download main gltf
  const gltfUrl = gltfInfo.gltf.url;
  const gltfFileName = `${assetName}.gltf`;
  await download(gltfUrl, path.join(targetDir, gltfFileName));
  console.log(`  ✓ Saved ${gltfFileName}`);

  // Download included bin and textures
  for (const [relPath, fileInfo] of Object.entries(gltfInfo.gltf.include)) {
    const dest = path.join(targetDir, relPath);
    await download(fileInfo.url, dest);
    console.log(`  ✓ Saved ${relPath} (${fileInfo.size} bytes)`);
  }
}

async function run() {
  await fetchPolyHavenModel('brass_diya_lantern');
  await fetchPolyHavenModel('wooden_crate_01');
  await fetchPolyHavenModel('wooden_display_shelves_01');
  await fetchPolyHavenModel('flower_gazania');
  await fetchPolyHavenModel('wooden_barrels_01');
  console.log('--- All Poly Haven Models Ready ---');
}

run().catch(console.error);
