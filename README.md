# theShrimps2027
Hackathon project for the CUNY AI Innovation Challenge Fall 2027.

The name of this project is "Posture Pal."

“Posture Pal” is a desktop pet application that takes the form of a fish tank. It notifies people when they are slouching while using their computer. The app can be pinned to the top of other applications and browser tabs and tracks the posture of the user from their webcam feed. 

We will be using Electron for the visual interface, as they provide features for a frameless, semi-transparent browser window that sits on top of other applications in the corner of your screen. The pose estimation will be done using Google's MediaPipe Pose Landmarker (documentation: https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker) with an input stream from the user’s webcam. All AI/Computer Vision processing is done locally on the user’s device.

The digital fish tank sits on top of all other application windows. When media pipeline webcam feed detects that the user is sitting upright, the image should be a seahorse (assets/seahorse_mockup.svg). Otherwise, it should be a shrimp (shrimp_mockup.svg).

Ideally, they should be animated with a subtle floating motion to show movement in the water.

However, with a press of a button above the indicator, you can open the user's dashboard. The user's dashboard should report data about their posture patterns, provide a calibration function for the pose estimator/webcam feed, and provide tips for keeping healthy working habits when sitting at a desk for extended periods of time.

The dashbaord interface should be inviting with a cool color palette, mimicking the appearance of an underwater view.

Dashboard Features:
- A calendar that records your activity
- A model chart that reports your posture over time
- A random tip about healthy working habits, such as "Remember to take a break every 20 minutes
- A camera / pose estimation calibration section

