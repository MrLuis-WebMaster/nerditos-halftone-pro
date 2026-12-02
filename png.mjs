// Streaming PNG encoder: one zlib stream, multiple IDAT chunks.
const table=Uint32Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);return i>>>0});
export function chunk(type,data=new Uint8Array(0)){
 const header=new Uint8Array(8),tail=new Uint8Array(4);new DataView(header.buffer).setUint32(0,data.length);for(let i=0;i<4;i++)header[4+i]=type.charCodeAt(i);
 let crc=0xffffffff;for(const bytes of [header.subarray(4),data])for(let i=0;i<bytes.length;i++)crc=(crc>>>8)^table[(crc^bytes[i])&255];
 new DataView(tail.buffer).setUint32(0,(crc^0xffffffff)>>>0);return [header,data,tail];
}
export function pngHeader(w,h,dpi){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>0x7fffffff||h>0x7fffffff)throw Error('Dimensiones PNG no válidas');
 const ih=new Uint8Array(13),v=new DataView(ih.buffer);v.setUint32(0,w);v.setUint32(4,h);ih[8]=8;ih[9]=6;
 const ph=new Uint8Array(9),p=new DataView(ph.buffer),ppm=Math.round(dpi/.0254);p.setUint32(0,ppm);p.setUint32(4,ppm);ph[8]=1;
 return [new Uint8Array([137,80,78,71,13,10,26,10]),...chunk('IHDR',ih),...chunk('pHYs',ph)];
}
// PNG Sub filter, independent per scanline. Raw RGBA is never retained for the entire image.
export function filterRows(data,w,h){
 const stride=w*4,out=new Uint8Array((stride+1)*h);
 for(let y=0;y<h;y++){const a=y*stride,b=y*(stride+1);out[b]=1;for(let x=0;x<stride;x++)out[b+1+x]=data[a+x]-(x>=4?data[a+x-4]:0);}
 return out;
}
export async function encodePNG(w,h,dpi,bands,{onFinalize=()=>{}}={}){
 const parts=pngHeader(w,h,dpi),cs=new CompressionStream('deflate'),writer=cs.writable.getWriter(),reader=cs.readable.getReader();
 let pending=[],pendingBytes=0;
 const flush=()=>{if(pending.length){parts.push(new Blob(pending));pending=[];pendingBytes=0;}};
 const consume=(async()=>{for(;;){const {value,done}=await reader.read();if(done)break;if(value.length){pending.push(...chunk('IDAT',value));pendingBytes+=value.length+12;if(pendingBytes>=1024*1024)flush()}}flush()})();
 // Attach handler immediately so an encoder failure cannot become an unhandled rejection.
 consume.catch(()=>{});
 let rows=0;
 try{for await(const band of bands){if(band.data.length!==w*band.height*4)throw Error('Bloque RGBA incorrecto');rows+=band.height;await writer.write(filterRows(band.data,w,band.height));}
 if(rows!==h)throw Error('Cantidad de filas incorrecta');onFinalize();await writer.close();await consume;
 }catch(e){await writer.abort(e).catch(()=>{});await reader.cancel(e).catch(()=>{});await consume.catch(()=>{});throw e;}
 parts.push(...chunk('IEND'));return new Blob(parts,{type:'image/png'});
}
