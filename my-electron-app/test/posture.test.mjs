import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULTS,cleanSettings,extractFeatures,createBaseline,postureScore,PostureEngine,SessionStats} from '../posture.mjs';
const config={...DEFAULTS,delay:5};
function feed(engine,score,start,duration,settings=config){let value;for(let t=start;t<=start+duration;t+=100)value=engine.update(score,t,settings);return value;}
const reference={headDrop:-.5,shoulderY:.6,shoulderWidth:.4};
test('upright tracking remains a seahorse',()=>{assert.equal(feed(new PostureEngine(),0,0,10000).state,'upright');});
test('a brief movement does not trigger shrimp mode',()=>{const engine=new PostureEngine();assert.equal(feed(engine,2,0,2000).state,'settling');assert.equal(feed(engine,0,2100,2000).state,'upright');});
test('sustained slouching triggers after the configured delay',()=>{const engine=new PostureEngine();assert.equal(feed(engine,2,0,4900).state,'settling');assert.equal(engine.update(2,5000,config).state,'slouching');});
test('shrimp mode needs three stable recovery seconds',()=>{const engine=new PostureEngine();feed(engine,2,0,6000);assert.equal(feed(engine,0,6100,1000).state,'slouching');assert.equal(feed(engine,0,7200,3500).state,'upright');});
test('missing landmarks interrupt a pending reminder',()=>{const engine=new PostureEngine();feed(engine,2,0,4000);assert.equal(engine.update(null,4100,config).state,'unavailable');assert.equal(feed(engine,2,4200,2000).state,'settling');});
test('a camera stall cannot count toward a continuous slouch',()=>{const engine=new PostureEngine();feed(engine,2,0,4000);assert.equal(engine.update(2,10000,config).progress,0);});
test('uncertain posture interrupts the pending slouch countdown',()=>{const engine=new PostureEngine();feed(engine,2,0,3000);feed(engine,.8,3100,2000);assert.equal(feed(engine,2,5200,2000).state,'settling');});
test('higher sensitivity responds to smaller deviations',()=>{const low=new PostureEngine(),high=new PostureEngine();assert.equal(feed(low,.8,0,6000,{...config,sensitivity:.7}).state,'upright');assert.equal(feed(high,.8,0,6000,{...config,sensitivity:1.5}).state,'slouching');});
test('backwards timestamps reset timers',()=>{const engine=new PostureEngine();feed(engine,2,1000,4000);assert.equal(engine.update(2,100,config).progress,0);});
test('landmark confidence and size checks reject uncertain poses',()=>{
 const points=Array.from({length:33},()=>({x:.5,y:.5,visibility:1}));points[0].y=.3;points[11]={x:.3,y:.6,visibility:1};points[12]={x:.7,y:.6,visibility:1};
 assert.ok(extractFeatures(points));points[12].visibility=.1;assert.equal(extractFeatures(points),null);assert.equal(extractFeatures(null),null);assert.equal(extractFeatures(points,NaN),null);
});
test('calibration uses a median and rejects insufficient samples',()=>{assert.throws(()=>createBaseline([]));const samples=Array.from({length:25},()=>({...reference}));samples.push({...reference,headDrop:10});assert.deepEqual(createBaseline(samples),reference);});
test('moving too much prevents a misleading baseline',()=>{const samples=Array.from({length:30},(_,i)=>({...reference,headDrop:i/20}));assert.throws(()=>createBaseline(samples),/movement/);});
test('a head drop raises the score, major framing changes suspend it',()=>{assert.equal(postureScore(reference,reference),0);assert.ok(postureScore({...reference,headDrop:0},reference)>1);assert.equal(postureScore({...reference,shoulderWidth:.1},reference),null);assert.equal(postureScore(null,reference),null);});
test('settings reject corrupted saved values',()=>{assert.deepEqual(cleanSettings({delay:-20,sensitivity:NaN,size:999,reducedMotion:'yes'}),{...DEFAULTS});assert.equal(cleanSettings({delay:'5',size:'200',sensitivity:'1.3'}).delay,5);});
test('session totals exclude pauses and gaps and count one reminder per episode',()=>{
 const stats=new SessionStats();stats.update('upright',0);stats.update('upright',1000);stats.update('slouching',2000);stats.update('slouching',3000);stats.pause();stats.update('upright',20000);
 assert.equal(stats.uprightMs,2000);assert.equal(stats.slouchingMs,1000);assert.equal(stats.reminders,1);
 stats.update('upright',30000);assert.equal(stats.uprightMs,2000);
});
