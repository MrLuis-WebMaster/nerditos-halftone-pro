export const defaults={"mode":"alpha","fabric":"#171717","inkMode":"original","ink":"#ffffff","strength":100,"tolerance":8,"gamma":1,"shape":"round","pitch":8,"dpi":300,"angle":45,"density":100,"alphaMode":"screen","cutoff":1};
const rankCache=new Map();
function getRank(shape){
 if(rankCache.has(shape))return rankCache.get(shape);
 const n=128,rank=new Float32Array(n*n),cells=[];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=Math.abs((x+.5)/n-.5),v=Math.abs((y+.5)/n-.5);let d=shape==='diamond'?u+v:shape==='square'?Math.max(u,v):shape==='line'?u:shape==='ellipse'?u*u+2.8*v*v:u*u+v*v;cells.push([d,y*n+x]);}
 cells.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);for(let j=0;j<cells.length;j++)rank[cells[j][1]]=(j+.5)/cells.length;
 rankCache.set(shape,rank);return rank;
}
export function screenRank(shape){return getRank(shape);}
export function render(data,w,h,o,offsetX=0,offsetY=0,averageProxy=false){
 const out=new Uint8ClampedArray(data.length),clamp=x=>Math.max(0,Math.min(1,x)), rgb=x=>[1,3,5].map(i=>parseInt(x.slice(i,i+2),16));
 const base=rgb(o.fabric),ink=rgb(o.ink),n=128,rank=getRank(o.shape);
 const angle=o.angle*Math.PI/180,cs=Math.cos(angle)/o.pitch,sn=Math.sin(angle)/o.pitch,md=Math.hypot(...base.map(c=>Math.max(c,255-c))),tol=clamp(o.tolerance/100);let opaque=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,a=data[i+3];if(!a||a<o.cutoff||(o.alphaMode==='strict'&&a!==255))continue;
  const r=data[i],g=data[i+1],b=data[i+2],alpha=o.alphaMode==='screen'?a/255:1,L=(.2126*r+.7152*g+.0722*b)/255;
  let tone=1;
  if(o.mode==='fabric'||o.mode==='remove'){const dist=Math.hypot(r-base[0],g-base[1],b-base[2])/md;if(dist<=tol)continue;if(o.mode==='fabric')tone=clamp((dist-tol)/(1-tol));}
  if(o.mode==='dark')tone=1-L;if(o.mode==='light')tone=L;if(o.mode==='uniform')tone=.5;
  let coverage=o.mode==='clean'||o.mode==='remove'?(o.alphaMode==='screen'?alpha:1):clamp((1-o.strength/100)+(o.strength/100)*Math.pow(tone,o.gamma)*o.density/100)*alpha;
  if(o.mode==='alpha')coverage=alpha;
  if(coverage<=0)continue;
  if(coverage<1&&!averageProxy){const u=(x+offsetX)*cs+(y+offsetY)*sn,z=-(x+offsetX)*sn+(y+offsetY)*cs,ix=Math.floor((u-Math.floor(u))*n),iy=Math.floor((z-Math.floor(z))*n);if(coverage<rank[iy*n+ix])continue;}
  out[i]=o.inkMode==='single'&&o.mode!=='clean'?ink[0]:r;out[i+1]=o.inkMode==='single'&&o.mode!=='clean'?ink[1]:g;out[i+2]=o.inkMode==='single'&&o.mode!=='clean'?ink[2]:b;out[i+3]=averageProxy?Math.round(coverage*255):255;if(out[i+3]===255)opaque++;
 }
 return {data:out,opaque};
}
export function pngDpi(bytes,dpi){
 const chunk=new Uint8Array(21),v=new DataView(chunk.buffer),ppm=Math.round(dpi/.0254);v.setUint32(0,9);chunk.set([112,72,89,115],4);v.setUint32(8,ppm);v.setUint32(12,ppm);chunk[16]=1;let crc=0xffffffff;for(const b of chunk.subarray(4,17)){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}v.setUint32(17,(crc^0xffffffff)>>>0);
 const parts=[bytes.subarray(0,8)];let p=8;while(p+12<=bytes.length){const len=new DataView(bytes.buffer,bytes.byteOffset+p,4).getUint32(0),end=p+12+len;if(end>bytes.length)throw Error('PNG inválido');const type=String.fromCharCode(...bytes.subarray(p+4,p+8));if(type!=='pHYs')parts.push(bytes.subarray(p,end));if(type==='IHDR')parts.push(chunk);p=end;}return parts;
}
