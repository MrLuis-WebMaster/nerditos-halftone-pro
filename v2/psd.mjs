// Adobe PSD v1: RGB/8, PackBits per channel row, user mask ID -2.
const u16=n=>Uint8Array.of(n>>>8,n&255),u32=n=>Uint8Array.of(n>>>24,n>>>16,n>>>8,n),ascii=s=>Uint8Array.from(s,c=>c.charCodeAt(0)&127);
const size=p=>p.reduce((n,a)=>n+(a.size??a.length),0),pad=n=>new Uint8Array(n);
function flatten(p){const a=new Uint8Array(size(p));let i=0;for(const x of p){a.set(x,i);i+=x.length}return a}
export function packBits(row){
 const out=new Uint8Array(row.length+Math.ceil(row.length/128)+1);let i=0,p=0;
 while(i<row.length){
  let n=1;while(n<128&&i+n<row.length&&row[i+n]===row[i])n++;
  if(n>=3){out[p++]=257-n;out[p++]=row[i];i+=n;continue;}
  const s=i;i+=n;while(i<row.length&&i-s<128){n=1;while(n<3&&i+n<row.length&&row[i+n]===row[i])n++;if(n>=3)break;i+=Math.min(n,128-(i-s))}
  out[p++]=i-s-1;out.set(row.subarray(s,i),p);p+=i-s;
 }return out.slice(0,p);
}
class Channel {
 constructor(h,compact=false){this.lengths=new Uint8Array(h*2);this.rows=[];this.bytes=0;this.n=0;this.compact=compact;this.block=compact?new Uint8Array(1024*1024):null;this.used=0;}
 flush(){if(this.used){this.rows.push(new Blob([this.block.subarray(0,this.used)]));this.used=0;}}
 push(row){const r=packBits(row);if(r.length>65535||this.n>=this.lengths.length/2)throw Error('Fila PSD inválida');this.lengths.set(u16(r.length),this.n++*2);this.bytes+=r.length;if(this.compact){if(this.used+r.length>this.block.length)this.flush();this.block.set(r,this.used);this.used+=r.length;}else this.rows.push(r);}
 seal(){if(this.compact){this.flush();this.block=null;}}
 get length(){return 2+this.lengths.length+this.bytes}
}
export class MaskedPSD{
 constructor(w,h,name,dpi=300,{compact=false}={}){if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>30000||h>30000)throw Error('PSD estándar admite hasta 30000 px por lado');this.w=w;this.h=h;this.name=name.replace(/[^\x20-\x7e]/g,'?').slice(0,200);this.dpi=dpi;this.rows=0;this.channels=Array.from({length:5},()=>new Channel(h,compact));}
 push(rgba,mask){const w=this.w;if(rgba.length!==mask.length*4||mask.length%w)throw Error('Bloque PSD inválido');const row=new Uint8Array(w);for(let y=0;y<mask.length/w;y++){if(this.rows++>=this.h)throw Error('Exceso de filas PSD');for(let c=0;c<3;c++){for(let x=0;x<w;x++)row[x]=rgba[(y*w+x)*4+c];this.channels[c].push(row)}row.fill(255);this.channels[3].push(row);this.channels[4].push(mask.subarray(y*w,(y+1)*w));}}
 finish(){
  if(this.rows!==this.h)throw Error('Faltan filas PSD');const {w,h,channels}=this;for(const c of channels)c.seal();const rect=[u32(0),u32(0),u32(h),u32(w)];
  const name=ascii(this.name),pascal=flatten([Uint8Array.of(name.length),name,pad((4-(name.length+1)%4)%4)]);
  const maskData=flatten([...rect,Uint8Array.of(0,0),pad(2)]);
  const extra=flatten([u32(maskData.length),maskData,u32(0),pascal]);
  const record=flatten([...rect,u16(5),...channels.flatMap((c,i)=>[u16(i===4?-2:i===3?-1:i),u32(c.length)]),ascii('8BIMnorm'),Uint8Array.of(255,0,8,0),u32(extra.length),extra]);
  const layerParts=[u16(-1),record,...channels.flatMap(c=>[u16(1),c.lengths,...c.rows])];if(size(layerParts)%2)layerParts.push(pad(1));
  const layerLen=size(layerParts),globalMask=u32(0);
  const resData=flatten([u32(Math.round(this.dpi*65536)),u16(1),u16(1),u32(Math.round(this.dpi*65536)),u16(1),u16(1)]);
  const resource=flatten([ascii('8BIM'),u16(1005),pad(2),u32(resData.length),resData]);
  const parts=[ascii('8BPS'),u16(1),pad(6),u16(4),u32(h),u32(w),u16(8),u16(3),u32(0),u32(resource.length),resource,u32(4+layerLen+globalMask.length),u32(layerLen),...layerParts,globalMask,u16(1),...channels.filter((_,i)=>i!==3).map(c=>c.lengths),...channels.filter((_,i)=>i!==3).flatMap(c=>c.rows)];
  if(size(parts)>=2147483647)throw Error('PSD supera 2 GB; reduce dimensiones o usa una región menor.');
  return parts;
 }
 finishBlob(){return new Blob(this.finish(),{type:'image/vnd.adobe.photoshop'})}
}

export function inspectLayerMasks(bytes){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),str=(p,n)=>String.fromCharCode(...bytes.subarray(p,p+n));let p=26;
 if(str(0,4)!=='8BPS'||v.getUint16(4)!==1)throw Error('No se pudo inspeccionar el PSD estándar.');
 p+=4+v.getUint32(p);p+=4+v.getUint32(p);const sec=v.getUint32(p);p+=4;if(!sec)return [];const len=v.getUint32(p);p+=4;if(!len)return [];
 const count=Math.abs(v.getInt16(p));p+=2;const result=[];
 for(let i=0;i<count;i++){p+=16;const n=v.getUint16(p);p+=2;const ids=[];for(let c=0;c<n;c++){ids.push(v.getInt16(p));p+=6}p+=12;const extra=v.getUint32(p);p+=4;const end=p+extra;const maskSize=v.getUint32(p);p+=4+maskSize;p+=4+v.getUint32(p);const nameLen=bytes[p++];const name=str(p,nameLen);result.push({name,hasMask:maskSize>=20&&ids.includes(-2),channels:ids});p=end}
 return result;
}
