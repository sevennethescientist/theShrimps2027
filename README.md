# The Shrimps — Posture Pal

A Windows-first Electron desktop companion that uses local webcam pose estimation to give gentle posture reminders. The supplied seahorse and shrimp aquarium designs are preserved. The creature swims gently; sustained slouching triggers an animated transition into the shrimp. Returning toward the calibrated upright position restores the seahorse.

## Run the application

Install Node.js 22.12 or newer (an LTS installation is recommended) from https://nodejs.org/.

Open a terminal in this repository and run:

```sh
cd my-electron-app
npm install
npm run setup
npm test
npm start
```

The camera is off at startup. Try the transformation preview without a camera, or enable the camera and calibrate for five seconds. The separate floating pet stays above your normal applications.

**See [HOW-TO-ADD-AND-TEST.md](HOW-TO-ADD-AND-TEST.md) for the exact add/replace list, Windows test checklist, and troubleshooting.**

## Included features

- Transparent, always-on-top, draggable aquarium overlay using the team's original art.
- Gentle seahorse swimming, bubbles, and a smooth seahorse/shrimp transition.
- Camera-free manual preview and demo loop, clearly labeled as previews.
- Real MediaPipe Pose Landmarker inference in a background worker.
- Personal calibration, confidence checks, smoothed posture estimates, sustained-change reminder timing, and recovery timing.
- Safe behavior when the user leaves the frame or camera processing stalls.
- Camera selection, pause/resume, adjustable sensitivity/timing, pet sizing, reduced motion, click-through, hide/show, tray menu, and quit.
- In-memory session totals and optional CSV export. Only settings persist automatically.
- Automated posture tests and Windows packaging commands.

## Privacy and limitations

Camera capture starts only after a user action. Audio is never requested. Frames and landmarks are processed locally and are not uploaded, recorded, or stored. The session summary contains aggregate counters only and is discarded when the app exits unless you export it.

This is a hackathon posture-awareness prototype, not a clinically validated measurement. It compares approximate head and shoulder geometry with your calibrated baseline; it cannot directly measure spinal curvature or exact head-to-screen distance. Lighting, camera angle, reaching, and camera movement can affect estimates. Recalibrate if you change seats or move the camera.

## Development

The application code is in `my-electron-app/`. Run its npm commands from that folder. `dist/` and `release/` are generated and should not be committed. Original graphics remain unchanged in `assets/`; smaller runtime versions are in `assets/optimized/`.

The build uses JavaScript, HTML, CSS, Electron, MediaPipe Tasks Vision, and esbuild. Python is **not required** to run or build the app. The optional `scripts/optimize-assets.py` is only for maintainers who want to regenerate the optimized SVG exports and requires Pillow.

## Packaging

From `my-electron-app/` on Windows:

```sh
npm run pack:win
```

This creates a portable executable in `release/`. The executable is unsigned unless the project adds a signing certificate. A ZIP package can be produced with `npm run pack:win:zip`. Packaged users do not need Node.js or a development editor.

The website can remain in Base44. Upload the Windows executable or application ZIP as a GitHub Release asset and point the website's Download button at that asset. Keep large release packages out of normal Git source commits.

## Third-party components

Electron: https://www.electronjs.org/ (MIT).
MediaPipe: https://github.com/google-ai-edge/mediapipe (Apache-2.0).
Official pose model: https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task.
Original aquarium illustrations remain the supplied team's artwork; the optimizer only downsizes embedded PNG data and retains the vector geometry.
