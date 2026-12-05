import {FilesetResolver,PoseLandmarker} from '@mediapipe/tasks-vision';
let detector;
self.onmessage=async({data})=>{
  if(data.type==='init') {
    try {
      const canvas=new OffscreenCanvas(2,2),gl=canvas.getContext('webgl2')||canvas.getContext('webgl');
      if(!gl)throw new Error('Camera tracking needs graphics acceleration. Update your graphics driver or try another PC. You can still use the animation preview.');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      const vision=await FilesetResolver.forVisionTasks(data.base+'vendor/wasm');
      detector=await PoseLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:data.base+'assets/models/pose_landmarker_lite.task',delegate:'CPU'},runningMode:'VIDEO',numPoses:1,minPoseDetectionConfidence:.6,minPosePresenceConfidence:.6,minTrackingConfidence:.6});
      self.postMessage({type:'ready'});
    } catch(error) {self.postMessage({type:'error',message:error.message});}
  } else if(data.type==='frame') {
    try {const result=detector.detectForVideo(data.bitmap,data.timestamp);self.postMessage({type:'pose',points:result.landmarks[0]??null,token:data.token});}
    catch(error){self.postMessage({type:'error',message:error.message,token:data.token});}
    finally{data.bitmap.close();}
  }
};
