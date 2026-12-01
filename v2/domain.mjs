import {render,defaults as legacy} from '../engine.mjs';
export const presets=[['Negro','#171717'],['Blanco','#ffffff'],['Rojo','#d52232'],['Verde','#218347'],['Azul','#2358c6'],['Marino','#142541'],['Gris','#777777'],['Hueso','#eee1ce'],['Chocolate','#694532'],['Rosado','#ec9db3'],['Amarillo','#f2cc32'],['Morado','#783dab']];
export const initial={tool:'halftone',fabric:'#171717',mode:'fabric',pitch:8,angle:45,shape:'round',density:100,strength:100,tolerance:8,gamma:1,alphaMode:'strict',cutoff:128,dpi:300};
const limit=(x,a,b,d)=>Number.isFinite(Number(x))?Math.min(b,Math.max(a,Number(x))):d;
export function normalize(input={}){
 const o={...initial,...input};if(!['halftone','alpha','color'].includes(o.tool))throw Error('Herramienta inválida');
 if(!/^#[a-f0-9]{6}$/i.test(o.fabric))o.fabric=initial.fabric;
 for(const [k,a,b] of [['pitch',2,300],['angle',0,180],['density',0,200],['strength',0,100],['tolerance',0,100],['gamma',.25,3],['cutoff',1,255],['dpi',1,2400]])o[k]=limit(o[k],a,b,initial[k]);
 if(!['round','ellipse','diamond','square','line'].includes(o.shape))o.shape='round';
 if(!['fabric','alpha','light','dark','uniform'].includes(o.mode))o.mode='fabric';
 if(!['strict','threshold'].includes(o.alphaMode))o.alphaMode='strict';return o;
}
export function maskTile(data,w,h,input,x=0,y=0,proxy=false){
 const o=normalize(input),mask=new Uint8Array(w*h);
 if(o.tool==='halftone'){
  const r=render(data,w,h,{...legacy,...o,pitch:input.proxyPitch||o.pitch,inkMode:'original',alphaMode:'screen',cutoff:1},x,y,proxy);
  for(let i=0;i<mask.length;i++)mask[i]=r.data[4*i+3];
 }else if(o.tool==='alpha'){
  const t=o.alphaMode==='strict'?255:Math.round(o.cutoff);for(let i=0;i<mask.length;i++)mask[i]=data[i*4+3]>=t?255:0;
 }else{
  const c=[1,3,5].map(i=>parseInt(o.fabric.slice(i,i+2),16)),max=Math.hypot(...c.map(v=>Math.max(v,255-v))),tol=o.tolerance/100*max;
  for(let i=0;i<mask.length;i++){const j=4*i;mask[i]=Math.hypot(data[j]-c[0],data[j+1]-c[1],data[j+2]-c[2])<=tol?0:data[j+3];}
 }return mask;
}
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
