export const DEFAULTS = Object.freeze({ delay: 15, sensitivity: 1, recovery: 3, size: 240, reducedMotion: false });
export function cleanSettings(input = {}) {
  return {
    delay: [5,10,15,30].includes(Number(input.delay)) ? Number(input.delay) : DEFAULTS.delay,
    sensitivity: Number.isFinite(Number(input.sensitivity)) && Number(input.sensitivity) >= .7 && Number(input.sensitivity) <= 1.5 ? Number(input.sensitivity) : 1,
    recovery: 3,
    size: [200,240,300].includes(Number(input.size)) ? Number(input.size) : 240,
    reducedMotion: input.reducedMotion === true,
  };
}
export function extractFeatures(points, aspect = 4/3) {
  if (!points || points.length < 13 || !Number.isFinite(aspect) || aspect <= 0) return null;
  for (const i of [0,11,12]) {
    const p = points[i];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || (p.visibility ?? 1) < .65) return null;
  }
  const nose=points[0],left=points[11],right=points[12];
  const shoulderWidth=Math.hypot((left.x-right.x)*aspect,left.y-right.y);
  if (shoulderWidth < .08) return null;
  const shoulderY=(left.y+right.y)/2;
  return { headDrop:(nose.y-shoulderY)/shoulderWidth, shoulderY, shoulderWidth };
}
function median(values) { const sorted=[...values].sort((a,b)=>a-b); return sorted[Math.floor(sorted.length/2)]; }
export function createBaseline(samples) {
  if (!Array.isArray(samples) || samples.length < 20) throw new Error('Keep your face and both shoulders visible for five seconds.');
  if (samples.some(s=>!s || ['headDrop','shoulderY','shoulderWidth'].some(k=>!Number.isFinite(s[k])))) throw new Error('Invalid calibration measurements.');
  const sorted=samples.map(s=>s.headDrop).sort((a,b)=>a-b);
  if (sorted[Math.floor(sorted.length*.75)]-sorted[Math.floor(sorted.length*.25)] > .12) throw new Error('There was too much movement. Sit comfortably upright and try calibration again.');
  return Object.fromEntries(['headDrop','shoulderY','shoulderWidth'].map(k=>[k,median(samples.map(s=>s[k]))]));
}
export function postureScore(features, baseline) {
  if (!features || !baseline || baseline.shoulderWidth <= 0) return null;
  const scale=features.shoulderWidth/baseline.shoulderWidth;
  if (scale < .55 || scale > 1.8) return null;
  const head=Math.max(0,features.headDrop-baseline.headDrop)/.18;
  const sinking=Math.max(0,features.shoulderY-baseline.shoulderY)/(baseline.shoulderWidth*.2);
  return Math.min(3,head*.85+sinking*.35);
}
export class PostureEngine {
  constructor() { this.reset(); }
  reset() { this.state='upright'; this.badSince=null; this.goodSince=null; this.lastAt=null; this.smoothed=null; }
  update(score,now,settings=DEFAULTS) {
    if (!Number.isFinite(score) || !Number.isFinite(now)) { this.reset(); return {state:'unavailable',progress:0,score:0}; }
    if (this.lastAt!==null && (now-this.lastAt>1500 || now<this.lastAt)) this.reset();
    const dt=this.lastAt===null?100:Math.max(0,now-this.lastAt);
    const alpha=1-Math.exp(-dt/350);
    this.smoothed=this.smoothed===null?score:this.smoothed+alpha*(score-this.smoothed); this.lastAt=now;
    const threshold=1/settings.sensitivity;
    if(this.smoothed>=threshold) {
      this.goodSince=null; this.badSince??=now;
      const progress=Math.min(1,(now-this.badSince)/(settings.delay*1000));
      if(progress>=1)this.state='slouching';
      return {state:this.state==='slouching'?'slouching':'settling',progress,score:this.smoothed};
    }
    this.badSince=null;
    if(this.state==='slouching' && this.smoothed<threshold*.65) {
      this.goodSince??=now;
      if(now-this.goodSince>=settings.recovery*1000) { this.state='upright'; this.goodSince=null; }
    } else this.goodSince=null;
    return {state:this.state,progress:0,score:this.smoothed};
  }
}
export class SessionStats {
  constructor() { this.uprightMs=0;this.slouchingMs=0;this.reminders=0;this.lastAt=null;this.lastState=null; }
  update(state,now) {
    if (this.lastAt!==null) {
      const dt=now-this.lastAt;
      if(dt>=0 && dt<=1500) {
        if(['upright','settling'].includes(this.lastState))this.uprightMs+=dt;
        else if(this.lastState==='slouching')this.slouchingMs+=dt;
      }
    }
    if(state==='slouching' && this.lastState!=='slouching')this.reminders++;
    this.lastAt=now;this.lastState=state;
  }
  pause() { this.lastAt=null;this.lastState=null; }
}
