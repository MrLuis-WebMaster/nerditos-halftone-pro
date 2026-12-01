import {MaskedPSD,inspectLayerMasks} from './psd.mjs';
import {initial,normalize,presets,label,matchStats,stats,scan} from './domain.mjs';
import {Bridge,sameTarget,readDocument,capture,sourceIndices,resolveSources,insertMasked,finishScript,removeNamedScript,restorePreviewScript,visibilityScript,openMaskedTest,closeTest,duplicateScript,captureSelection,groupAndVerify,selectProbeScript,isDiagnosticDocument} from './adapter.mjs?rev=211';
const $=id=>document.getElementById(id),embedded=parent!==window,origin=(()=>{try{const o=new URL(document.referrer).origin;return ['https://www.photopea.com','https://photopea.com'].includes(o)?o:'https://www.photopea.com'}catch{return 'https://www.photopea.com'}})(),bridge=embedded?new Bridge(window,parent,origin):null;
const titles={halftone:'Semitonos',alpha:'Borrar semitransparencias',color:'Borrar color'},actions={halftone:'Aplicar semitonos',alpha:'Borrar semitransparencias',color:'Borrar color seleccionado'};
const byTool=Object.fromEntries(Object.keys(titles).map(t=>[t,{...initial,tool:t}]));let tool='halftone',src=null,doc=null,busy=false,previewWorker=null,activeWorker=null,previewTimer=null,liveTimer=null,revision=0,previewImage=null,showOriginal=false,previewRecord=null,lastResult=null,editing=null,lastApplied=null,sourceMode='active',errorText='',connecting=false;
function loadStore(){try{return JSON.parse(localStorage.getItem('nerditos-v2-operations')||'{}')||{}}catch{return {}}}
let records=loadStore();
function selectionDB(){return new Promise((resolve,reject)=>{const q=indexedDB.open('nerditos-dtf-v2',1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains('selections'))q.result.createObjectStore('selections')};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
async function selectionSnapshot(key,blob){
 const db=await selectionDB();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('selections',blob?'readwrite':'readonly'),store=tx.objectStore('selections'),r=blob?store.put(blob,key):store.get(key);tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('No se guardó la selección'))})}finally{db.close()}
}
function persist(){try{localStorage.setItem('nerditos-v2-operations',JSON.stringify(records))}catch{status('No se pudieron guardar los parámetros localmente. La máscara sigue en el PSD.')}}
const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
function status(s){$('status').textContent=s;errorText=s}
function log(s){$('log').textContent=(new Date().toLocaleTimeString()+' '+s+'\n'+$('log').textContent).slice(0,5000)}
function setBusy(v){busy=v;buttons()}
function buttons(){
 for(const b of document.querySelectorAll('[data-tool],#settings input,#settings select,#swatches button,#reset,#source,#sync,#edit,#history,#hideSource,#live,#diagnostic,#file,#exportSettings,#importSettings'))b.disabled=busy||connecting;
 $('apply').disabled=busy||connecting||!src;$('apply').textContent=editing?'Actualizar '+titles[tool].toLowerCase()+' (nueva versión)':actions[tool];
 $('restore').disabled=busy||connecting||(!previewRecord&&!lastApplied);$('canvasPreview').disabled=busy||connecting||!src||!embedded;
 $('savePNG').disabled=busy||!lastResult;$('savePSD').disabled=busy||!lastResult;
 $('cancel').hidden=!activeWorker;$('indicator').classList.toggle('on',!!src);$('file').hidden=embedded;
}
function options(){return normalize(byTool[tool])}
function renderControls(){
 const o=options();$('toolTitle').textContent=titles[tool];$('colorSettings').hidden=tool==='alpha';$('halfSettings').hidden=tool!=='halftone';$('alphaSettings').hidden=tool!=='alpha';$('colorLabel').textContent=tool==='color'?'Color que deseas eliminar':'Color de camiseta';
 for(const k of Object.keys(initial))if(k!=='tool'&&$(k))$(k).value=o[k];$('hex').value=o.fabric;$('cutoffRow').hidden=o.alphaMode==='strict';
 for(const k of ['pitch','density','strength','tolerance','angle','gamma','cutoff'])$(k+'Out').value=o[k]+(k==='pitch'?' px':k==='angle'?'°':['density','strength','tolerance'].includes(k)?'%':'');
 $('lpi').textContent=(o.dpi/o.pitch).toFixed(1)+' LPI de referencia';
 document.querySelectorAll('[data-tool]').forEach(b=>{b.classList.toggle('selected',b.dataset.tool===tool);b.setAttribute('aria-pressed',String(b.dataset.tool===tool))});
 document.querySelectorAll('#swatches button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.color===o.fabric)));
 $('editHint').textContent=editing?'Editando parámetros de '+editing.name+' · se conserva la versión anterior.':'Los resultados son capas con máscara rasterizada. Puedes editarlas en Photopea.';
 buttons();draw();
}
function draw(){
 const c=$('preview'),im=src&&(showOriginal?src.proxy:previewImage||src.proxy);$('empty').hidden=!!im;c.hidden=!im;
 c.parentElement.style.background=$('fabricView').checked?options().fabric:'';
 if(im){c.width=im.width;c.height=im.height;c.getContext('2d').putImageData(im,0,0)}
 $('original').classList.toggle('selected',showOriginal);$('effect').classList.toggle('selected',!showOriginal);
}
function changed(){
 revision++;clearTimeout(previewTimer);clearTimeout(liveTimer);previewWorker?.terminate();previewWorker=null;renderControls();
 if(!src)return;const rev=revision;previewTimer=setTimeout(()=>{const p=src.proxy,o=options(),scale=src.scale;const w=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});previewWorker=w;w.onmessage=e=>{if(rev!==revision)return;w.terminate();previewWorker=null;if(e.data.error){status(e.data.error);return}previewImage=new ImageData(new Uint8ClampedArray(e.data.data),e.data.w,e.data.h);draw()};w.onerror=()=>{w.terminate();if(previewWorker===w)previewWorker=null;status('No se pudo calcular la vista auxiliar.')};w.postMessage({kind:'preview',data:p.data,w:p.width,h:p.height,options:{...o,proxyPitch:o.pitch*scale},proxy:scale<1&&o.pitch*scale<1.75,selection:src.selection})},100);
 if(embedded&&$('live').checked&&src.width*src.height<=2000000&&!busy&&!connecting)liveTimer=setTimeout(()=>perform(true),700);
}
function history(state){const el=$('history'),old=el.value;el.replaceChildren(new Option('Nueva operación',''));for(const l of state?.layers||[])if(records[l.name])el.add(new Option(l.name,l.name));if([...el.options].some(o=>o.value===old))el.value=old;}
async function readBlob(blob,key,names,state,selectionBlob=null){
 const bmp=await createImageBitmap(blob);try{const width=bmp.width,height=bmp.height;if(key&&(key.w!==width||key.h!==height))throw Error('Las dimensiones del origen no coinciden.');
 const scale=Math.min(1,1100/Math.max(width,height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(width*scale));c.height=Math.max(1,Math.round(height*scale));const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(bmp,0,0,c.width,c.height);const proxy=ctx.getImageData(0,0,c.width,c.height);let any=false;for(let i=3;i<proxy.data.length;i+=4)if(proxy.data[i]){any=true;break}if(!any)throw Error('El origen capturado está vacío. Activa una capa con píxeles y actualiza el origen.');
 let selection=null;if(selectionBlob){const sb=await createImageBitmap(selectionBlob);try{if(sb.width!==width||sb.height!==height)throw Error('Selección de tamaño incorrecto.');ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(sb,0,0,c.width,c.height);const a=ctx.getImageData(0,0,c.width,c.height).data;selection=Uint8Array.from({length:c.width*c.height},(_,i)=>a[i*4+3]);if(!selection.some(x=>x>0))throw Error('La selección está vacía.');}finally{sb.close()}}src={blob,key,names,state,width,height,scale,proxy,selectionBlob,selection};previewImage=null;$('doc').textContent=(key?key.name:'Archivo local')+' · '+width+' × '+height+' px';$('origin').textContent=names?.join(' + ')||'Archivo local';$('detail').textContent='Vista auxiliar · '+(width*height/1e6).toFixed(1)+' MP · '+(scale<1?'aproximada':'resolución original');if(key?.dpi)byTool[tool].dpi=key.dpi;changed();
 }finally{bmp.close()}
}
function restoreStoreKey(key){return 'nerditos-v2-preview-'+key.source+'|'+key.name+'|'+key.w+'x'+key.h}
function savePreview(r){try{if(r)localStorage.setItem(restoreStoreKey(r.key),JSON.stringify(r));else if(doc)localStorage.removeItem(restoreStoreKey(doc.key))}catch{}}
function findPreview(key){try{return JSON.parse(localStorage.getItem(restoreStoreKey(key))||'null')}catch{return null}}
async function clearPreview(){
 if(!previewRecord)return;
 const r=previewRecord;if((await bridge.script(restorePreviewScript(r.key,r.name,r.originals))).value!==true)throw Error('No se confirmó la retirada de la vista previa.');previewRecord=null;try{localStorage.removeItem(restoreStoreKey(r.key))}catch{};log('Vista temporal retirada.');
}
async function sync({edit=null,manual=false}={}){
 if(!embedded||busy||connecting)return;connecting=true;buttons();clearTimeout(liveTimer);try{
 await clearPreview();let state=await readDocument(bridge);if(!state){src=null;doc=null;$('doc').textContent='Sin documento';$('origin').textContent='Abre un PSD o PNG en Photopea.';status('Esperando documento.');return;}
 if(isDiagnosticDocument(state)){src=null;doc=null;throw Error('Este es un PSD de diagnóstico de la versión anterior. Cierra esa pestaña sin guardar y vuelve a tu diseño.');}doc=state;const recovered=findPreview(state.key);if(recovered){previewRecord=recovered;await clearPreview();state=await readDocument(bridge,state.key);doc=state}
 const orphan=state.layers.find(l=>l.name.startsWith('NERDITOS | PREVIEW |'));if(orphan){src=null;throw Error('Hay una vista previa de otra sesión. Ocúltala y activa el origen manualmente antes de sincronizar.')}
 const selected=edit?!!edit.selection:$('source').value==='selection';const indices=edit?resolveSources(state,edit.names):sourceIndices(state,selected?'active':$('source').value);
 const names=indices.map(i=>state.layers[i].name);if(new Set(names).size!==names.length||names.some(n=>state.layers.filter(l=>l.name===n).length!==1))throw Error('Los nombres del origen están repetidos. Renombra las capas seleccionadas para poder identificarlas sin riesgo.');
 status('Leyendo origen…');let selectionBlob=null;if(selected){if(edit?.selectionKey){try{selectionBlob=await selectionSnapshot(edit.selectionKey)}catch(e){log('No se pudo recuperar selección: '+e.message)}}if(!selectionBlob)selectionBlob=await captureSelection(bridge,state);}const blob=await capture(bridge,state,indices);await readBlob(blob,state.key,names,state,selectionBlob);history(state);status(edit?(selected?'Parámetros recuperados. Región guardada o selección actual de Photopea.':'Parámetros recuperados. Ajusta y crea una nueva versión.'):'Documento vinculado. Elige una herramienta.');log('Origen: '+names.join(' + ')+' · '+state.key.w+'×'+state.key.h);
 }catch(e){src=null;previewImage=null;$('doc').textContent='Sin origen vinculado';status(e.message);log(e.message)}
 finally{connecting=false;buttons();draw()}
}
function task(msg){
 return new Promise((resolve,reject)=>{const w=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});activeWorker=w;buttons();$('progress').hidden=false;$('progress').value=0;const done=(e,v)=>{w.terminate();if(activeWorker===w)activeWorker=null;task.cancel=null;buttons();e?reject(e):resolve(v)};
 task.cancel=()=>done(Error('Cálculo cancelado.'));
 w.onmessage=e=>{const m=e.data;if(m.kind==='progress'){$('progress').value=m.pct;return}if(m.error)done(Error(m.error));else done(null,m)};w.onerror=e=>done(Error(e.message||'Error del motor de procesamiento.'));w.postMessage(msg)});
}

async function probe(original){
 const w=4,h=4,id=uid(),nameA='NERDITOS probe A '+id,nameB='NERDITOS probe B '+id,stage='NERDITOS probe MASK '+id;
 const rgb=new Uint8ClampedArray(w*h*4),mask=Uint8Array.from({length:w*h},(_,i)=>i%3===0?255:i%3===1?128:0);
 for(let i=0;i<w*h;i++){rgb[i*4]=220;rgb[i*4+1]=60;rgb[i*4+2]=90;rgb[i*4+3]=255}
 const make=(name,m)=>{const p=new MaskedPSD(w,h,name);p.push(rgb,m);return new Blob(p.finish(),{type:'image/vnd.adobe.photoshop'})};
 let a=null,b=null;try{
 status('Diagnóstico real de máscara: abriendo documento de prueba…');
 a=await openMaskedTest(bridge,original,make(nameB,new Uint8Array(w*h).fill(255)),w,h,nameB);
 b=await openMaskedTest(bridge,a,make(nameA,mask),w,h,nameA);
 const expect={w,h,...scan(stats(),mask)};
 const sb=await readDocument(bridge,b);const first=await task({kind:'verify',blob:await capture(bridge,sb,[0]),options:initial});matchStats(expect,first);log('Diagnóstico: PSD leído con alfa correcto.');
 if((await bridge.script(duplicateScript(a,b,nameA,stage))).value!==true)throw Error('Photopea no confirmó la duplicación de máscara.');
 const sa=await readDocument(bridge,a),idx=sa.layers.findIndex(l=>l.name===stage);if(idx<0)throw Error('No se encontró la máscara de diagnóstico.');
 const second=await task({kind:'verify',blob:await capture(bridge,sa,[idx]),options:initial});matchStats(expect,second);
 const exported=await capture(bridge,sa,null,'psd'),found=inspectLayerMasks(new Uint8Array(await exported.arrayBuffer())).find(l=>l.name===stage);
 if(!found?.hasMask)throw Error('Photopea transfirió píxeles, pero no conservó la máscara rasterizada.');
 log('Diagnóstico: alfa y canal de máscara conservados tras duplicar.');
 await groupAndVerify(bridge,a,stage,async(blob)=>matchStats(expect,await task({kind:'verify',blob,options:initial})));
 const grouped=await readDocument(bridge,a),gp=await capture(bridge,grouped,null,'psd');if(!inspectLayerMasks(new Uint8Array(await gp.arrayBuffer())).some(l=>l.name==='Resultado RGB + mascara'&&l.hasMask))throw Error('La máscara no se conservó dentro del grupo.');log('Diagnóstico: grupo editable y máscara comprobados.');
 if((await bridge.script(selectProbeScript(a))).value!==true)throw Error('No se pudo crear la selección de diagnóstico.');
 const groupDoc=await readDocument(bridge,a),selection=await captureSelection(bridge,groupDoc);
 const selExpected={w,h,...scan(stats(),Uint8Array.from({length:w*h},(_,i)=>i%4<2?255:0))};matchStats(selExpected,await task({kind:'verify',blob:selection,options:initial}));
 log('Diagnóstico: selección de píxeles comprobada.');
 }finally{let cleanupErrors=[];for(const tmp of [b,a]){if(tmp)try{await closeTest(bridge,original,tmp)}catch(e){cleanupErrors.push(e.message)}}if(cleanupErrors.length)throw Error('Diagnóstico: '+cleanupErrors.join(' / '));}
}

async function perform(isPreview=false){
 if(busy||connecting||!src)return;clearTimeout(liveTimer);setBusy(true);const s=src,o=options(),id=uid(),name=label(o,id),stage='NERDITOS | PENDING | '+id;let stageCreated=false;
 try{
  if(embedded)await clearPreview();
  let state=null;if(embedded){state=await readDocument(bridge,s.key);if(!state)throw Error('El documento ya no está abierto.');resolveSources(state,s.names);}
  status(isPreview?'Generando vista en lienzo…':'Generando PSD con máscara…');const result=await task({kind:'build',blob:s.blob,options:o,name,selectionBlob:s.selectionBlob});
  if(!isPreview){lastResult={...result,name};log('PSD '+(result.psd.size/1048576).toFixed(2)+' MB · '+result.opaque+' opacos / '+result.partial+' parciales');}
  if(!embedded){status('PSD editable y PNG preparados.');return}
  const verify=async(blob,phase)=>{status('Verificando '+phase+'…');const actual=await task({kind:'verify',blob,options:o});try{matchStats(result,actual)}catch(e){throw Error(phase+': '+e.message)}};
  let out=await insertMasked(bridge,{key:s.key,blob:result.psd,w:s.width,h:s.height,name,stage,verify,onPhase:status});stageCreated=true;if(!isPreview)out=await groupAndVerify(bridge,s.key,stage,verify);
  const current=out.layers.map(l=>l.name);if(!s.names.every(n=>current.filter(x=>x===n).length===1))throw Error('El origen cambió durante la operación.');
  const hideNames=isPreview||$('hideSource').checked?[...s.names]:[];if(editing&&!isPreview)hideNames.push(editing.name);
  if(isPreview){const pName='NERDITOS | PREVIEW | '+id,originals=out.layers.filter(l=>hideNames.includes(l.name));previewRecord={key:s.key,name:pName,originals};savePreview(previewRecord);
   if((await bridge.script(finishScript(out,stage,pName,hideNames))).value!==true)throw Error('No se confirmó la vista previa.');stageCreated=false;status('Vista temporal en el lienzo. Ver original la retira.');
  }else{
   if((await bridge.script(finishScript(out,stage,name,hideNames))).value!==true)throw Error('No se confirmó la aplicación.');stageCreated=false;
   const rec={name,names:s.names,options:o,key:s.key,selection:!!s.selectionBlob,created:Date.now(),previous:editing?.name||null};if(s.selectionBlob){try{rec.selectionKey=editing?.selectionKey||name;await selectionSnapshot(rec.selectionKey,s.selectionBlob)}catch(e){delete rec.selectionKey;log('Selección no guardada: '+e.message)}}records[name]=rec;persist();lastApplied={key:s.key,name,originals:out.layers.filter(l=>hideNames.includes(l.name))};editing=rec;doc=await readDocument(bridge,s.key);history(doc);$('history').value=name;renderControls();status('Máscara aplicada · '+(result.partial?'conserva '+result.partial.toLocaleString()+' píxeles semitransparentes':'alfa binario verificado')+'.');log('Aplicado '+name);
  }
 }catch(e){if(embedded){try{await bridge.script(removeNamedScript(s.key,stage));await bridge.script(removeNamedScript(s.key,stage+' GROUP'));if(previewRecord)await clearPreview()}catch(recovery){log('Recuperación: '+recovery.message)}}status((isPreview?'Vista no aplicada: ':'No se aplicó: ')+e.message+(lastResult?' · PSD y PNG disponibles.':''));log(errorText);$('live').checked=false}
 finally{setBusy(false);$('progress').hidden=true;buttons()}
}
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}
for(const [n,c] of presets){const b=document.createElement('button');b.style.background=c;b.dataset.color=c;b.title=n+' '+c;b.setAttribute('aria-label',n);b.onclick=()=>{byTool[tool].fabric=c;changed()};$('swatches').append(b)}
for(const k of Object.keys(initial))if(k!=='tool'&&$(k))$(k).oninput=()=>{byTool[tool][k]=typeof initial[k]==='number'?Number($(k).value):$(k).value;changed()};
$('hex').onchange=()=>{if(/^#[0-9a-f]{6}$/i.test($('hex').value)){byTool[tool].fabric=$('hex').value;changed()}else renderControls()};
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{if(busy)return;tool=b.dataset.tool;editing=null;$('history').value='';changed()});
$('reset').onclick=()=>{byTool[tool]={...initial,tool};changed()};$('original').onclick=()=>{showOriginal=true;draw()};$('effect').onclick=()=>{showOriginal=false;draw()};$('fabricView').onchange=draw;
$('preview').onclick=e=>{if(tool!=='color'||!src||busy)return;const c=$('preview'),r=c.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)*c.width/r.width),y=Math.floor((e.clientY-r.top)*c.height/r.height),i=(y*src.proxy.width+x)*4,p=src.proxy.data;if(i>=0&&i+3<p.length&&p[i+3]){byTool[tool].fabric='#'+[p[i],p[i+1],p[i+2]].map(v=>v.toString(16).padStart(2,'0')).join('');changed()}};
$('source').onchange=()=>{editing=null;$('history').value='';sync({manual:true})};$('sync').onclick=()=>{editing=null;$('history').value='';sync({manual:true})};
$('file').onchange=async()=>{if($('file').files[0])try{await readBlob($('file').files[0],null,null,null);status('Archivo listo.')}catch(e){status(e.message)}};
$('edit').onclick=()=>{const r=records[$('history').value];if(!r){editing=null;status('Selecciona una operación guardada.');return}editing=r;tool=r.options.tool;byTool[tool]=normalize(r.options);renderControls();if(r.selection)$('source').value='selection';sync({edit:r})};
$('exportSettings').onclick=()=>download(new Blob([JSON.stringify({version:1,operations:Object.values(records)},null,2)],{type:'application/json'}),'nerditos-ajustes.json');
$('importSettings').onclick=()=>$('settingsFile').click();
$('settingsFile').onchange=async()=>{try{const data=JSON.parse(await $('settingsFile').files[0].text());if(data.version!==1||!Array.isArray(data.operations))throw Error('Archivo de ajustes inválido.');for(const r of data.operations){if(typeof r.name!=='string'||!r.name.startsWith('NERDITOS | ')||!Array.isArray(r.names)||!r.names.every(n=>typeof n==='string'))continue;records[r.name]={...r,options:normalize(r.options)}}persist();history(doc);status('Ajustes importados. Selecciona una operación.')}catch(e){status(e.message)}finally{$('settingsFile').value=''}};
$('apply').onclick=()=>perform(false);$('canvasPreview').onclick=()=>perform(true);$('live').onchange=()=>{if($('live').checked&&src&&src.width*src.height>2000000){$('live').checked=false;status('Para diseños grandes usa Previsualizar en lienzo cuando estés listo.')}else changed()};
$('restore').onclick=async()=>{if(!embedded||busy)return;setBusy(true);try{$('live').checked=false;clearTimeout(liveTimer);if(previewRecord)await clearPreview();else if(lastApplied){const state=await readDocument(bridge,lastApplied.key),flags=state.layers.map(l=>l.name===lastApplied.name?false:lastApplied.originals.find(x=>x.name===l.name)?.visible??l.visible);if((await bridge.script(visibilityScript(state,flags))).value!==true)throw Error('No se restauró el original.');lastApplied=null}status('Original visible.')}catch(e){status(e.message)}finally{setBusy(false)}};
$('cancel').onclick=()=>task.cancel?.();$('savePSD').onclick=()=>{if(lastResult)download(lastResult.psd,lastResult.name.replaceAll('|','-')+'.psd')};$('savePNG').onclick=()=>{if(lastResult)download(lastResult.png,lastResult.name.replaceAll('|','-')+'.png')};
$('diagnostic').onclick=async()=>{if(!embedded){log('Modo independiente');return}setBusy(true);try{const s=await readDocument(bridge);log(JSON.stringify(s,null,2));if(s){await probe(s.key);status('Prueba real superada: alfa y máscara transferidos.')}else status('No hay documento abierto.')}catch(e){log(e.message);status(e.message)}finally{setBusy(false)}};
renderControls();if(embedded){setTimeout(()=>sync(),300);setInterval(async()=>{if(busy||connecting||previewRecord||document.hidden||bridge.pending||bridge.broken)return;connecting=true;let s;try{s=await readDocument(bridge)}catch(e){log(e.message)}finally{connecting=false}if(isDiagnosticDocument(s)){src=null;buttons();draw();$('doc').textContent='Documento de diagnóstico';return;}if(s&&!sameTarget(s.key,doc?.key)){editing=null;lastApplied=null;sync()}else if(!s&&doc){src=null;doc=null;buttons();draw();$('doc').textContent='Sin documento';}},2200);window.addEventListener('pagehide',()=>{if(previewRecord&&!bridge.pending&&!busy)bridge.script(restorePreviewScript(previewRecord.key,previewRecord.name,previewRecord.originals)).catch(()=>{})})}else{$('doc').textContent='Modo independiente';$('origin').textContent='Carga un PNG, JPEG o WebP para generar un PSD editable.';$('source').hidden=true;$('sync').hidden=true;$('live').parentElement.hidden=true;$('canvasPreview').hidden=true;$('edit').hidden=true;$('history').hidden=true;$('hideSource').parentElement.hidden=true;$('restore').hidden=true;status('Selecciona un archivo.');buttons()}
