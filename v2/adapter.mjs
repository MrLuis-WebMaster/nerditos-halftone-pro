import {Bridge,sameTarget,binaryInventoryScript,parseInventory,closeBinaryScript} from '../photopea-v161.mjs';
export {Bridge,sameTarget};
const helpers='function layers(d){var a=[];for(var i=0;i<d.layers.length;i++)a.push({name:String(d.layers[i].name),visible:Boolean(d.layers[i].visible)});return a;} function exact(d,s){var a=layers(d);if(a.length!==s.length)throw Error("Las capas cambiaron durante la operación.");for(var i=0;i<a.length;i++)if(a[i].name!==s[i].name)throw Error("El orden de capas cambió durante la operación.");}';
const js=JSON.stringify;
export function readScript(key=null){return helpers+'if(!app.documents.length)return "";var d=app.activeDocument;'+(key?'if(!same(d,'+js(key)+'))throw Error("Cambiaste de documento.");':'')+'var k=info(d);k.dpi=Number(d.resolution)||300;var active=-1;for(var i=0;i<d.layers.length;i++)if(d.layers[i]===d.activeLayer)active=i;if(active<0&&d.activeLayer){var matches=0;for(var j=0;j<d.layers.length;j++)if(String(d.layers[j].name)===String(d.activeLayer.name)){active=j;matches++;}if(matches!==1)active=-1;}if(active<0&&d.activeLayer){var found=-1,count=0,named=-1,names=0,targetName=String(d.activeLayer.name);for(var j=0;j<d.layers.length;j++){var g=d.layers[j];if(!(g.layers&&g.layers.length))continue;for(var t=0;t<g.layers.length;t++){if(g.layers[t]===d.activeLayer){found=j;count++;}else if(String(g.layers[t].name)===targetName){named=j;names++;}}}if(count===1)active=found;else if(!count&&names===1)active=named;}if(active<0&&d.activeLayer){var visibleMatch=-1,visibleMatches=0,wanted=String(d.activeLayer.name);for(var v=0;v<d.layers.length;v++){var root=d.layers[v];if(!root.visible||!(root.layers&&root.layers.length))continue;for(var u=0;u<root.layers.length;u++)if(String(root.layers[u].name)===wanted){visibleMatch=v;visibleMatches++;break;}}if(visibleMatches===1)active=visibleMatch;}return JSON.stringify({key:k,layers:layers(d),active:active});'}
export function parseDocument(value){
 if(value==='')return null;let s;try{s=JSON.parse(value)}catch{throw Error('Photopea no confirmó el documento activo.')}
 if(!s?.key||!Number.isFinite(s.key.w)||!Number.isFinite(s.key.h)||!Array.isArray(s.layers)||!s.layers.length||s.layers.some(l=>typeof l.name!=='string'||typeof l.visible!=='boolean'))throw Error('Photopea devolvió un documento inválido.');
 return s;
}
export async function readDocument(bridge,key=null){return parseDocument((await bridge.script(readScript(key),{timeoutMs:25000})).value)}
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
 if(mode==='active'){if(!Number.isInteger(state.active)||state.active<0||state.active>=state.layers.length)throw Error('Selecciona el grupo o la capa de nivel superior en Capas y pulsa Actualizar origen.');return [state.active]}
 const a=state.layers.flatMap((l,i)=>l.visible&&!l.name.startsWith('NERDITOS | PREVIEW |')?[i]:[]);if(!a.length)throw Error('No hay capas visibles para procesar.');return a;
}
export function resolveSources(state,names){const out=[];for(const n of names){const hits=state.layers.flatMap((l,i)=>l.name===n?[i]:[]);if(hits.length!==1)throw Error('El origen cambió o tiene nombres repetidos. Selecciona el origen y crea una nueva operación.');out.push(hits[0])}if(!out.length)throw Error('No se encontró el origen.');return out;}
export function claimScript(before,w,h,name){return 'var old='+js(before)+',a=[];for(var i=0;i<app.documents.length;i++){var d=app.documents[i],known=false;for(var j=0;j<old.length;j++)if(same(d,old[j]))known=true;if(!known)a.push(d);}if(a.length===0&&app.documents.length===old.length)return "WAIT";if(a.length!==1||app.documents.length!==old.length+1)throw Error("Se abrió una pestaña no identificada.");var d=a[0];if(!same(app.activeDocument,info(d))||Number(d.width)!=='+w+'||Number(d.height)!=='+h+'||d.layers.length!==1||String(d.layers[0].name)!=='+js(name)+')throw Error("El PSD auxiliar no coincide con la operación.");return JSON.stringify(info(d));'}
export function duplicateScript(target,temp,name,stage){return helpers+'var d=find('+js(target)+'),s=find('+js(temp)+');if(!same(app.activeDocument,info(s)))throw Error("El PSD auxiliar no está activo.");if(s.layers.length!==1||String(s.layers[0].name)!=='+js(name)+')throw Error("Capa auxiliar inválida.");for(var i=0;i<d.layers.length;i++)if(String(d.layers[i].name)==='+js(stage)+'||String(d.layers[i].name)==='+js(name)+'||String(d.layers[i].name)==='+js(name+' copy')+')throw Error("Ya existe una capa con el identificador de esta operación.");s.activeLayer=s.layers[0];var count=d.layers.length;s.layers[0].duplicate(d,ElementPlacement.PLACEATBEGINNING);app.activeDocument=d;if(d.layers.length!==count+1)throw Error("Photopea no duplicó la capa en el nivel superior.");var copies=[];for(var i=0;i<d.layers.length;i++){var l=d.layers[i];if(String(l.name)==='+js(name)+'||String(l.name)==='+js(name+' copy')+')copies.push(l);}if(copies.length!==1)throw Error("No se pudo identificar la copia. No se ocultaron originales.");var out=copies[0];out.name='+js(stage)+';out.visible=true;d.activeLayer=out;return true;'}
export function removeNamedScript(key,name){return 'var d=find('+js(key)+'),a=[];for(var i=0;i<d.layers.length;i++)if(String(d.layers[i].name)==='+js(name)+')a.push(d.layers[i]);if(a.length>1)throw Error("Nombre de capa ambiguo.");if(a.length===1)a[0].remove();return true;'}
export function finishScript(state,stage,name,hideNames){return helpers+'var d=find('+js(state.key)+'),s='+js(state.layers)+';if(!same(app.activeDocument,info(d)))throw Error("Cambiaste de documento.");exact(d,s);var n='+js(stage)+',found=null,hide='+js(hideNames)+';for(var i=0;i<d.layers.length;i++)if(String(d.layers[i].name)===n)found=d.layers[i];if(!found)throw Error("No hay resultado pendiente.");var saved=layers(d);try{for(var i=0;i<d.layers.length;i++){var l=d.layers[i];if(l!==found&&hide.indexOf(String(l.name))>=0)l.visible=false;}found.name='+js(name)+';found.visible=true;d.activeLayer=found;}catch(e){for(var i=0;i<saved.length;i++)d.layers[i].visible=saved[i].visible;found.name=n;throw e;}return true;'}
export function restorePreviewScript(key,previewName,originals){return 'var d=find('+js(key)+'),p='+js(previewName)+',s='+js(originals)+';var found=null;for(var i=0;i<d.layers.length;i++)if(String(d.layers[i].name)===p){if(found)throw Error("Vista previa ambigua.");found=d.layers[i];}if(!found)return true;for(var j=0;j<s.length;j++){var a=[];for(var i=0;i<d.layers.length;i++)if(String(d.layers[i].name)===s[j].name)a.push(d.layers[i]);if(a.length!==1)throw Error("El origen cambió. Recupera la visibilidad manualmente.");a[0].visible=s[j].visible;}found.remove();return true;'}
// Close only a document owned by this operation. An unclaimed document must
// match a unique generated layer name, dimensions, and not exist in inventory.
export function cleanupTransferScript(target,before,w,h,name,temp=null){
 return 'var original=find('+js(target)+'),old='+js(before)+',t='+js(temp)+',owned=[];for(var i=0;i<app.documents.length;i++){var d=app.documents[i],known=false;for(var j=0;j<old.length;j++)if(same(d,old[j]))known=true;if(known||same(d,info(original)))continue;if(t?same(d,t):(Number(d.width)==='+w+'&&Number(d.height)==='+h+'&&d.layers.length===1&&String(d.layers[0].name)==='+js(name)+'))owned.push(d);}if(owned.length>1)throw Error("Hay documentos auxiliares ambiguos; no se cerraron.");if(owned.length===1){var aux=owned[0],k=info(aux);app.activeDocument=aux;aux.close(SaveOptions.DONOTSAVECHANGES);for(var i=0;i<app.documents.length;i++)if(same(app.documents[i],k))throw Error("El editor no cerró el documento auxiliar.");}app.activeDocument=original;return true;';
}
export async function cleanupTransfer(bridge,target,before,w,h,name,temp=null){
 const r=await bridge.script(cleanupTransferScript(target,before,w,h,name,temp));
 if(r.value!==true)throw Error('No se confirmó el cierre del PSD temporal. Vuelve a tu diseño original.');
}
// Keep host scripts simple: the interpreter crashed in the old destination
// search. Select a known root layer by index, without break, object-truthiness,
// nested layer inspection or identity comparison of layer wrappers.
export function prepareDestinationScript(key){
 return 'var d=find('+js(key)+');if(!same(app.activeDocument,'+js(key)+'))throw Error("Vuelve al documento original.");if(d.layers.length===0)throw Error("Documento sin capas.");d.activeLayer=d.layers[0];return true;';
}
export async function insertMasked(bridge,{key,blob,w,h,name,stage,verify,onPhase=()=>{}}){
 onPhase('Comprobando pestañas de Photopea…');const before=await checkTransferState(bridge,key);onPhase('Preparando capa de destino…');if((await bridge.script(prepareDestinationScript(key),{timeoutMs:25000})).value!==true)throw Error('No se pudo preparar la capa de destino.');onPhase('Capa de destino preparada.');let temp=null,inserted=false,attempted=false;
 try{
  onPhase('Leyendo PSD para transferir · '+(blob.size/1048576).toFixed(1)+' MB…');const bytes=await blob.arrayBuffer();onPhase('Photopea está abriendo el PSD auxiliar…');attempted=true;rememberTransfer(bridge,{before,key,name});await bridge.call(bytes);onPhase('Identificando capa auxiliar…');
  for(let i=0;i<40;i++){const v=(await bridge.script(claimScript(before,w,h,name))).value;if(v==='WAIT'){await new Promise(r=>setTimeout(r,150));continue}temp=parseInventory('['+v+']')[0];break;}
  if(!temp)throw Error('Photopea no confirmó el PSD auxiliar.');
  onPhase('Verificando máscara antes de transferir…');const ts=await readDocument(bridge,temp);await verify(await capture(bridge,ts,[0]),'PSD auxiliar');
  onPhase('Duplicando la capa con su máscara…');
  if((await bridge.script(duplicateScript(key,temp,name,stage))).value!==true)throw Error('Photopea no confirmó la duplicación.');
  inserted=true;
 }finally{
  if(attempted&&!bridge.broken){onPhase('Cerrando PSD auxiliar…');await cleanupTransfer(bridge,key,before,w,h,name,temp);const after=await readTabInventory(bridge,key);if(after.some(t=>!before.some(b=>sameTarget(b,t))))throw Error('Photopea dejó una pestaña nueva sin identificar; no se harán más transferencias hasta cerrarla.');forgetTransfer(bridge);}
 }
 if(!inserted)throw Error('No se insertó la capa.');
 onPhase('Verificando la capa dentro del original…');const ds=await readDocument(bridge,key),idx=ds.layers.findIndex(l=>l.name===stage);
 if(idx<0)throw Error('No se encontró la capa pendiente.');
 await verify(await capture(bridge,ds,[idx]),'Documento original');return ds;
}

export async function openMaskedTest(bridge,key,blob,w,h,name){
 const before=parseInventory((await bridge.script(binaryInventoryScript(key))).value);let temp=null;
 try{
  await bridge.call(await blob.arrayBuffer());
  for(let i=0;i<40;i++){const v=(await bridge.script(claimScript(before,w,h,name))).value;if(v==='WAIT'){await new Promise(r=>setTimeout(r,150));continue}temp=parseInventory('['+v+']')[0];return temp;}
  throw Error('El editor no confirmó el documento de diagnóstico.');
 }catch(e){await cleanupTransfer(bridge,key,before,w,h,name,temp);throw e;}
}
export async function closeTest(bridge,original,temp){
 await cleanupTransfer(bridge,original,[original],temp.w,temp.h,'',temp);
}
export function isDiagnosticDocument(state){
 return !!state&&state.key.w===4&&state.key.h===4&&state.layers.some(l=>/^NERDITOS probe [AB] [a-z0-9]+$/.test(l.name));
}

export function groupStageScript(key,stage){
 return 'var d=find('+js(key)+'),n='+js(stage)+',gname=n+" GROUP",out=null;for(var i=0;i<d.layers.length;i++){if(String(d.layers[i].name)===gname)throw Error("Ya existe un grupo pendiente.");if(String(d.layers[i].name)===n)out=d.layers[i];}if(!out)throw Error("No hay capa pendiente.");var group=d.layerSets.add();group.name=gname;out.move(group,ElementPlacement.INSIDE);if(group.layers.length!==1||String(group.layers[0].name)!==n)throw Error("No se pudo organizar la máscara en un grupo.");group.layers[0].name="Resultado RGB + mascara";group.name=n;group.visible=true;d.activeLayer=group;return true;';
}
export function selectProbeScript(key){
 return 'var d=find('+js(key)+');app.activeDocument=d;d.selection.select([[0,0],[2,0],[2,4],[0,4]],SelectionType.REPLACE,0,false);return true;';
}
// New art layers may be inserted inside the active group in Photopea.
 // Move relative to the original first root layer, not relative to the Document.
export function selectionLayerScript(state,name){
 return helpers+'var d=find('+js(state.key)+'),s='+js(state.layers)+',n='+js(name)+';if(!same(app.activeDocument,'+js(state.key)+'))throw Error("Cambiaste de documento.");exact(d,s);var b=d.selection.bounds;if(!b||b.length!==4||Number(b[2])<=Number(b[0])||Number(b[3])<=Number(b[1]))throw Error("Haz una selección de píxeles antes de continuar.");var anchor=d.layers[0];var l=d.artLayers.add();l.name=n;try{var hits=0;for(var i=0;i<d.layers.length;i++)if(String(d.layers[i].name)===n)hits++;if(hits===0)l.move(anchor,ElementPlacement.PLACEBEFORE);hits=0;for(var j=0;j<d.layers.length;j++)if(String(d.layers[j].name)===n)hits++;if(hits!==1||d.layers.length!==s.length+1)throw Error("No se pudo situar la selección fuera del grupo.");d.activeLayer=l;l.visible=true;var white=new SolidColor();white.rgb.red=255;white.rgb.green=255;white.rgb.blue=255;d.selection.fill(white,ColorBlendMode.NORMAL,100,false);}catch(e){l.remove();throw e;}return true;';
}
export function restoreActiveScript(state){
 return helpers+'var d=find('+js(state.key)+'),s='+js(state.layers)+';exact(d,s);var i='+state.active+';if(i>=0&&i<d.layers.length)d.activeLayer=d.layers[i];return true;';
}
export async function captureSelection(bridge,state){
 const name='NERDITOS | SELECTION | '+Math.random().toString(36).slice(2,12);
 try{
  if((await bridge.script(selectionLayerScript(state,name))).value!==true)throw Error('Photopea no confirmó la selección.');
  const current=await readDocument(bridge,state.key),idx=current.layers.findIndex(l=>l.name===name);if(idx<0)throw Error('No se encontró la selección temporal.');
  return await capture(bridge,current,[idx]);
 }finally{
  if((await bridge.script(removeNamedScript(state.key,name))).value!==true)throw Error('No se confirmó la eliminación de la selección temporal.');
  if((await bridge.script(restoreActiveScript(state))).value!==true)throw Error('No se confirmó la restauración de la capa activa.');
 }
}
export async function groupAndVerify(bridge,key,stage,verify){
 if((await bridge.script(groupStageScript(key,stage))).value!==true)throw Error('Photopea no confirmó el grupo.');
 const state=await readDocument(bridge,key),idx=state.layers.findIndex(l=>l.name===stage);
 if(idx<0)throw Error('No se encontró el grupo pendiente.');
 await verify(await capture(bridge,state,[idx]),'Grupo de operación');
 return state;
}

const transferJournal=new WeakMap(),journalKey='nerditos-transfer-pending-v221';
function pendingTransfer(bridge){let p=transferJournal.get(bridge);if(p)return p;try{p=JSON.parse(sessionStorage.getItem(journalKey)||'null');if(p&&Array.isArray(p.before)&&p.key&&typeof p.name==='string')return p}catch{}return null}
function rememberTransfer(bridge,p){transferJournal.set(bridge,p);try{sessionStorage.setItem(journalKey,JSON.stringify(p))}catch{}}
function forgetTransfer(bridge){transferJournal.delete(bridge);try{sessionStorage.removeItem(journalKey)}catch{}}
export function isAuxiliaryDocument(state){return !!state&&(isDiagnosticDocument(state)||(/^file(?:\s*\(\d+\))?\.psd$/i.test(state.key.name)&&state.layers.length===1&&/^NERDITOS \| (Semitonos|Limpiar alfa|Borrar color #[0-9a-f]{6}|Flujo \d+ pasos) \| [a-z0-9]+$/i.test(state.layers[0].name)))}
export function blocksSource(bridge,state){if(!state)return false;if(isAuxiliaryDocument(state))return true;const p=pendingTransfer(bridge);return !!p&&state.layers.some(l=>l.name===p.name)&&!p.before.some(k=>sameTarget(k,state.key))}

export async function readTabInventory(bridge,key){return parseInventory((await bridge.script(binaryInventoryScript(key))).value)}
// Read only simple values inside Photopea. Classify names in browser JS.
export function transferInventoryScript(key){
 return 'var d=find('+js(key)+');if(!same(app.activeDocument,'+js(key)+'))throw Error("Vuelve al documento original.");var a=[];for(var i=0;i<app.documents.length;i++){var t=app.documents[i],k=info(t),names=[];for(var j=0;j<t.layers.length;j++)names.push(String(t.layers[j].name));a.push({key:k,names:names});}return JSON.stringify(a);';
}
export async function checkTransferState(bridge,key){
 const reply=await bridge.script(transferInventoryScript(key),{timeoutMs:25000});
 let docs;try{docs=JSON.parse(reply.value)}catch{throw Error('Photopea no confirmó las pestañas abiertas.')}
 if(!Array.isArray(docs)||!docs.length||docs.some(d=>!d?.key||!Array.isArray(d.names)||d.names.some(n=>typeof n!=='string')))throw Error('Inventario de documentos inválido.');
 const tabs=parseInventory(JSON.stringify(docs.map(d=>d.key)));
 const pending=pendingTransfer(bridge);
 if(pending){if(tabs.some(t=>!pending.before.some(b=>sameTarget(b,t))))throw Error('Quedó una pestaña auxiliar sin cerrar. Cierra el PSD auxiliar y vuelve al diseño original.');forgetTransfer(bridge);}
 const tests=docs.filter(d=>isAuxiliaryDocument({key:d.key,layers:d.names.map(name=>({name}))}));
 if(tests.length)throw Error('Hay '+tests.length+' PSD auxiliares o de diagnóstico abiertos. Ciérralos sin guardar si no los modificaste y vuelve a tu diseño.');
 return tabs;
}
