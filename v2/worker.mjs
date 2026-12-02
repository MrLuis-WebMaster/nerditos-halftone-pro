import {maskTile,normalize,scan,stats,restrictMask} from './domain.mjs';
import {pipelineMask} from './pipeline.mjs';
import {MaskedPSD} from './psd.mjs';
import {encodePNG} from '../png.mjs';
self.onmessage=async({data:m})=>{
 let bmp,selectionBmp;try{
 if(m.kind==='preview'){
  const a=new Uint8ClampedArray(m.data),r=pipelineMask(a,m.w,m.h,m.steps||[m.options],{x:m.x||0,y:m.y||0,scale:m.scale??(m.options?.proxyPitch/m.options?.pitch||1),approximate:!!m.proxy,selection:m.selection});
  self.postMessage({kind:'preview',data:r.data.buffer,w:m.w,h:m.h},[r.data.buffer]);return;
 }
 if(m.kind==='detail'){
  const {x,y,w,h}=m.region;if(![x,y,w,h].every(Number.isInteger)||x<0||y<0||w<1||h<1||w*h>1024*1024)throw Error('Región de vista inválida.');
  bmp=await createImageBitmap(m.blob,x,y,w,h);
  const c=new OffscreenCanvas(w,h),ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(bmp,0,0);const a=ctx.getImageData(0,0,w,h).data;let selection=null;
  if(m.selectionBlob){selectionBmp=await createImageBitmap(m.selectionBlob,x,y,w,h);ctx.clearRect(0,0,w,h);ctx.drawImage(selectionBmp,0,0);const s=ctx.getImageData(0,0,w,h).data;selection=Uint8Array.from({length:w*h},(_,i)=>s[4*i+3])}
  const r=pipelineMask(a,w,h,m.steps||[m.options],{x,y,selection});
  self.postMessage({kind:'detail',original:a.buffer,data:r.data.buffer,w,h,region:m.region},[a.buffer,r.data.buffer]);return;
 }
 bmp=await createImageBitmap(m.blob);const w=bmp.width,h=bmp.height,o=normalize(m.options),s=stats(),bandH=Math.max(1,Math.min(64,Math.floor(1048576/w))),tw=Math.min(2048,w),cv=new OffscreenCanvas(tw,bandH),ctx=cv.getContext('2d',{willReadFrequently:true}),psd=m.kind==='build'?new MaskedPSD(w,h,m.name,o.dpi):null;
 if(m.selectionBlob){selectionBmp=await createImageBitmap(m.selectionBlob);if(selectionBmp.width!==w||selectionBmp.height!==h)throw Error('Selección de tamaño incorrecto.');}const sc=selectionBmp?new OffscreenCanvas(tw,bandH).getContext('2d',{willReadFrequently:true}):null;
 async function* bands(){
 for(let y=0;y<h;y+=bandH){const bh=Math.min(bandH,h-y),data=new Uint8ClampedArray(w*bh*4),mask=new Uint8Array(w*bh);
 for(let x=0;x<w;x+=tw){const bw=Math.min(tw,w-x);ctx.clearRect(0,0,tw,bandH);ctx.drawImage(bmp,x,y,bw,bh,0,0,bw,bh);const a=ctx.getImageData(0,0,bw,bh).data,ma=m.kind==='verify'?Uint8Array.from({length:bw*bh},(_,i)=>a[i*4+3]):maskTile(a,bw,bh,o,x,y);
 if(sc&&m.kind!=='verify'){sc.clearRect(0,0,tw,bandH);sc.drawImage(selectionBmp,x,y,bw,bh,0,0,bw,bh);const sa=sc.getImageData(0,0,bw,bh).data;restrictMask(ma,a,Uint8Array.from({length:bw*bh},(_,i)=>sa[4*i+3]));}
 for(let j=0;j<bh;j++){data.set(a.subarray(j*bw*4,(j+1)*bw*4),(j*w+x)*4);mask.set(ma.subarray(j*bw,(j+1)*bw),j*w+x)}}
 scan(s,mask);if(psd)psd.push(data,mask);for(let i=0;i<mask.length;i++)data[i*4+3]=mask[i];yield {data,height:bh};self.postMessage({kind:'progress',pct:Math.round(100*(y+bh)/h)});
 }}
 if(m.kind==='verify'){for await(const _ of bands()){}self.postMessage({kind:'verified',w,h,...s});return}
 if(m.kind!=='build')throw Error('Operación desconocida');
 const png=await encodePNG(w,h,o.dpi,bands());
 if(!s.opaque&&!s.partial)throw Error('La configuración elimina todo el diseño. Ajusta la tolerancia o el umbral.');
 const file=new Blob(psd.finish(),{type:'image/vnd.adobe.photoshop'});self.postMessage({kind:'built',psd:file,png,w,h,...s});
 }catch(e){self.postMessage({error:e.message||String(e)})}finally{bmp?.close();selectionBmp?.close()}
};
