# theShrimps2027
Hackathon project for the CUNY AI Innovation Challenge Fall 2027.

## Requirements

- Node.js 22.12 or newer
- npm (included with Node.js)

## Install and run

From a terminal, clone the repository and install the Electron app dependencies:

```sh
git clone https://github.com/sevennethescientist/theShrimps2027.git
cd theShrimps2027
cd my-electron-app
npm install
```

Start the app:

```sh
npm start
```

`npm install` downloads Electron and MediaPipe Pose Landmarker. The pose model is included in `my-electron-app/assets`, so it does not need a separate download.

## Use the app

Open the dashboard from the compact pet window, then select **Start camera** and allow camera access. Choose **Calibrate posture** while sitting comfortably upright to set your personal baseline.

## Tests

Run the pose-analysis tests from `my-electron-app`:

```sh
npm test
```