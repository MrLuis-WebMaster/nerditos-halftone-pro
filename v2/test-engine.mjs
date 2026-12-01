import {maskTile,scan,stats,matchStats,restrictMask} from './domain.mjs';
import {packBits,MaskedPSD,inspectLayerMasks} from './psd.mjs';
let checks=0;const check=(v)=>{if(!v)throw Error('Check '+(checks+1));checks++};
const rgba=Uint8ClampedArray.of(255,0,0,255,0,0,0,128,255,255,255,0,100,50,20,200);
check(String(maskTile(rgba,4,1,{tool:'alpha'}))==='255,0,0,0');
check(String(maskTile(rgba,4,1,{tool:'alpha',alphaMode:'threshold',cutoff:128}))==='255,255,0,255');
check(String(maskTile(rgba,4,1,{tool:'color',fabric:'#000000',tolerance:0}))==='255,0,0,200');
check(String(maskTile(rgba,4,1,{tool:'halftone',mode:'alpha'})).split(',').every(x=>x==='255'||x==='0'));
const w=301,h=20,a=new Uint8ClampedArray(w*h*4);for(let i=0;i<a.length;i++)a[i]=(i*73)%256;
const m=maskTile(a,w,h,{pitch:11,angle:31});const tile=maskTile(a.slice(w*4*7),w,h-7,{pitch:11,angle:31},0,7);check(String(m.slice(w*7))===String(tile));
function unpack(p){const a=[];for(let i=0;i<p.length;){let n=p[i++];if(n<128){for(let j=0;j<=n;j++)a.push(p[i++])}else if(n>128){let v=p[i++];for(let j=0;j<257-n;j++)a.push(v)}}return a}
for(const n of [1,2,3,127,128,129,257,30000])for(const f of [i=>9,i=>i%256,i=>Math.floor(i/5)%256,i=>i%17===0?9:i%2]){const a=Uint8Array.from({length:n},(_,i)=>f(i));check(String(unpack(packBits(a)))===String(a))}
const psd=new MaskedPSD(4,1,'NERDITOS | Test | 1');psd.push(rgba,Uint8Array.of(255,0,0,255));const parts=psd.finish(),bytes=Uint8Array.from(parts.flatMap(x=>Array.from(x))),v=new DataView(bytes.buffer);check(String.fromCharCode(...bytes.slice(0,4))==='8BPS');check(v.getUint32(14)===1&&v.getUint32(18)===4);let p=26;p+=4+v.getUint32(p);p+=4+v.getUint32(p);const layerSection=v.getUint32(p);p+=4;check(layerSection>0);p+=4;check(v.getInt16(p)===-1);p+=2+16;check(v.getUint16(p)===5);p+=2;check(v.getInt16(p+24)===-2);p+=30+12;const extra=v.getUint32(p);p+=4;check(extra>20&&v.getUint32(p)===20);check(inspectLayerMasks(bytes)[0].hasMask&&inspectLayerMasks(bytes)[0].name==='NERDITOS | Test | 1');
check(matchStats({w:4,h:1,...scan(stats(),Uint8Array.of(255,0,0,255))},{w:4,h:1,...scan(stats(),Uint8Array.of(255,0,0,255))}));
console.log(checks+' checks: mask operations, tile continuity, PackBits and PSD mask metadata');
const sel=restrictMask(Uint8Array.of(0,255,0,255),rgba,Uint8Array.of(0,255,128,128));check(String(sel)==='255,255,0,228');console.log(checks+' checks including selection blending');