import assert from 'node:assert/strict';
import {MaskedPSD,inspectLayerMasks} from './psd.mjs';
// Byte-for-byte identity of compact and legacy PackBits output.
const w=31,h=70,a=Uint8Array.from({length:w*h*4},(_,i)=>i*73%256),m=Uint8Array.from({length:w*h},(_,i)=>i%3?255:0);
const p=new MaskedPSD(w,h,'Mask'),q=new MaskedPSD(w,h,'Mask',300,{compact:true});p.push(a,m);q.push(a,m);
const old=new Uint8Array(await new Blob(p.finish()).arrayBuffer()),modern=new Uint8Array(await q.finishBlob().arrayBuffer());
assert.deepEqual(modern,old);assert.equal(inspectLayerMasks(modern)[0].hasMask,true);
// Same dimensions as the reported 100.7 MP image, highly compressible synthetic artwork.
// Stream 32 rows at a time; never allocate a full RGBA frame.
const W=8976,H=11216,large=new MaskedPSD(W,H,'Large mask',300,{compact:true});
const band=new Uint8Array(W*32*4).fill(211),alpha=new Uint8Array(W*32);
for(let i=0;i<alpha.length;i++)alpha[i]=Math.floor(i/32)%2?255:0;
for(let y=0;y<H;y+=32){const n=W*Math.min(32,H-y);large.push(band.subarray(0,n*4),alpha.subarray(0,n));}
const parts=large.finish();assert.ok(parts.length<250,'PSD must use bounded block count');const blob=new Blob(parts);assert.ok(blob.size>1000);const header=new DataView(await blob.slice(0,26).arrayBuffer());assert.equal(header.getUint32(14),H);assert.equal(header.getUint32(18),W);
console.log('PASS: compact PSD byte identity and 100.7 MP synthetic streaming export, '+parts.length+' parts');
