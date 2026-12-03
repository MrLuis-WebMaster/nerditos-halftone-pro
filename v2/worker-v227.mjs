import {maskTile,normalize,scan,stats,restrictMask} from './domain.mjs';
import {pipelineMask} from './pipeline.mjs';
import {previewCacheUpdate} from './preview-scheduler.mjs';
import {MaskedPSD} from './psd.mjs';
import {encodePNG} from '../png.mjs';
const takeAlpha=(src,n)=>{const out=new Uint8Array(n);for(let i=0,j=3;i<n;i++,j+=4)out[i]=src[j];return out;};
let previewCache=null;
self.onmessage=async({data:m})=>{
 let bmp,selectionBmp;try{
 if(m.kind==='preview'){
  const resolved=previewCacheUpdate(previewCache,m);previewCache=resolved.cache;
  if(resolved.miss){self.postMessage({kind:'need-source'});return;}
  if(resolved.error)throw Error(resolved.error);
  const c=resolved.cache,r=pipelineMask(c.data,c.w,c.h,m.steps||[m.options],{x:m.x||0,y:m.y||0,scale:m.scale??(m.options?.proxyPitch/m.options?.pitch||1),approximate:!!m.proxy,selection:c.selection});
  self.postMessage({kind:'preview',data:r.data.buffer,w:c.w,h:c.h},[r.data.buffer]);return;
 }
 if(m.kind==='detail'){
  const {x,y,w,h}=m.region;if(![x,y,w,h].every(Number.isInteger)||x<0||y<0||w<1||h<1||w*h>1024*1024)throw Error('Región de vista inválida.');
  bmp=await createImageBitmap(m.blob,x,y,w,h);
  const c=new OffscreenCanvas(w,h),ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(bmp,0,0);const a=ctx.getImageData(0,0,w,h).data;let selection=null;
  if(m.selectionBlob){selectionBmp=await createImageBitmap(m.selectionBlob,x,y,w,h);ctx.clearRect(0,0,w,h);ctx.drawImage(selectionBmp,0,0);selection=takeAlpha(ctx.getImageData(0,0,w,h).data,w*h);}
  const r=pipelineMask(a,w,h,m.steps||[m.options],{x,y,selection});
  self.postMessage({kind:'detail',original:a.buffer,data:r.data.buffer,w,h,region:m.region},[a.buffer,r.data.buffer]);return;
 }
 self.postMessage({kind:'phase',phase:'decode',pct:0,text:'Leyendo imagen a resolución original…'});bmp=await createImageBitmap(m.blob);const w=bmp.width,h=bmp.height,o=normalize(m.options),s=stats();
 let bandH=Math.max(1,Math.min(128,Math.floor(8*1024*1024/(w*4)))),tileW=w,cv;
 try{cv=new OffscreenCanvas(tileW,bandH);}catch{tileW=Math.min(2048,w);bandH=Math.max(1,Math.min(64,Math.floor(1048576/w)));cv=new OffscreenCanvas(tileW,bandH);}
 const ctx=cv.getContext('2d',{willReadFrequently:true}),psd=m.kind==='build'&&m.format!=='png'?new MaskedPSD(w,h,m.name,o.dpi,{compact:true}):null;
 if(m.selectionBlob){selectionBmp=await createImageBitmap(m.selectionBlob);if(selectionBmp.width!==w||selectionBmp.height!==h)throw Error('Selección de tamaño incorrecto.');}
 const sc=selectionBmp?new OffscreenCanvas(tileW,bandH).getContext('2d',{willReadFrequently:true}):null;
 self.postMessage({kind:'phase',phase:'pixels',pct:2,text:m.kind==='verify'?'Verificando transparencia…':'Procesando píxeles y máscara…'});
 async function* bands(){
 for(let y=0;y<h;y+=bandH){const bh=Math.min(bandH,h-y);let data,mask;
 if(tileW===w){ctx.clearRect(0,0,w,bandH);ctx.drawImage(bmp,0,y,w,bh,0,0,w,bh);data=ctx.getImageData(0,0,w,bh).data;mask=m.kind==='verify'?takeAlpha(data,w*bh):maskTile(data,w,bh,o,0,y);
  if(sc&&m.kind!=='verify'){sc.clearRect(0,0,w,bandH);sc.drawImage(selectionBmp,0,y,w,bh,0,0,w,bh);restrictMask(mask,data,takeAlpha(sc.getImageData(0,0,w,bh).data,w*bh));}}
 else{data=new Uint8ClampedArray(w*bh*4);mask=new Uint8Array(w*bh);
  for(let x=0;x<w;x+=tileW){const bw=Math.min(tileW,w-x);ctx.clearRect(0,0,tileW,bandH);ctx.drawImage(bmp,x,y,bw,bh,0,0,bw,bh);const a=ctx.getImageData(0,0,bw,bh).data,ma=m.kind==='verify'?takeAlpha(a,bw*bh):maskTile(a,bw,bh,o,x,y);
   if(sc&&m.kind!=='verify'){sc.clearRect(0,0,tileW,bandH);sc.drawImage(selectionBmp,x,y,bw,bh,0,0,bw,bh);restrictMask(ma,a,takeAlpha(sc.getImageData(0,0,bw,bh).data,bw*bh));}
   for(let j=0;j<bh;j++){data.set(a.subarray(j*bw*4,(j+1)*bw*4),(j*w+x)*4);mask.set(ma.subarray(j*bw,(j+1)*bw),j*w+x);}}}
 scan(s,mask);if(m.kind==='verify'){self.postMessage({kind:'progress',pct:Math.round(99*(y+bh)/h)+1});continue;}
 if(psd)psd.push(data,mask);for(let i=0;i<mask.length;i++)data[i*4+3]=mask[i];yield {data,height:bh};self.postMessage({kind:'progress',pct:Math.round(82*(y+bh)/h)+1});
 }}
 if(m.kind==='verify'){for await(const _ of bands()){}self.postMessage({kind:'verified',w,h,...s});return}
 if(m.kind!=='build')throw Error('Operación desconocida');
 let png=null;
 if(m.format==='psd'){for await(const _ of bands()){}}
 else png=await encodePNG(w,h,o.dpi,bands(),{onFinalize:()=>self.postMessage({kind:'phase',phase:'png',pct:87,text:'Terminando compresión PNG…'})});
 bmp.close();bmp=null;selectionBmp?.close();selectionBmp=null;
 if(!s.opaque&&!s.partial)throw Error('La configuración elimina todo el diseño. Ajusta la tolerancia o el umbral.');
 if(png)self.postMessage({kind:'artifact',format:'png',blob:png,w,h,...s});
 let file=null;if(psd){self.postMessage({kind:'phase',phase:'psd',pct:94,text:'Empaquetando PSD editable…'});file=psd.finishBlob();}
 self.postMessage({kind:'built',psd:file,png,w,h,...s});
 }catch(e){self.postMessage({error:e.message||String(e)})}finally{bmp?.close();selectionBmp?.close()}
};
