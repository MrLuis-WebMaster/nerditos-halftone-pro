import {screenRank} from '../engine.mjs';
export const presets=[['Negro','#171717'],['Blanco','#ffffff'],['Rojo','#d52232'],['Verde','#218347'],['Azul','#2358c6'],['Marino','#142541'],['Gris','#777777'],['Hueso','#eee1ce'],['Chocolate','#694532'],['Rosado','#ec9db3'],['Amarillo','#f2cc32'],['Morado','#783dab']];
export const initial={tool:'halftone',fabric:'#171717',mode:'fabric',pitch:8,angle:45,shape:'round',density:100,strength:100,tolerance:8,gamma:1,alphaMode:'strict',cutoff:128,dpi:300};
export const tasteFields=['mode','shape','pitch','angle','density','strength','gamma','tolerance','fabric'];
export function defaultTastes(){
 return [
  {id:'fino',name:'Fino',options:{pitch:4,angle:45,shape:'round',density:85,strength:100,mode:'fabric',gamma:1,tolerance:8,fabric:'#171717'}},
  {id:'medio',name:'Medio',options:{pitch:8,angle:45,shape:'round',density:100,strength:100,mode:'fabric',gamma:1,tolerance:8,fabric:'#171717'}},
  {id:'grueso',name:'Grueso',options:{pitch:16,angle:22,shape:'round',density:120,strength:100,mode:'fabric',gamma:1,tolerance:8,fabric:'#171717'}},
  {id:'suave',name:'Suave',options:{pitch:10,angle:45,shape:'round',density:70,strength:60,mode:'fabric',gamma:1.4,tolerance:8,fabric:'#171717'}}
 ].map(t=>({id:t.id,name:t.name,options:normalize({...t.options,tool:'halftone'})}));
}
export function sameTaste(a,b){const x=normalize({...a,tool:'halftone'}),y=normalize({...b,tool:'halftone'});return tasteFields.every(k=>x[k]===y[k])}
export function parseTastes(raw){
 if(!Array.isArray(raw))return defaultTastes();
 const out=[],seen=new Set();
 for(const item of raw){
  if(!item||typeof item.name!=='string')continue;
  const name=item.name.trim().replace(/\s+/g,' ').slice(0,24);
  const id=typeof item.id==='string'&&/^[a-z0-9]{2,16}$/i.test(item.id)?item.id:'';
  if(!name||!id||seen.has(name.toLowerCase()))continue;
  try{out.push({id,name,options:normalize({...item.options,tool:'halftone'})});seen.add(name.toLowerCase())}catch{}
 }
 return out.slice(0,12);
}
export function readNumber(raw){const s=String(raw??'').trim().replace(',','.');if(!s)return null;const n=Number(s);return Number.isFinite(n)?n:null}
const limit=(x,a,b,d)=>Number.isFinite(Number(x))?Math.min(b,Math.max(a,Number(x))):d;
export function normalize(input={}){
 const o={...initial,...input};if(!['halftone','alpha','color'].includes(o.tool))throw Error('Herramienta inválida');
 if(!/^#[a-f0-9]{6}$/i.test(o.fabric))o.fabric=initial.fabric;
 for(const [k,a,b] of [['pitch',2,300],['angle',0,180],['density',0,200],['strength',0,100],['tolerance',0,100],['gamma',.25,3],['cutoff',1,255],['dpi',1,2400]])o[k]=limit(o[k],a,b,initial[k]);
 if(!['round','ellipse','diamond','square','line'].includes(o.shape))o.shape='round';
 if(!['fabric','alpha','light','dark','uniform'].includes(o.mode))o.mode='fabric';
 if(!['strict','threshold'].includes(o.alphaMode))o.alphaMode='strict';return o;
}
const clamp=x=>x<0?0:x>1?1:x;
// L2 is at most the sum of absolute channels and at least the largest one.
function withinDistance(dr,dg,db,tol){
 const ad=dr<0?-dr:dr,ag=dg<0?-dg:dg,ab=db<0?-db:db;let max=ad;if(ag>max)max=ag;if(ab>max)max=ab;
 if(max>tol)return false;if(ad+ag+ab<=tol)return true;return Math.hypot(dr,dg,db)<=tol;
}
function writeDot(mask,i,coverage,proxy,rank,x,y,cs,sn,ox,oy){
 if(!(coverage>0))return;
 if(coverage<1&&!proxy){const u=(x+ox)*cs+(y+oy)*sn,z=-(x+ox)*sn+(y+oy)*cs,ix=Math.floor((u-Math.floor(u))*128),iy=Math.floor((z-Math.floor(z))*128);if(coverage<rank[iy*128+ix])return;}
 mask[i]=proxy?Math.round(coverage*255):255;
}
export function maskTile(data,w,h,input,ox=0,oy=0,proxy=false){
 const o=normalize(input),mask=new Uint8Array(w*h);
 if(o.tool==='alpha'){const t=o.alphaMode==='strict'?255:Math.round(o.cutoff);for(let i=0,j=3;i<mask.length;i++,j+=4)mask[i]=data[j]>=t?255:0;return mask;}
 if(o.tool==='color'){
  const br=parseInt(o.fabric.slice(1,3),16),bg=parseInt(o.fabric.slice(3,5),16),bb=parseInt(o.fabric.slice(5,7),16);
  const tol=o.tolerance/100*Math.hypot(Math.max(br,255-br),Math.max(bg,255-bg),Math.max(bb,255-bb));
  for(let i=0,j=0;i<mask.length;i++,j+=4)mask[i]=withinDistance(data[j]-br,data[j+1]-bg,data[j+2]-bb,tol)?0:data[j+3];
  return mask;
 }
 const pitch=input.proxyPitch||o.pitch,rank=screenRank(o.shape),ang=o.angle*Math.PI/180,cs=Math.cos(ang)/pitch,sn=Math.sin(ang)/pitch;
 const s0=1-o.strength/100,sk=o.strength/100,dk=o.density/100,gamma=o.gamma,g1=gamma===1;
 if(o.mode==='alpha'){for(let y=0;y<h;y++)for(let x0=0;x0<w;x0++){const i=y*w+x0,a=data[i*4+3];if(!a)continue;if(a===255){mask[i]=255;continue;}writeDot(mask,i,a/255,proxy,rank,x0,y,cs,sn,ox,oy);}return mask;}
 if(o.mode==='uniform'){const half=g1?0.5:Math.pow(0.5,gamma),base=clamp(s0+sk*half*dk);for(let y=0;y<h;y++)for(let x0=0;x0<w;x0++){const i=y*w+x0,a=data[i*4+3];if(!a)continue;writeDot(mask,i,base*(a/255),proxy,rank,x0,y,cs,sn,ox,oy);}return mask;}
 const br=parseInt(o.fabric.slice(1,3),16),bg=parseInt(o.fabric.slice(3,5),16),bb=parseInt(o.fabric.slice(5,7),16);
 const md=Math.hypot(Math.max(br,255-br),Math.max(bg,255-bg),Math.max(bb,255-bb)),tol=clamp(o.tolerance/100),limit=tol*md;
 for(let y=0;y<h;y++)for(let x0=0;x0<w;x0++){
  const i=y*w+x0,p=i*4,a=data[p+3];if(!a)continue;let tone;
  if(o.mode==='fabric'){const dr=data[p]-br,dg=data[p+1]-bg,db=data[p+2]-bb;if(Math.abs(dr)+Math.abs(dg)+Math.abs(db)<=limit)continue;const dist=Math.hypot(dr,dg,db)/md;if(dist<=tol)continue;tone=tol<1?clamp((dist-tol)/(1-tol)):1;}
  else{const L=(.2126*data[p]+.7152*data[p+1]+.0722*data[p+2])/255;tone=o.mode==='dark'?1-L:o.mode==='light'?L:1;}
  writeDot(mask,i,clamp(s0+sk*(g1?tone:Math.pow(tone,gamma))*dk)*(a/255),proxy,rank,x0,y,cs,sn,ox,oy);
 }
 return mask;
}
export function sampleOpaqueColor(data,w,h,x,y){
 if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=w||y>=h)return null;
 const i=(y*w+x)*4;if(!data[i+3])return null;return '#'+[data[i],data[i+1],data[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('');
}
export function printCentimeters(px,dpi){const cm=px/dpi*2.54;return cm.toFixed(cm>=10?1:2)}
export function decodedMegabytes(w,h){return Math.round(w*h*4/1048576)}
export function label(o,id){o=normalize(o);const t=o.tool==='halftone'?'Semitonos':o.tool==='alpha'?'Limpiar alfa':'Borrar color '+o.fabric;return 'NERDITOS | '+t+' | '+id;}
export function stats(){return {opaque:0,partial:0,transparent:0,hash:2166136261};}
export function scan(s,alpha){for(const a of alpha){if(a===255)s.opaque++;else if(a)s.partial++;else s.transparent++;s.hash=Math.imul(s.hash^a,16777619)>>>0;}return s;}
export function matchStats(expected,actual){if(!actual||expected.w!==actual.w||expected.h!==actual.h)throw Error('Dimensiones distintas en Photopea.');if(!actual.opaque&&!actual.partial)throw Error('Photopea devolvió una capa transparente.');if(expected.opaque!==actual.opaque||expected.partial!==actual.partial||expected.hash!==actual.hash)throw Error('El patrón alfa cambió durante la transferencia.');return true;}

// Soft selections preserve the source outside the selected region and interpolate at feathered edges.
export function restrictMask(mask,rgba,selection){
 if(!selection)return mask;
 if(selection.length!==mask.length||rgba.length!==mask.length*4)throw Error('Selección y diseño no coinciden.');
 for(let i=0;i<mask.length;i++){const t=selection[i];mask[i]=Math.round((mask[i]*t+rgba[i*4+3]*(255-t))/255)}
 return mask;
}
