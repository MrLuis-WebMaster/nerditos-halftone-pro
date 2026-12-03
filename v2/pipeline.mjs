import {normalize,maskTile,restrictMask} from './domain.mjs';
export const toolNames={halftone:'Semitonos',alpha:'Limpiar transparencias',color:'Eliminar color'};
export function stepTitle(o){return toolNames[o.tool]+(o.tool==='color'?' '+o.fabric:'')}
export function describeStep(o){o=normalize(o);if(o.tool==='halftone')return o.pitch+' px · '+o.strength+'% intensidad · '+o.angle+'°';if(o.tool==='alpha')return o.alphaMode==='strict'?'Solo píxeles 100% opacos':'Umbral '+Math.round(o.cutoff/255*100)+'%';return o.fabric+' · '+o.tolerance+'% tolerancia'}
export function normalizeSteps(steps){if(!Array.isArray(steps)||!steps.length||steps.length>12)throw Error('La secuencia necesita entre 1 y 12 pasos.');return steps.map(normalize)}
// Keep original RGB while applying each stage to the preceding alpha.
export function pipelineMask(data,w,h,steps,{x=0,y=0,selection=null,scale=1,approximate=false}={}){
 const sequence=normalizeSteps(steps),work=new Uint8ClampedArray(data);let mask;
 for(const options of sequence){
  const o={...options,proxyPitch:options.pitch*scale};
  mask=maskTile(work,w,h,o,x,y,approximate&&o.tool==='halftone'&&o.proxyPitch<1.75);
  restrictMask(mask,work,selection);
  for(let i=0;i<mask.length;i++)work[i*4+3]=mask[i];
 }
 return {mask,data:work};
}
export function regionFor(w,h,zoom,cx=.5,cy=.5,max=768){
 if(![w,h,zoom,cx,cy,max].every(Number.isFinite)||w<1||h<1||zoom<1||max<1)throw Error('Región inválida.');
 const rw=Math.min(w,Math.max(1,Math.floor(max/zoom))),rh=Math.min(h,Math.max(1,Math.floor(max/zoom)));
 return {x:Math.max(0,Math.min(w-rw,Math.round(w*cx-rw/2))),y:Math.max(0,Math.min(h-rh,Math.round(h*cy-rh/2))),w:rw,h:rh};
}
export function sortedHistory(records,layers){const names=new Set(layers.map(l=>l.name));return Object.values(records).filter(r=>names.has(r.name)).sort((a,b)=>(a.created||0)-(b.created||0))}
export function moveStep(steps,index,delta){const out=[...steps],to=index+delta;if(index<0||index>=out.length||to<0||to>=out.length)return out;[out[index],out[to]]=[out[to],out[index]];return out;}
export function mergeOperations(records,data){
 if(!data||data.version!==1||!Array.isArray(data.operations))throw Error('Archivo de ajustes inválido.');
 const next={...records};let imported=0,skipped=0;
 for(const r of data.operations){try{if(!r||typeof r.name!=='string'||!r.name.startsWith('NERDITOS | ')||!Array.isArray(r.names)||!r.names.every(n=>typeof n==='string')){skipped++;continue;}next[r.name]={...r,options:normalize(r.options)};imported++;}catch{skipped++;}}
 return {records:next,imported,skipped};
}
// A transfer that started and was not rolled back may already have changed the PSD.
export function applyFailureLead({preview=false,transferred=false,confirmedRollback=false}={}){
 if(preview)return 'Vista no aplicada. ';
 if(transferred&&!confirmedRollback)return 'Photopea no confirmó el estado del documento. Revisa las capas antes de seguir. ';
 return 'No se modificó el PSD. ';
}
export function idleLimit(phase){return String(phase||'').startsWith('Terminando compresión')?600000:120000}
export function pruneOperations(records,max=40){
 const list=Object.values(records);if(list.length<=max)return records;
 list.sort((a,b)=>(b.created||0)-(a.created||0));return Object.fromEntries(list.slice(0,max).map(r=>[r.name,r]));
}
