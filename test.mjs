import assert from 'node:assert/strict';
import {render,defaults} from './engine.mjs';
const w=128,h=128,fill=(rgb,a)=>{const d=new Uint8ClampedArray(w*h*4);for(let i=0;i<d.length;i+=4)d.set([...rgb,a],i);return d;};const go=(d,o={})=>render(d,w,h,{...defaults,...o});
let checks=0;const check=(v)=>{assert.ok(v);checks++};
for(const color of [[255,255,255],[0,0,0],[255,0,0],[0,255,0],[0,0,255],[77,83,192]])for(const shape of ['round','square','ellipse','diamond','line']){const d=fill(color,128),r=go(d,{shape});check(r.data.length===d.length);check(r.opaque>w*h*.35&&r.opaque<w*h*.65);check(r.data.every((v,i)=>i%4!==3||v===0||v===255));check(r.data.every((v,i)=>i%4===3||r.data[i-i%4+3]===0||v===color[i%4]));check(go(d,{shape,alphaMode:'strict'}).opaque===0);check(go(d,{shape,alphaMode:'threshold',cutoff:127}).opaque===w*h);}
for(const hex of ['#000000','#ffffff','#ff0000','#00ff00','#0000ff']){const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));check(go(fill(c,255),{mode:'fabric',fabric:hex}).opaque===0);}
check(go(fill([1,2,3],0)).opaque===0);check(go(fill([1,2,3],255)).opaque===w*h);check(go(fill([1,2,3],100),{cutoff:120}).opaque===0);const a=go(fill([90,120,160],128),{pitch:5}).data,b=go(fill([90,120,160],128),{pitch:19}).data;check(a.some((v,i)=>v!==b[i]));console.log(checks+' checks passed');

for(const shape of ['round','ellipse','square','diamond','line']){
 const W=137,H=91,d=new Uint8ClampedArray(W*H*4);for(let i=0;i<d.length;i++)d[i]=(i*73+Math.floor(i/13))%256;
 const o={...defaults,shape,angle:135,pitch:19,mode:'fabric'},whole=render(d,W,H,o),joined=new Uint8ClampedArray(d.length);let count=0;
 for(let y=0;y<H;y+=17)for(let x=0;x<W;x+=23){const tw=Math.min(23,W-x),th=Math.min(17,H-y),tile=new Uint8ClampedArray(tw*th*4);for(let r=0;r<th;r++)tile.set(d.subarray(((y+r)*W+x)*4,((y+r)*W+x+tw)*4),r*tw*4);const p=render(tile,tw,th,o,x,y);count+=p.opaque;for(let r=0;r<th;r++)joined.set(p.data.subarray(r*tw*4,(r+1)*tw*4),((y+r)*W+x)*4);}
 check(joined.every((v,i)=>v===whole.data[i]));check(count===whole.opaque);
}
console.log(checks+' checks passed including tiled continuity');

const proxySource=new Uint8ClampedArray([255,0,0,128,22,33,44,255,10,20,30,0]);
const proxy=render(proxySource,3,1,{...defaults,pitch:.8},0,0,true);
const binary=render(proxySource,3,1,{...defaults,pitch:.8});
check(proxy.data[3]===128);check(proxy.data[7]===255);check(proxy.data[11]===0);check(binary.data.every((v,i)=>i%4!==3||v===0||v===255));
console.log(checks+' checks passed including proxy coverage');
