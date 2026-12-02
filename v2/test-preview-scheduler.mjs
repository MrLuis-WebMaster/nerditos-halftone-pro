import assert from 'node:assert/strict';
import {createLatestPreview} from './preview-scheduler.mjs';
let id=0,now=0;const timers=new Map();
const clock={setTimeout(f,ms){const n=++id;timers.set(n,{f,t:now+ms});return n},clearTimeout(n){timers.delete(n)}};
function tick(ms){const end=now+ms;for(;;){const e=[...timers].filter(([,x])=>x.t<=end).sort((a,b)=>a[1].t-b[1].t)[0];if(!e)break;timers.delete(e[0]);now=e[1].t;e[1].f()}now=end}
const workers=[],results=[],errors=[],states=[];
const p=createLatestPreview({clock,delay:20,timeout:100,makeWorker(){const w={sent:[],dead:false,postMessage(x){this.sent.push(x)},terminate(){this.dead=true}};workers.push(w);return w},onResult:(d,r)=>results.push([d,r]),onError:(e,r)=>errors.push([e.message,r]),onState:b=>states.push(b)});
for(let i=0;i<60;i++)p.request({i},i);tick(20);assert.equal(workers.length,1);assert.deepEqual(workers[0].sent,[{i:59}]);
for(let i=60;i<120;i++)p.request({i},i);assert.equal(workers[0].sent.length,1);workers[0].onmessage({data:'stale'});assert.deepEqual(results,[]);tick(20);assert.deepEqual(workers[0].sent,[{i:59},{i:119}]);workers[0].onmessage({data:'latest'});assert.deepEqual(results,[['latest',119]]);assert.equal(p.isPending(),false);
p.request({i:120},120);tick(20);tick(100);assert.equal(errors.length,1);assert.equal(workers[0].dead,true);assert.equal(p.isPending(),false);
p.request({i:121},121);tick(20);assert.equal(workers.length,2);workers[1].onmessage({data:'recovered'});assert.deepEqual(results.at(-1),['recovered',121]);
p.request({i:122},122);tick(20);p.cancel();assert.equal(workers[1].dead,true);assert.equal(p.isPending(),false);assert.equal(states.at(-1),false);
console.log('PASS: latest-only preview, 120 rapid changes, stale result ignored, reusable worker, timeout and recovery');
