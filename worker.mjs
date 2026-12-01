import {render} from './engine.mjs?v=4';
import {encodePNG} from './png.mjs?v=3';
function scanAlpha(data,stats){for(let i=3;i<data.length;i+=4){const a=data[i];if(a===255)stats.opaque++;else if(a)stats.partial++;stats.hash=Math.imul(stats.hash^a,16777619)>>>0;}}
self.onmessage=async({data:m})=>{
 let bmp;
 try{
  if(m.kind==='preview'){
   const r=render(m.data,m.w,m.h,m.o,m.x||0,m.y||0,!!m.averageProxy);self.postMessage({kind:'preview',data:r.data.buffer,opaque:r.opaque},[r.data.buffer]);return;
  }
  if(m.kind!=='full'&&m.kind!=='verify')throw Error('Operación desconocida');
  if(typeof CompressionStream==='undefined'||typeof OffscreenCanvas==='undefined')throw Error('Actualiza Chrome o Edge para procesar imágenes grandes.');
  bmp=await createImageBitmap(m.blob);const w=bmp.width,h=bmp.height;
  // Band buffers are capped near 4 MiB; canvas tiles never exceed 2048 × 128.
  const tileW=Math.min(w,2048),bandH=Math.max(1,Math.min(128,Math.floor(1048576/w)));
  const c=new OffscreenCanvas(tileW,bandH),ctx=c.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('No se pudo crear el lienzo de trabajo.');
  const stats={opaque:0,partial:0,hash:2166136261};
  async function* bands(){
   for(let y=0;y<h;y+=bandH){const bh=Math.min(bandH,h-y),band=new Uint8ClampedArray(w*bh*4);
    for(let x=0;x<w;x+=tileW){const bw=Math.min(tileW,w-x);ctx.clearRect(0,0,tileW,bandH);ctx.drawImage(bmp,x,y,bw,bh,0,0,bw,bh);
     const im=ctx.getImageData(0,0,bw,bh),r=m.kind==='verify'?im:render(im.data,bw,bh,m.o,x,y);scanAlpha(r.data,stats);
     for(let row=0;row<bh;row++)band.set(r.data.subarray(row*bw*4,(row+1)*bw*4),(row*w+x)*4);
    }
    yield {data:band,height:bh};self.postMessage({kind:'progress',rows:y+bh,total:h});
   }
  }
  if(m.kind==='verify'){for await(const band of bands()){}self.postMessage({kind:'verified',w,h,...stats});return;}const blob=await encodePNG(w,h,m.o.dpi,bands());self.postMessage({kind:'full',blob,w,h,...stats});
 }catch(e){self.postMessage({error:e.message||String(e)})}finally{bmp?.close()}
};
