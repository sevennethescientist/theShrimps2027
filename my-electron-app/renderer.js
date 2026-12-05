import './pet-animation.mjs';
import {DEFAULTS,cleanSettings,extractFeatures,createBaseline,postureScore,PostureEngine,SessionStats} from './posture.mjs';
const $=selector=>document.querySelector(selector);
const video=$('#preview-video'),canvas=$('#pose-canvas'),ctx=canvas.getContext('2d'),pet=$('#dashboard-pet');
const engine=new PostureEngine(),stats=new SessionStats();
let settings={...DEFAULTS};
try{settings=cleanSettings(JSON.parse(localStorage.getItem('shrimps-settings')||'{}'));}catch{}
let stream=null,worker=null,frameTimer=null,watchdog=null,workerInitCancel=null,modelReady=false;
let starting=false,busy=false,visible=false,generation=0,lastPoseAt=0;
let baseline=null,baselineCamera=null,calibration=null,activeCamera=null;
let demo=false,demoShrimp=false,demoTimer=null,lastPublished='',currentState='idle',lastDesktopSize=null;
const copy={
  idle:['Ready when you are','Enable your camera to set up posture reminders, or try the animation below.','Taking it easy'],
  loading:['Getting ready','Your camera and the local pose model are starting.','Starting camera'],
  uncalibrated:['You’re in view','Sit naturally upright, then calibrate to begin your posture reminders.','Calibration needed'],
  calibrating:['Learning your upright','Hold your comfortable upright position while we collect a short baseline.','Calibrating'],
  upright:['Looking comfortable','Your seahorse is keeping you company. Small movements are normal.','Upright'],
  settling:['Checking a change','A brief movement is fine. The reminder waits for a sustained change.','Checking posture'],
  slouching:['Feeling a little shrimpy?','Try returning to your calibrated upright position. Your seahorse will come back after three stable seconds.','Posture reminder'],
  unavailable:['Looking for you','Keep your face and both shoulders in view. Posture reminders are paused while tracking is uncertain.','Tracking paused'],
  paused:['Taking a breather','Your camera is off. Resume when you’re ready to continue.','Camera off'],
};
function render(state,{preview=false}={}){
  currentState=state;const [title,detail,chip]=copy[state];
  pet.setState(state,{reducedMotion:settings.reducedMotion});
  $('#status-title').textContent=preview?'Preview · '+title:title;
  $('#status-detail').textContent=preview?'Animation preview only. Your camera is off and no posture is being measured.':detail;
  $('#state-chip').textContent=preview?'Demo preview':chip;
  $('#state-chip').classList.toggle('warm',state==='slouching');
  $('#mode-badge').textContent=preview?'Demo preview':stream?(baseline?'Tracking locally':'Camera setup'):'Camera off';
  const data={state,label:title,demo:preview,tracking:Boolean(stream)&&!starting,reducedMotion:settings.reducedMotion};
  const json=JSON.stringify(data);if(json!==lastPublished){window.desktop?.publish(data);lastPublished=json;}
}
function notify(message='',error=false){$('#notice').textContent=message;$('#notice').hidden=!message;$('#notice').classList.toggle('error',error);}
function updateControls(){
  $('#camera-start').textContent=starting?'Cancel camera setup':stream?'Pause camera':'Start camera';
  $('#camera-badge').textContent=stream?'Camera on':'Camera off';
  $('#camera-preview').classList.toggle('live',Boolean(stream));$('#local-label').hidden=!stream;
  $('#calibrate').disabled=!stream||starting||!visible||Boolean(calibration);
  $('#calibrate').textContent=calibration?'Calibrating…':baseline?'Recalibrate posture':'Calibrate posture';
  $('#calibration-badge').textContent=calibration?'In progress':baseline?'Calibrated':'Not calibrated';
  $('#demo-toggle').disabled=Boolean(stream)||starting;$('#demo-cycle').disabled=Boolean(stream)||starting;
  $('#demo-toggle').title=stream?'Pause the camera to try the preview.':'Preview the pet transformation.';
  $('#camera-select').disabled=starting;
}
function stopDemo(){clearInterval(demoTimer);demoTimer=null;demo=false;demoShrimp=false;$('#demo-toggle').textContent='Try shrimp transformation';$('#demo-cycle').textContent='Play demo loop';}
function preview(shrimp){demo=true;demoShrimp=shrimp;render(shrimp?'slouching':'upright',{preview:true});$('#demo-toggle').textContent=shrimp?'Bring back the seahorse':'Try shrimp transformation';}
$('#demo-toggle').onclick=()=>{if(!stream&&!starting){clearInterval(demoTimer);demoTimer=null;$('#demo-cycle').textContent='Play demo loop';preview(!demoShrimp);notify('Preview mode. Start your camera and calibrate for live posture tracking.');}};
$('#demo-cycle').onclick=()=>{
  if(stream||starting)return;
  if(demoTimer){stopDemo();render('idle');notify();return;}
  preview(false);$('#demo-cycle').textContent='Stop demo loop';
  demoTimer=setInterval(()=>preview(!demoShrimp),4500);
  notify('Demo loop: seahorse and shrimp alternate every 4.5 seconds. No camera is being used.');
};
function saveSettings(){
  const previous=settings;
  settings=cleanSettings({sensitivity:$('#sensitivity').value,delay:$('#reminder-delay').value,size:$('#pet-size').value,reducedMotion:$('#reduce-motion').checked});
  $('#sensitivity-value').textContent=settings.sensitivity<.9?'Relaxed':settings.sensitivity>1.2?'Sensitive':'Balanced';
  try{localStorage.setItem('shrimps-settings',JSON.stringify(settings));}catch{}
  if(settings.delay!==previous.delay||settings.sensitivity!==previous.sensitivity)engine.reset();
  if(settings.size!==lastDesktopSize){window.desktop?.setSize(settings.size);lastDesktopSize=settings.size;}
  render(currentState,{preview:demo});
}
$('#sensitivity').value=settings.sensitivity;$('#reminder-delay').value=settings.delay;$('#pet-size').value=settings.size;$('#reduce-motion').checked=settings.reducedMotion;
for(const id of ['sensitivity','reminder-delay','pet-size','reduce-motion'])$('#'+id).addEventListener(id==='sensitivity'?'input':'change',saveSettings);
function clearCalibration(){baseline=null;baselineCamera=null;calibration=null;$('#calibration-progress').hidden=true;$('#calibration-help').textContent='Sit naturally upright for five seconds to set your personal baseline.';engine.reset();}
function pauseCamera({forget=false,dropModel=false}={}){
  generation++;starting=false;workerInitCancel?.();workerInitCancel=null;
  clearInterval(frameTimer);clearInterval(watchdog);
  // Keep a ready model idle without camera frames so resume does not reload WASM.
  if(dropModel||!modelReady){worker?.terminate();worker=null;modelReady=false;}
  for(const track of stream?.getTracks()||[]){track.onended=null;track.stop();}
  stream=null;video.pause();video.srcObject=null;video.load();busy=false;visible=false;calibration=null;
  if(forget)clearCalibration();
  $('#calibration-progress').hidden=true;engine.reset();stats.pause();
  ctx.clearRect(0,0,canvas.width,canvas.height);render('paused');updateControls();updateStats();
}
async function listCameras(token){
  try{
    const devices=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
    if(token!==generation)return;const selected=activeCamera;
    $('#camera-select').replaceChildren(new Option('Default camera',''));
    devices.forEach((device,i)=>$('#camera-select').add(new Option(device.label||`Camera ${i+1}`,device.deviceId)));
    if(devices.some(d=>d.deviceId===selected))$('#camera-select').value=selected;
  }catch{}
}
async function startCamera(){
  stopDemo();const token=++generation;starting=true;render('loading');notify('Starting your camera and local pose model…');updateControls();
  try{
    const chosen=$('#camera-select').value;
    const input=await navigator.mediaDevices.getUserMedia({video:{...(chosen?{deviceId:{exact:chosen}}:{}),width:{ideal:640},height:{ideal:480},frameRate:{ideal:10,max:15}},audio:false});
    if(token!==generation){input.getTracks().forEach(t=>t.stop());return;}
    stream=input;activeCamera=stream.getVideoTracks()[0].getSettings().deviceId||chosen||'default';
    if(baselineCamera&&baselineCamera!==activeCamera)clearCalibration();
    stream.getTracks().forEach(track=>{track.onended=()=>{pauseCamera({forget:true});notify('Your camera disconnected. Reconnect it and start the camera again.',true);};});
    video.srcObject=stream;
    await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('The camera preview did not become ready. Pause, then start the camera again.')),10000);video.play().then(value=>{clearTimeout(timeout);resolve(value);},error=>{clearTimeout(timeout);reject(error);});});
    if(token!==generation)return;
    // Device enumeration is optional and must not block model startup.
    listCameras(token);updateControls();
    if(!worker||!modelReady){
    worker=new Worker(new URL('pose-worker.js',import.meta.url));const pendingWorker=worker;
    await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(new Error('Posture tracking took too long to load. Pause, then try starting again.')),45000);
      workerInitCancel=()=>{clearTimeout(timeout);reject(new DOMException('Canceled','AbortError'));};
      pendingWorker.onerror=event=>{clearTimeout(timeout);reject(new Error(event.message||'Could not start the tracking worker.'));};
      pendingWorker.onmessage=({data})=>{if(data.type==='ready'){clearTimeout(timeout);resolve();}else if(data.type==='error'){clearTimeout(timeout);reject(new Error(data.message));}};
      pendingWorker.postMessage({type:'init',base:new URL('.',location.href).href});
    });
    if(token!==generation)return;workerInitCancel=null;modelReady=true;
    }
    worker.onmessage=({data})=>{
      if(token!==generation||data.token!==token)return;busy=false;
      if(data.type==='pose'){lastPoseAt=performance.now();handlePose(data.points,lastPoseAt);}
      else if(data.type==='error'){pauseCamera({dropModel:true});notify('Tracking stopped: '+data.message,true);}
    };
    worker.onerror=()=>{if(token===generation){pauseCamera({dropModel:true});notify('Tracking stopped unexpectedly. Start the camera to try again.',true);}};
    starting=false;lastPoseAt=performance.now();notify(baseline?'Tracking resumed. Recalibrate if your camera or seat has moved.':'Keep your face and both shoulders in view, then calibrate.');updateControls();render('unavailable');
    frameTimer=setInterval(async()=>{
      if(busy||!worker||video.readyState<2)return;busy=true;
      try{
        const bitmap=await createImageBitmap(video);
        if(token!==generation||!worker){bitmap.close();return;}
        worker.postMessage({type:'frame',bitmap,timestamp:performance.now(),token},[bitmap]);
      }catch{if(token===generation){busy=false;handlePose(null,performance.now());}}
    },120);
    watchdog=setInterval(()=>{
      if(performance.now()-lastPoseAt>2000){visible=false;engine.reset();stats.pause();if(calibration){calibration.samples=[];calibration.since=null;$('#calibration-progress').value=0;}render('unavailable');updateControls();}
    },500);
  }catch(error){
    if(token!==generation)return;pauseCamera();
    const messages={NotAllowedError:'Camera permission was denied. Allow camera access in Windows privacy settings, then try again.',NotFoundError:'No webcam was found. Connect a webcam and try again.',NotReadableError:'The webcam is busy or unavailable. Close other camera apps and try again.',OverconstrainedError:'The selected camera is unavailable. Select Default camera and try again.'};
    notify(messages[error.name]||'Could not start tracking: '+error.message,true);
  }
}
function drawPose(points){
  const width=video.videoWidth||640,height=video.videoHeight||480;
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  ctx.clearRect(0,0,width,height);if(!points)return;
  ctx.strokeStyle='#8df0d4';ctx.fillStyle='#c4fff0';ctx.lineWidth=3;
  for(const [a,b]of [[11,12],[0,7],[0,8]]){
    if((points[a]?.visibility??0)<.65||(points[b]?.visibility??0)<.65)continue;
    ctx.beginPath();ctx.moveTo(points[a].x*width,points[a].y*height);ctx.lineTo(points[b].x*width,points[b].y*height);ctx.stroke();
  }
  for(const i of [0,7,8,11,12]){const p=points[i];if(!p||(p.visibility??0)<.65)continue;ctx.beginPath();ctx.arc(p.x*width,p.y*height,4,0,Math.PI*2);ctx.fill();}
}
function handlePose(points,now){
  const features=extractFeatures(points,(video.videoWidth||640)/(video.videoHeight||480));visible=Boolean(features);drawPose(points);
  if(calibration){
    if(now-calibration.started>20000){calibration=null;$('#calibration-progress').hidden=true;render('uncalibrated');notify('Calibration needs five consecutive seconds with your face and shoulders visible. Try again.',true);}
    else if(!features){calibration.samples=[];calibration.since=null;$('#calibration-progress').value=0;$('#calibration-help').textContent='Your face or shoulders moved out of view. The five-second countdown will restart.';render('unavailable');}
    else{
      calibration.since??=now;calibration.samples.push(features);const elapsed=now-calibration.since;
      $('#calibration-progress').value=Math.min(100,elapsed/50);$('#calibration-help').textContent=`Hold your comfortable upright for ${Math.max(1,Math.ceil((5000-elapsed)/1000))} more seconds.`;render('calibrating');
      if(elapsed>=5000&&calibration.samples.length>=20){
        try{baseline=createBaseline(calibration.samples);baselineCamera=activeCamera;engine.reset();$('#calibration-help').textContent='Baseline set. Recalibrate if you move your camera or change seats.';render('upright');notify('You’re all set. Your desktop pet will react to sustained posture changes.');}
        catch(error){render('uncalibrated');notify(error.message,true);}
        calibration=null;$('#calibration-progress').hidden=true;
      }
    }
  }else if(baseline){
    const result=engine.update(postureScore(features,baseline),now,settings);render(result.state);stats.update(result.state,now);updateStats();
  }else render(features?'uncalibrated':'unavailable');
  updateControls();
}
$('#camera-start').onclick=()=>{if(stream||starting){pauseCamera();notify('Camera paused and released.');}else startCamera();};
$('#camera-select').onchange=()=>{const running=Boolean(stream)||starting;pauseCamera({forget:true});if(running)startCamera();};
$('#calibrate').onclick=()=>{
  if(!stream||!visible||starting)return;
  baseline=null;calibration={started:performance.now(),since:null,samples:[]};engine.reset();stats.pause();$('#calibration-progress').hidden=false;$('#calibration-progress').value=0;notify();render('calibrating');updateControls();
};
function format(ms){const seconds=Math.floor(ms/1000);return `${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`;}
function updateStats(){$('#tracked-time').textContent=format(stats.uprightMs+stats.slouchingMs);$('#reminder-count').textContent=stats.reminders;$('#reminder-time').textContent=format(stats.slouchingMs);}
$('#export-report').onclick=()=>{
  const csv=`metric,value\ntracked_seconds,${Math.round((stats.uprightMs+stats.slouchingMs)/1000)}\nshrimp_mode_seconds,${Math.round(stats.slouchingMs/1000)}\nreminder_count,${stats.reminders}\n`;
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'})),a=document.createElement('a');a.href=url;a.download='posture-pal-session.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
};
$('#show-pet').onclick=()=>{if(window.desktop)window.desktop.showOverlay();else notify('Run npm start to use the separate floating desktop pet.');};
$('#hide-pet').onclick=()=>window.desktop?.hideOverlay();
$('#quit').onclick=()=>{pauseCamera();window.desktop?.quit();};
$('#click-through').onchange=()=>window.desktop?.setClickThrough($('#click-through').checked);
window.desktop?.onCameraToggle(()=>{if(stream||starting){pauseCamera();notify('Camera paused and released.');}else startCamera();});
window.desktop?.onDesktopStatus(value=>{$('#click-through').checked=Boolean(value.clickThrough);});
window.addEventListener('beforeunload',()=>{for(const track of stream?.getTracks()||[])track.stop();worker?.terminate();});
document.addEventListener('pet-error',event=>notify(event.detail,true));
if(!window.desktop){$('#quit').hidden=true;$('#hide-pet').disabled=true;$('#click-through').disabled=true;$('#window-help').textContent='Interface preview. Start the Electron app for floating pet and tray controls.';}
saveSettings();updateStats();updateControls();render('idle');
