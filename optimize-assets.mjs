// Cleans up and compresses models: put .glb/.gltf files in assets/raw/, run `npm install && npm run assets`.
// Output goes to public/assets/models/. Expected names: lab, gilla, human (optional), ksr28.
import { readdirSync, mkdirSync, existsSync } from 'fs';
import { spawnSync } from 'child_process';

const IN = 'assets/raw', OUT = 'public/assets/models';
mkdirSync(OUT, { recursive: true });
if (!existsSync(IN)) process.exit(0);
const files = readdirSync(IN).filter((f) => /\.(glb|gltf)$/i.test(f));
if (!files.length) console.log(`No models found in ${IN}/`);

for (const f of files) {
  const out = `${OUT}/${f.replace(/\.gltf$/i, '.glb').toLowerCase()}`;
  console.log(`Optimizing ${f} -> ${out}`);
  // optimize = dedup, prune unused data, weld, join meshes, resample animation; we add meshopt + webp textures capped at 1024px.
  const r = spawnSync('npx', ['--no-install', 'gltf-transform', 'optimize', `${IN}/${f}`, out,
    '--compress', 'meshopt', '--texture-compress', 'webp', '--texture-size', '1024', '--simplify', 'false'],
    { stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) console.error(`Failed: ${f}`);
}
