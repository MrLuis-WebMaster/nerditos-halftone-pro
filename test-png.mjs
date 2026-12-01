import assert from 'node:assert/strict';
import {inflateSync} from 'node:zlib';
import {encodePNG,chunk} from './png.mjs';
const w=7,h=5,dpi=600;
const rgba=Uint8Array.from({length:w*h*4},(_,i)=>i%4===3?(Math.floor(i/4)%2?255:0):(i*73)%256);
async function* bands(){yield {data:rgba.subarray(0,w*2*4),height:2};yield {data:rgba.subarray(w*2*4),height:3};}
const blob=await encodePNG(w,h,dpi,bands()),bytes=new Uint8Array(await blob.arrayBuffer()),view=new DataView(bytes.buffer),idat=[];
assert.deepEqual([...bytes.subarray(0,8)],[137,80,78,71,13,10,26,10]);let pos=8,ended=false;
while(pos<bytes.length){const len=view.getUint32(pos),type=String.fromCharCode(...bytes.subarray(pos+4,pos+8)),data=bytes.subarray(pos+8,pos+8+len);assert.deepEqual([...chunk(type,data)[2]],[...bytes.subarray(pos+8+len,pos+12+len)]);
 if(type==='IHDR'){assert.equal(view.getUint32(pos+8),w);assert.equal(view.getUint32(pos+12),h);assert.equal(data[9],6);}
 if(type==='pHYs')assert.equal(view.getUint32(pos+8),Math.round(dpi/.0254));
 if(type==='IDAT')idat.push(data);if(type==='IEND')ended=true;pos+=12+len;
}
assert.ok(ended);const raw=inflateSync(Buffer.concat(idat));assert.equal(raw.length,(w*4+1)*h);const out=new Uint8Array(rgba.length);
for(let y=0;y<h;y++){const stride=w*4;assert.equal(raw[y*(stride+1)],1);for(let x=0;x<stride;x++)out[y*stride+x]=raw[y*(stride+1)+1+x]+(x>=4?out[y*stride+x-4]:0);}
assert.deepEqual(out,rgba);console.log('Streaming PNG round trip passed');
