// Photopea commands are serialized: each waits for the host's "done".
export const PREFIX='NERDITOS · TEMP · ';
export const PREVIEW='NERDITOS · Vista previa', STAGE='NERDITOS · Pendiente', FINAL='NERDITOS · Semitonos';
export const PRESETS=[
 ['Negro','#000000'],['Blanco','#ffffff'],['Rojo','#d52232'],['Verde','#218347'],['Azul','#2358c6'],['Azul marino','#142541'],['Gris','#777777'],['Blanco hueso','#eee1ce'],['Chocolate','#694532'],['Rosado','#ec9db3'],['Amarillo','#f2cc32'],['Morado','#783dab'],['Naranja','#e77a26']
];
export function preset(defaults,hex){return {...defaults,mode:'fabric',fabric:hex,tolerance:8,strength:100,inkMode:'original',alphaMode:'screen'};}
export class Bridge{
 constructor(win,host,origin,{timeoutMs=600000}={}){this.timeoutMs=timeoutMs;this.seq=0;this.win=win;this.host=host;this.origin=origin;this.pending=null;this.broken=false;win.addEventListener('message',e=>this.receive(e));}
 receive(e){if(e.source!==this.host||e.origin!==this.origin||!this.pending)return;const p=this.pending;if(e.data==='done'){if(p.marker&&!p.replies.some(x=>typeof x==='string'&&x.startsWith(p.marker)))return;clearTimeout(p.timer);this.pending=null;p.resolve(p.replies);}else if(typeof e.data==='string'||e.data instanceof ArrayBuffer)p.replies.push(e.data);}
 call(msg,marker=null,{timeoutMs=this.timeoutMs}={}){if(this.broken)return Promise.reject(Error('La conexión perdió sincronía. Recarga Photopea antes de reintentar.'));if(this.pending)return Promise.reject(Error('Photopea está ocupado.'));return new Promise((resolve,reject)=>{const p={resolve,reject,replies:[],marker};this.pending=p;p.timer=setTimeout(()=>{this.pending=null;this.broken=true;reject(Error('Photopea no respondió. Recarga antes de continuar.'));},timeoutMs);try{this.host.postMessage(msg,this.origin,msg instanceof ArrayBuffer?[msg]:[]);}catch(e){clearTimeout(p.timer);this.pending=null;reject(e);}});}
 async script(body,options={}){if(body.startsWith('/*NERDITOS_CAPTURE_COMPAT:')){const end=body.indexOf('*/'),request=JSON.parse(body.slice('/*NERDITOS_CAPTURE_COMPAT:'.length,end));return {value:await prepareState(this,request.target,request.verify)};}const marker='NERDITOS_RPC:'+ (++this.seq)+':';const reply=await this.call(wrap(body,marker),marker,options);const raw=reply.find(x=>typeof x==='string'&&x.startsWith(marker));if(!raw)throw Error('Photopea no confirmó la operación.');const data=JSON.parse(raw.slice(marker.length));if(!data.ok)throw Error(data.error);return {value:data.value,bytes:reply.find(x=>x instanceof ArrayBuffer)};}
}
const identity='function info(d){return {source:String(d.source||""),name:String(d.name),w:Number(d.width),h:Number(d.height)};} function same(d,k){var i=info(d);return i.source===k.source&&i.name===k.name&&i.w===k.w&&i.h===k.h;} function find(k){var found=null,n=0;for(var i=0;i<app.documents.length;i++){if(same(app.documents[i],k)){found=app.documents[i];n++;}}if(n!==1)throw Error("No se pudo identificar un único documento original.");return found;}';
export function wrap(body,marker='NERDITOS_RPC:'){return '(function(){try{'+identity+' var value=(function(){'+body+'})();app.echoToOE('+JSON.stringify(marker)+'+JSON.stringify({ok:true,value:value}));}catch(e){app.echoToOE('+JSON.stringify(marker)+'+JSON.stringify({ok:false,error:String(e.message||e)}));}})();';}
const topLayers='function named(d,n){var found=[];for(var i=0;i<d.layers.length;i++)if(d.layers[i].name===n)found.push(d.layers[i]);return found;}';
const managed='function transient(n){return n==='+JSON.stringify(PREVIEW)+'||n==='+JSON.stringify(STAGE)+'||(n.indexOf('+JSON.stringify(PREFIX)+')===0&&/^[a-z0-9]{1,12}$/.test(n.slice('+PREFIX.length+')));} function finalLayer(n){return n==='+JSON.stringify(FINAL)+';} function items(d){var a=[];for(var i=0;i<d.layers.length;i++)a.push(d.layers[i]);return a;}';
export function importScript(){return managed+'if(!app.documents.length)throw Error("Abre primero un documento.");var d=app.activeDocument,k=info(d);find(k);var a=items(d);for(var i=0;i<a.length;i++)if(transient(String(a[i].name)))a[i].remove();var all=items(d),originals=[],visible=0,finals=0;for(var i=0;i<all.length;i++){var l=all[i];if(finalLayer(String(l.name)))finals++;else{originals.push(l);if(l.visible)visible++;}}if(!originals.length)throw Error("No hay capas originales para procesar.");if(!visible&&(!finals||originals.length!==1))throw Error("Activa las capas originales que deseas procesar y vuelve a sincronizar.");var saved=[];try{for(var i=0;i<all.length;i++){var l=all[i];saved.push([l,l.visible]);if(finalLayer(String(l.name)))l.visible=false;}if(!visible&&originals.length===1)originals[0].visible=true;k.dpi=Number(d.resolution)||0;d.saveToOE("png");return k;}finally{for(var i=0;i<saved.length;i++)saved[i][0].visible=saved[i][1];}';}
export function cleanupScript(target){return managed+'var d=find('+JSON.stringify(target)+'),a=items(d);for(var i=0;i<a.length;i++)if(transient(String(a[i].name)))a[i].remove();return true;';}
export function preflightScript(target){return 'var d=find('+JSON.stringify(target)+');if(!same(app.activeDocument,'+JSON.stringify(target)+'))throw Error("Vuelve al documento original antes de continuar.");return app.documents.length;';}
export function removeScript(target,layerName){return topLayers+'var d=find('+JSON.stringify(target)+');var a=named(d,'+JSON.stringify(layerName)+');if(a.length>1)throw Error("Hay varias capas temporales con el mismo nombre. Elimínalas manualmente.");if(a.length===1)a[0].remove();return true;';}
export function activeScript(){return 'return app.documents.length?info(app.activeDocument):null;';}
export function sameTarget(a,b){return !!a&&!!b&&a.source===b.source&&a.name===b.name&&a.w===b.w&&a.h===b.h;}
export function placeScript(target,layerName,url){
 if(typeof url!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(url))throw Error('PNG local inválido.');
 return topLayers+'var d=find('+JSON.stringify(target)+');if(!same(app.activeDocument,'+JSON.stringify(target)+'))throw Error("Cambiaste de documento.");var n='+JSON.stringify(layerName)+',old=named(d,n);if(old.length>1)throw Error("Hay varias capas temporales.");if(!d.layers.length)throw Error("El documento no tiene capas.");var count=d.layers.length,tabs=app.documents.length;d.activeLayer=d.layers[0];app.open('+JSON.stringify(url)+',null,true);return {count:count,tabs:tabs};';
}
export function finishPlaceScript(target,layerName,{preview,hideOriginals,count,tabs,w,h,finalName}){
 return topLayers+'var d=find('+JSON.stringify(target)+'),n='+JSON.stringify(layerName)+';if(!same(app.activeDocument,'+JSON.stringify(target)+')||app.documents.length!=='+tabs+')throw Error("El documento activo cambió. No se modificará otra pestaña.");'+
 'if(d.layers.length==='+count+')return {waiting:true};if(d.layers.length!=='+(count+1)+')throw Error("No se pudo identificar la capa insertada.");var out=d.activeLayer;if(!out||d.layers[0]!==out||out.name===n)throw Error("No se pudo identificar con seguridad la capa nueva.");'+
 'var old=named(d,n);if(old.length>1)throw Error("Hay varias vistas previas.");var originals=[];for(var i=0;i<d.layers.length;i++)if(d.layers[i]!==out&&d.layers[i].name!==n)originals.push(d.layers[i]);'+
 'var visibility=[];try{var b=out.bounds,bw=Number(b[2])-Number(b[0]),bh=Number(b[3])-Number(b[1]);if(bw<=0||bh<=0)throw Error("Capa sin límites válidos.");'+
 'if(Math.abs(bw/bh-'+w+'/'+h+')>Math.max(0.002,2/bh))throw Error("Los límites del objeto no coinciden con el PNG completo. Usa el PNG exportado para preservar la alineación.");'+
 'var dw=Number(d.width),dh=Number(d.height);if(Math.abs(bw-dw)>0.01||Math.abs(bh-dh)>0.01)out.resize(dw*100/bw,dh*100/bh,AnchorPosition.TOPLEFT);b=out.bounds;out.translate(-Number(b[0]),-Number(b[1]));b=out.bounds;if(Math.abs(Number(b[0]))>0.01||Math.abs(Number(b[1]))>0.01||Math.abs(Number(b[2])-dw)>0.01||Math.abs(Number(b[3])-dh)>0.01)throw Error("No se pudo alinear la capa con precisión.");'+
 'out.name='+JSON.stringify(preview?layerName:STAGE)+';out.visible=true;'+
 ''+
 '}catch(e){for(var j=0;j<visibility.length;j++)try{visibility[j][0].visible=visibility[j][1];}catch(ignore){}try{out.remove();}catch(ignore){}throw e;}'+
 (preview?'if(old.length===1)old[0].remove();':'')+'d.activeLayer=out;return {waiting:false};';
}

export function verifyScript(target){return topLayers+managed+'var d=find('+JSON.stringify(target)+');if(!same(app.activeDocument,'+JSON.stringify(target)+'))throw Error("Cambiaste de documento.");var a=named(d,'+JSON.stringify(STAGE)+');if(a.length!==1)throw Error("Resultante pendiente no identificada.");var all=items(d),saved=[];try{for(var i=0;i<all.length;i++){saved.push([all[i],all[i].visible]);all[i].visible=all[i]===a[0];}d.saveToOE("png");return true;}finally{for(var i=0;i<saved.length;i++)saved[i][0].visible=saved[i][1];}';}
export function commitScript(target,hide){return topLayers+managed+'var d=find('+JSON.stringify(target)+');if(!same(app.activeDocument,'+JSON.stringify(target)+'))throw Error("Cambiaste de documento.");var a=named(d,'+JSON.stringify(STAGE)+');if(a.length!==1)throw Error("No hay resultado verificado para aplicar.");var out=a[0],all=items(d),saved=[];try{for(var i=0;i<all.length;i++){var l=all[i],n=String(l.name);if(l===out)continue;if(!transient(n)&&!finalLayer(n)&&'+Boolean(hide)+'){saved.push([l,l.visible]);l.visible=false;}}out.visible=true;out.name='+JSON.stringify(FINAL)+';d.activeLayer=out;}catch(e){for(var i=0;i<saved.length;i++)saved[i][0].visible=saved[i][1];out.name='+JSON.stringify(STAGE)+';throw e;}for(var i=0;i<all.length;i++){var l=all[i];if(l!==out&&(transient(String(l.name))||finalLayer(String(l.name))))l.remove();}return true;';}
export function checkResult(expected,actual){if(!expected||!actual||actual.w!==expected.w||actual.h!==expected.h)throw Error('Photopea cambió las dimensiones de salida.');if(!expected.opaque)throw Error('Los ajustes eliminan todos los píxeles del diseño.');if(!actual.opaque)throw Error('Photopea insertó una capa vacía. No se ocultaron tus originales.');if(actual.partial||actual.opaque!==expected.opaque||actual.hash!==expected.hash)throw Error('La capa insertada no conserva la trama o el alfa binario. No se ocultaron tus originales.');return true;}

export function recoverScript(){return managed+'if(!app.documents.length)throw Error("Abre un documento.");var d=app.activeDocument,a=items(d),originals=[];for(var i=0;i<a.length;i++){var l=a[i],n=String(l.name);if(transient(n)||finalLayer(n))l.visible=false;else originals.push(l);}if(originals.length===1)originals[0].visible=true;else{var any=false;for(var i=0;i<originals.length;i++)if(originals[i].visible)any=true;if(!any)throw Error("Activa las capas originales que deseas usar en el panel Capas.");}return info(d);';}

// Separate visibility operations from PNG export so the host cannot restore layers
// before an asynchronous encoder has actually read the visible composite.
const snapshotCode='function snapshot(a){var s=[];for(var i=0;i<a.length;i++)s.push({name:String(a[i].name),visible:Boolean(a[i].visible)});return s;} function restore(d,s){var a=items(d);if(a.length!==s.length)throw Error("Las capas cambiaron durante la lectura. Revisa su visibilidad.");for(var i=0;i<a.length;i++)if(String(a[i].name)!==s[i].name)throw Error("Las capas cambiaron durante la lectura.");for(var i=0;i<a.length;i++)a[i].visible=s[i].visible;}';
export function prepareCaptureScript(){return '/*NERDITOS_CAPTURE_COMPAT:'+JSON.stringify({target:null,verify:false})+'*/'+managed+snapshotCode+'if(!app.documents.length)throw Error("Abre primero un documento.");var d=app.activeDocument,k=info(d);find(k);var a=items(d);for(var i=0;i<a.length;i++)if(transient(String(a[i].name)))a[i].remove();a=items(d);var originals=[],visible=0,finals=0;for(var i=0;i<a.length;i++){var l=a[i];if(finalLayer(String(l.name)))finals++;else{originals.push(l);if(l.visible)visible++;}}if(!originals.length)throw Error("No hay capas originales.");if(!visible&&(!finals||originals.length!==1))throw Error("Activa las capas originales que deseas procesar.");var s=snapshot(a);try{for(var i=0;i<a.length;i++)if(finalLayer(String(a[i].name)))a[i].visible=false;if(!visible)originals[0].visible=true;k.dpi=Number(d.resolution)||0;return {key:k,visibility:s};}catch(e){restore(d,s);throw e;}';}
export function prepareVerifyScript(target){return '/*NERDITOS_CAPTURE_COMPAT:'+JSON.stringify({target,verify:true})+'*/'+topLayers+managed+snapshotCode+'var d=find('+JSON.stringify(target)+');if(!same(app.activeDocument,'+JSON.stringify(target)+'))throw Error("Cambiaste de documento.");var a=named(d,'+JSON.stringify(STAGE)+');if(a.length!==1)throw Error("No hay capa pendiente para comprobar.");var all=items(d),s=snapshot(all);try{for(var i=0;i<all.length;i++)all[i].visible=all[i]===a[0];return {key:info(d),visibility:s};}catch(e){restore(d,s);throw e;}';}
export function captureScript(target){if(!target||!Number.isFinite(target.w)||!Number.isFinite(target.h))throw Error('No se recibió un documento válido de Photopea.');return 'var d=find('+JSON.stringify(target)+');if(!same(app.activeDocument,'+JSON.stringify(target)+'))throw Error("Cambiaste de documento.");d.saveToOE("png");return info(d);';}
export function restoreCaptureScript(state){if(!state||!state.key||!Array.isArray(state.visibility))throw Error('No hay un estado de capas válido para restaurar.');return managed+snapshotCode+'var d=find('+JSON.stringify(state.key)+');restore(d,'+JSON.stringify(state.visibility)+');return true;';}

export function readCaptureStateScript(target=null){
 return managed+snapshotCode+'if(!app.documents.length)throw Error("Abre primero un documento.");var d=app.activeDocument,k=info(d);find(k);'+(target?'if(!same(d,'+JSON.stringify(target)+'))throw Error("Cambiaste de documento.");':'')+'k.dpi=Number(d.resolution)||0;var a=items(d),s=snapshot(a);return JSON.stringify(k)+"\\n"+JSON.stringify(s);';
}
export function parseCaptureState(value){
 if(typeof value!=='string')throw Error('Photopea no confirmó el estado de las capas. No se modificó su visibilidad. Vuelve a sincronizar.');
 let key,visibility;
 try{const lines=value.split('\n');if(lines.length!==2)throw Error();key=JSON.parse(lines[0]);visibility=JSON.parse(lines[1]);}catch{throw Error('Photopea devolvió un estado de capas inválido. No se modificó su visibilidad.');}
 if(!key||typeof key.name!=='string'||typeof key.source!=='string'||!Number.isFinite(key.w)||key.w<=0||!Number.isFinite(key.h)||key.h<=0||!Array.isArray(visibility)||!visibility.length||visibility.some(l=>!l||typeof l.name!=='string'||typeof l.visible!=='boolean'))throw Error('Photopea no devolvió un documento válido. No se modificó su visibilidad.');
 return {key,visibility};
}
export function isolateCaptureScript(state,verify=false){
 if(!state||!state.key||!Array.isArray(state.visibility))throw Error('No se recibió un estado válido del documento.');
 return managed+snapshotCode+'var d=find('+JSON.stringify(state.key)+');if(!same(app.activeDocument,'+JSON.stringify(state.key)+'))throw Error("Cambiaste de documento.");var a=items(d),s='+JSON.stringify(state.visibility)+';if(a.length!==s.length)throw Error("Las capas cambiaron.");for(var i=0;i<a.length;i++)if(String(a[i].name)!==s[i].name||Boolean(a[i].visible)!==s[i].visible)throw Error("Las capas cambiaron. Vuelve a sincronizar.");'+
 (verify?'var count=0;for(var i=0;i<a.length;i++)if(String(a[i].name)==='+JSON.stringify(STAGE)+')count++;if(count!==1)throw Error("No hay una capa pendiente única.");for(var i=0;i<a.length;i++)a[i].visible=String(a[i].name)==='+JSON.stringify(STAGE)+';':
 'var originals=[],visible=0,finals=0;for(var i=0;i<a.length;i++){var n=String(a[i].name);if(finalLayer(n))finals++;else if(!transient(n)){originals.push(a[i]);if(a[i].visible)visible++;}}if(!originals.length)throw Error("No hay capas originales.");if(!visible&&(!finals||originals.length!==1))throw Error("Activa las capas originales que deseas procesar.");for(var i=0;i<a.length;i++){var n=String(a[i].name);if(transient(n)||finalLayer(n))a[i].visible=false;}if(!visible)originals[0].visible=true;')+'return true;';
}
// Old installed panels can call prepareCaptureScript() and receive a validated
// state object assembled in the plugin, never an unchecked null from Photopea.
export async function prepareState(bridge,target=null,verify=false){
 const state=parseCaptureState((await bridge.script(readCaptureStateScript(target))).value);
 const managedVisible=state.visibility.some(l=>l.visible&&(l.name===FINAL||l.name===PREVIEW||l.name===STAGE||l.name.startsWith(PREFIX)));
 const originalVisible=state.visibility.some(l=>l.visible&&l.name!==FINAL&&l.name!==PREVIEW&&l.name!==STAGE&&!l.name.startsWith(PREFIX));
 // Normal documents can be captured as-is: no visibility writes are necessary.
 if(!verify&&!managedVisible&&originalVisible)return {...state,unchanged:true};
 try{
  const isolated=await bridge.script(isolateCaptureScript(state,verify));
  if(isolated.value!==true)throw Error('Photopea no confirmó la preparación de las capas.');
  return state;
 }catch(e){await bridge.script(restoreCaptureScript(state));throw e;}
}
export async function captureWithState(bridge,target=null,verify=false){
 const state=await prepareState(bridge,target,verify);
 try{
  const res=await bridge.script(captureScript(state.key));
  if(!res.bytes)throw Error('Photopea no devolvió la imagen.');
  return {value:state.key,bytes:res.bytes};
 }finally{
  if(!state.unchanged){
   const restored=await bridge.script(restoreCaptureScript(state));
   if(restored.value!==true)throw Error('Photopea no confirmó la restauración de capas. Revisa el panel Capas antes de continuar.');
  }
 }
}

// Final output is transferred as a local binary file, not a giant data URI.
// Record all existing tabs so an unrelated document can never be closed.
export function binaryInventoryScript(target){
 return 'var d=find('+JSON.stringify(target)+');if(!same(app.activeDocument,'+JSON.stringify(target)+'))throw Error("Vuelve al diseño original.");var a=[];for(var i=0;i<app.documents.length;i++)a.push(info(app.documents[i]));return JSON.stringify(a);';
}
export function parseInventory(value){let a;try{a=JSON.parse(value)}catch{throw Error('No se pudo identificar las pestañas de Photopea.')}if(!Array.isArray(a)||!a.length||a.some(k=>!k||typeof k.source!=='string'||typeof k.name!=='string'||!Number.isFinite(k.w)||!Number.isFinite(k.h)))throw Error('Inventario de documentos inválido.');return a;}
export function claimBinaryScript(before,w,h){
 return 'var old='+JSON.stringify(before)+',a=[];for(var i=0;i<app.documents.length;i++){var d=app.documents[i],known=false;for(var j=0;j<old.length;j++)if(same(d,old[j]))known=true;if(!known)a.push(d);}if(a.length===0&&app.documents.length===old.length)return "WAIT";if(a.length!==1||app.documents.length!==old.length+1)throw Error("Se abrieron otras pestañas durante la transferencia.");var d=a[0];if(!same(app.activeDocument,info(d))||Number(d.width)!=='+w+'||Number(d.height)!=='+h+'||d.layers.length!==1)throw Error("No se pudo identificar con seguridad el PNG temporal.");return JSON.stringify(info(d));';
}
export function copyBinaryScript(target,temp){
 return topLayers+'var d=find('+JSON.stringify(target)+'),src=find('+JSON.stringify(temp)+');if(same(d,info(src))||!same(app.activeDocument,info(src)))throw Error("El PNG temporal no está activo.");if(named(d,'+JSON.stringify(STAGE)+').length)throw Error("Ya existe una capa pendiente.");if(src.layers.length!==1||Number(src.width)!==Number(d.width)||Number(src.height)!==Number(d.height))throw Error("El PNG temporal no coincide con el original.");var a=src.layers[0],b=a.bounds,sx=Number(b[0]),sy=Number(b[1]),sw=Number(b[2])-sx,sh=Number(b[3])-sy;if(!(sw>0&&sh>0))throw Error("El PNG temporal no contiene píxeles visibles.");src.activeLayer=a;src.selection.selectAll();src.selection.copy();app.activeDocument=d;var count=d.layers.length;d.activeLayer=d.layers[0];d.paste();if(d.layers.length!==count+1)throw Error("Photopea no creó una capa rasterizada al pegar.");var out=d.activeLayer;out.name='+JSON.stringify(STAGE)+';var q=out.bounds,qw=Number(q[2])-Number(q[0]),qh=Number(q[3])-Number(q[1]);if(!(qw>0&&qh>0)||Math.abs(qw-sw)>0.01||Math.abs(qh-sh)>0.01)throw Error("El pegado alteró los límites de los píxeles.");out.translate(sx-Number(q[0]),sy-Number(q[1]));q=out.bounds;if(Math.abs(Number(q[0])-sx)>0.01||Math.abs(Number(q[1])-sy)>0.01)throw Error("No se pudo alinear la capa rasterizada.");out.visible=true;return true;';
}
export function closeBinaryScript(target,temp){
 return 'var d=find('+JSON.stringify(target)+'),s=find('+JSON.stringify(temp)+');if(same(d,info(s)))throw Error("No se puede cerrar el documento original.");app.activeDocument=s;s.close(SaveOptions.DONOTSAVECHANGES);app.activeDocument=d;return true;';
}
export async function insertBinary(bridge,blob,key,w,h,onPhase=()=>{}){
 const before=parseInventory((await bridge.script(binaryInventoryScript(key))).value);let temp=null;
 try{
  onPhase('Transfiriendo PNG sin compresión adicional…');
  await bridge.call(await blob.arrayBuffer());
  for(let i=0;i<30;i++){
   const v=(await bridge.script(claimBinaryScript(before,w,h))).value;
   if(v==='WAIT'){await new Promise(r=>setTimeout(r,200));continue;}
   temp=parseInventory('['+v+']')[0];break;
  }
  if(!temp)throw Error('Photopea no confirmó la apertura del PNG temporal.');
  onPhase('Copiando píxeles al documento original…');
  if((await bridge.script(copyBinaryScript(key,temp))).value!==true)throw Error('Photopea no confirmó el pegado de píxeles.');
 }finally{
  if(temp&&(await bridge.script(closeBinaryScript(key,temp))).value!==true)throw Error('No se pudo cerrar el PNG temporal de forma segura.');
 }
}
