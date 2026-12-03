import assert from 'node:assert/strict';
import {render,defaults as legacy} from '../engine.mjs';
import {maskTile,normalize,sampleOpaqueColor} from './domain.mjs';
let seed=0xdecafbad;const rnd=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
function picture(w,h){const a=new Uint8ClampedArray(w*h*4);for(let i=0;i<a.length;i++)a[i]=Math.floor(rnd()*256);return a;}
function oracle(data,w,h,input,x,y,proxy){
 const o=normalize(input),out=render(data,w,h,{...legacy,...o,pitch:input.proxyPitch||o.pitch,inkMode:'original',alphaMode:'screen',cutoff:1},x,y,proxy),mask=new Uint8Array(w*h);
 for(let i=0;i<mask.length;i++)mask[i]=out.data[i*4+3];return mask;
}
const shapes=['round','ellipse','diamond','square','line'],modes=['fabric','alpha','light','dark','uniform'];
for(let t=0;t<24;t++){
 const w=18+Math.floor(rnd()*24),h=12+Math.floor(rnd()*20),data=picture(w,h);
 const input={tool:'halftone',mode:modes[t%modes.length],shape:shapes[t%shapes.length],pitch:2+rnd()*40,angle:rnd()*180,strength:rnd()*100,density:rnd()*200,gamma:.25+rnd()*2.75,tolerance:rnd()*100,fabric:'#'+[0,0,0].map(()=>Math.floor(rnd()*256).toString(16).padStart(2,'0')).join(''),proxyPitch:t%2?undefined:1+rnd()*6};
 const x=Math.floor(rnd()*8),y=Math.floor(rnd()*8),proxy=t%3===0;
 const got=maskTile(data,w,h,input,x,y,proxy),want=oracle(data,w,h,input,x,y,proxy);
 assert.equal(Buffer.from(got).toString('hex'),Buffer.from(want).toString('hex'),'halftone '+input.mode+' '+input.shape);
}
const color=picture(30,16);
for(let t=0;t<12;t++){
 const fabric='#'+[0,0,0].map(()=>Math.floor(rnd()*256).toString(16).padStart(2,'0')).join(''),tolerance=rnd()*100;
 const got=maskTile(color,30,16,{tool:'color',fabric,tolerance});
 const o=normalize({tool:'color',fabric,tolerance}),br=parseInt(o.fabric.slice(1,3),16),bg=parseInt(o.fabric.slice(3,5),16),bb=parseInt(o.fabric.slice(5,7),16);
 const tol=o.tolerance/100*Math.hypot(Math.max(br,255-br),Math.max(bg,255-bg),Math.max(bb,255-bb));
 for(let i=0;i<got.length;i++){const j=i*4,hit=Math.hypot(color[j]-br,color[j+1]-bg,color[j+2]-bb)<=tol;assert.equal(got[i],hit?0:color[j+3]);}
}
const alpha=picture(20,10);
assert.equal(Buffer.from(maskTile(alpha,20,10,{tool:'alpha'})).toString('hex'),Buffer.from(Uint8Array.from(alpha.filter((_,i)=>i%4===3),v=>v===255?255:0)).toString('hex'));
assert.equal(maskTile(alpha,20,10,{tool:'alpha',alphaMode:'threshold',cutoff:100})[0],alpha[3]>=100?255:0);
assert.equal(sampleOpaqueColor(Uint8ClampedArray.of(1,2,3,0,10,20,30,255),2,1,0,0),null);
assert.equal(sampleOpaqueColor(Uint8ClampedArray.of(1,2,3,0,10,20,30,255),2,1,1,0),'#0a141e');
assert.equal(sampleOpaqueColor(Uint8ClampedArray.of(1,2,3,255),1,1,2,0),null);
console.log('PASS: halftone matches the previous renderer, color distance and opaque sampling (39 checks)');
