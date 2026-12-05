import { mkdir, cp, access } from 'node:fs/promises';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
try { await access('assets/models/pose_landmarker_lite.task'); }
catch { throw new Error('Pose model is missing. Run npm run setup first.'); }
await mkdir('dist/assets', { recursive: true });
for (const file of ['index.html','dashboard.html','styles.css','renderer.js','overlay.js','pet-animation.mjs','posture.mjs']) await cp(file, 'dist/' + file);
await cp('assets/optimized','dist/assets/optimized',{recursive:true});
await cp('assets/models','dist/assets/models',{recursive:true});
await mkdir('dist/vendor', {recursive:true});
await cp('node_modules/@mediapipe/tasks-vision/wasm','dist/vendor/wasm',{recursive:true});
// MediaPipe's WASM loader uses importScripts: bundle this as a classic worker.
await build({entryPoints:['src/pose-worker.mjs'],outfile:'dist/pose-worker.js',bundle:true,format:'iife',target:'chrome130'});
console.log('Posture Pal built successfully.');
