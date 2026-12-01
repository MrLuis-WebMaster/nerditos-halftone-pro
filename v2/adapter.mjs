import {Bridge,sameTarget,binaryInventoryScript,parseInventory,closeBinaryScript} from '../photopea-v161.mjs';
export {Bridge,sameTarget};
const helpers='function layers(d){var a=[];for(var i=0;i<d.layers.length;i++)a.push({name:String(d.layers[i].name),visible:Boolean(d.layers[i].visible)});return a;} function exact(d,s){var a=layers(d);if(a.length!==s.length)throw Error("Las capas cambiaron durante la operación.");for(var i=0;i<a.length;i++)if(a[i].name!==s[i].name)throw Error("El orden de capas cambió durante la operación.");}';
const js=JSON.stringify;
export function readScript(key=null){return helpers+'if(!app.documents.length)return "";var d=app.activeDocument;'+(key?'if(!same(d,'+js(key)+'))throw Error("Cambiaste de documento.");':'')+'var k=info(d);k.dpi=Number(d.resolution)||300;var active=-1;for(var i=0;i<d.layers.length;i++)if(d.layers[i]===d.activeLayer)active=i;if(active<0&&d.activeLayer){var matches=0;for(var j=0;j<d.layers.length;j++)if(String(d.layers[j].name)===String(d.activeLayer.name)){active=j;matches++;}if(matches!==1)active=-1;}return JSON.stringify({key:k,layers:layers(d),active:active});'}
export function parseDocument(value){
 if(value==='')return null;let s;try{s=JSON.parse(value)}catch{throw Error('Photopea no confirmó el documento activo.')}
 if(!s?.key||!Number.isFinite(s.key.w)||!Number.isFinite(s.key.h)||!Array.isArray(s.layers)||!s.layers.length||s.layers.some(l=>typeof l.name!=='string'||typeof l.visible!=='boolean'))throw Error('Photopea devolvió un documento inválido.');
 return s;
}
export async function readDocument(bridge,key=null){return parseDocument((await bridge.script(readScript(key))).value)}
export function visibilityScript(state,flags){return helpers+'var d=find('+js(state.key)+'),s='+js(state.layers)+',v='+js(flags)+';exact(d,s);for(var i=0;i<s.length;i++)d.layers[i].visible=v[i];return true;'}
export function exportScript(key,format='png'){if(!['png','psd'].includes(format))throw Error('Formato inválido');return 'var d=find('+js(key)+');if(!same(app.activeDocument,'+js(key)+'))throw Error("Cambiaste de documento.");d.saveToOE('+js(format)+');return true;'}
export async function capture(bridge,state,indices=null,format='png'){
 if(!state)throw Error('Abre un diseño en Photopea.');
 const original=state.layers.map(l=>l.visible),flags=indices===null?original:original.map((_,i)=>indices.includes(i)),changed=flags.some((v,i)=>v!==original[i]);
 try{
  if(changed&&(await bridge.script(visibilityScript(state,flags))).value!==true)throw Error('Photopea no confirmó la visibilidad.');
  const res=await bridge.script(exportScript(state.key,format));if(!res.bytes)throw Error('Photopea no devolvió el archivo.');
  return new Blob([res.bytes],{type:format==='png'?'image/png':'image/vnd.adobe.photoshop'});
 }finally{if(changed&&(await bridge.script(visibilityScript(state,original))).value!==true)throw Error('No se confirmó la restauración. Revisa la visibilidad de las capas.');}
}
export function sourceIndices(state,mode){
 if(mode==='active'){if(!Number.isInteger(state.active)||state.active<0||state.active>=state.layers.length)throw Error('Selecciona una capa o grupo de nivel superior en Capas.');return [state.active]}
 const a=state.layers.flatMap((l,i)=>l.visible&&!l.name.startsWith('NERDITOS | PREVIEW |')?[i]:[]);if(!a.length)throw Error('No hay capas visibles para procesar.');return a;
}
export function resolveSources(state,names){const out=[];for(const n of names){const hits=state.layers.flatMap((l,i)=>l.name===n?[i]:[]);if(hits.length!==1)throw Error('El origen cambió o tiene nombres repetidos. Selecciona el origen y crea una nueva operación.');out.push(hits[0])}if(!out.length)throw Error('No se encontró el origen.');return out;}
export function claimScript(before,w,h,name){return 'var old='+js(before)+',a=[];for(var i=0;i<app.documents.length;i++){var d=app.documents[i],known=false;for(var j=0;j<old.length;j++)if(same(d,old[j]))known=true;if(!known)a.push(d);}if(a.length===0&&app.documents.length===old.length)return "WAIT";if(a.length!==1||app.documents.length!==old.length+1)throw Error("Se abrió una pestaña no identificada.");var d=a[0];if(!same(app.activeDocument,info(d))||Number(d.width)!=='+w+'||Number(d.height)!=='+h+'||d.layers.length!==1||String(d.layers[0].name)!=='+js(name)+')throw Error("El PSD auxiliar no coincide con la operación.");return JSON.stringify(info(d));'}
export function duplicateScript(target,temp,name,stage){return helpers+'var d=find('+js(target)+'),s=find('+js(temp)+');if(!same(app.activeDocument,info(s)))throw Error("El PSD auxiliar no está activo.");if(s.layers.length!==1||String(s.layers[0].name)!=='+js(name)+')throw Error("Capa auxiliar inválida.");for(var i=0;i<d.layers.length;i++)if(String(d.layers[i].name)==='+js(stage)+')throw Error("Ya existe una capa pendiente.");s.activeLayer=s.layers[0];var count=d.layers.length;s.layers[0].duplicate(d,ElementPlacement.PLACEATBEGINNING);app.activeDocument=d;if(d.layers.length!==count+1)throw Error("Photopea no duplicó la capa en el nivel superior.");var out=d.layers[0];if(String(out.name)!=='+js(name)+'&&String(out.name)!=='+js(name+' copy')+')throw Error("No se pudo identificar la copia. No se ocultaron originales.");out.name='+js(stage)+';out.visible=true;d.activeLayer=out;return true;'}
export function removeNamedScript(key,name){return 'var d=find('+js(key)+'),a=[];for(var i=0;i<d.layers.length;i++)if(String(d.layers[i].name)==='+js(name)+')a.push(d.layers[i]);if(a.length>1)throw Error("Nombre de capa ambiguo.");if(a.length===1)a[0].remove();return true;'}
export function finishScript(state,stage,name,hideNames){return helpers+'var d=find('+js(state.key)+'),s='+js(state.layers)+';if(!same(app.activeDocument,info(d)))throw Error("Cambiaste de documento.");exact(d,s);var n='+js(stage)+',found=null,hide='+js(hideNames)+';for(var i=0;i<d.layers.length;i++)if(String(d.layers[i].name)===n)found=d.layers[i];if(!found)throw Error("No hay resultado pendiente.");var saved=layers(d);try{for(var i=0;i<d.layers.length;i++){var l=d.layers[i];if(l!==found&&hide.indexOf(String(l.name))>=0)l.visible=false;}found.name='+js(name)+';found.visible=true;d.activeLayer=found;}catch(e){for(var i=0;i<saved.length;i++)d.layers[i].visible=saved[i].visible;found.name=n;throw e;}return true;'}
export function restorePreviewScript(key,previewName,originals){return 'var d=find('+js(key)+'),p='+js(previewName)+',s='+js(originals)+';var found=null;for(var i=0;i<d.layers.length;i++)if(String(d.layers[i].name)===p){if(found)throw Error("Vista previa ambigua.");found=d.layers[i];}if(!found)return true;for(var j=0;j<s.length;j++){var a=[];for(var i=0;i<d.layers.length;i++)if(String(d.layers[i].name)===s[j].name)a.push(d.layers[i]);if(a.length!==1)throw Error("El origen cambió. Recupera la visibilidad manualmente.");a[0].visible=s[j].visible;}found.remove();return true;'}
export async function insertMasked(bridge,{key,blob,w,h,name,stage,verify,onPhase=()=>{}}){
 const before=parseInventory((await bridge.script(binaryInventoryScript(key))).value);let temp=null,inserted=false;
 try{
  onPhase('Abriendo PSD con máscara editable…');await bridge.call(await blob.arrayBuffer());
  for(let i=0;i<40;i++){const v=(await bridge.script(claimScript(before,w,h,name))).value;if(v==='WAIT'){await new Promise(r=>setTimeout(r,150));continue}temp=parseInventory('['+v+']')[0];break;}
  if(!temp)throw Error('Photopea no confirmó el PSD auxiliar.');
  onPhase('Verificando el PSD auxiliar…');const ts=await readDocument(bridge,temp);await verify(await capture(bridge,ts,[0]),'PSD auxiliar');
  onPhase('Duplicando la capa con su máscara…');
  if((await bridge.script(duplicateScript(key,temp,name,stage))).value!==true)throw Error('Photopea no confirmó la duplicación.');
  inserted=true;
 }finally{if(temp){const closed=await bridge.script(closeBinaryScript(key,temp));if(closed.value!==true)throw Error('No se confirmó el cierre del PSD auxiliar.');}}
 if(!inserted)throw Error('No se insertó la capa.');
 onPhase('Verificando la capa dentro del original…');const ds=await readDocument(bridge,key),idx=ds.layers.findIndex(l=>l.name===stage);
 if(idx<0)throw Error('No se encontró la capa pendiente.');
 await verify(await capture(bridge,ds,[idx]),'Documento original');return ds;
}

export async function openMaskedTest(bridge,key,blob,w,h,name){
 const before=parseInventory((await bridge.script(binaryInventoryScript(key))).value);await bridge.call(await blob.arrayBuffer());
 for(let i=0;i<40;i++){const v=(await bridge.script(claimScript(before,w,h,name))).value;if(v==='WAIT'){await new Promise(r=>setTimeout(r,150));continue}return parseInventory('['+v+']')[0];}
 throw Error('El editor no confirmó el documento de diagnóstico.');
}
export async function closeTest(bridge,original,temp){if((await bridge.script(closeBinaryScript(original,temp))).value!==true)throw Error('No se confirmó el cierre del documento de diagnóstico.');}
