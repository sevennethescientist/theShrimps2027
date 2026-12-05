import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const target = new URL('../assets/models/pose_landmarker_lite.task', import.meta.url);
const expected = '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a';
await mkdir(new URL('../assets/models/', import.meta.url), { recursive: true });
let valid = false;
try { valid = createHash('sha256').update(await readFile(target)).digest('hex') === expected; } catch {}
if (!valid) {
  console.log('Downloading the official pose model (one-time setup)…');
  const response = await fetch('https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task');
  if (!response.ok) throw new Error(`Model download failed: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== expected) throw new Error('Pose model checksum does not match. No model was installed.');
  const temp = new URL('../assets/models/pose_landmarker_lite.task.tmp', import.meta.url);
  await writeFile(temp, bytes); await rename(temp, target);
}
try { await access(new URL('../node_modules/electron/dist/', import.meta.url)); }
catch {
  console.log('Installing the Electron runtime…');
  const result = spawnSync(process.execPath, ['node_modules/electron/install.js'], { cwd: root, stdio: 'inherit' });
  if (result.status !== 0) throw new Error('Electron runtime installation failed.');
}
console.log('Setup complete. Run npm start. Runtime camera processing is local.');
