import {createLatestPreview} from './preview-scheduler.mjs';
import {stepTitle,describeStep,sortedHistory,moveStep,mergeOperations,pruneOperations,applyFailureLead,idleLimit} from './pipeline.mjs';
import {createViewer} from './viewer-v222.mjs';
import {initial,normalize,presets,label,matchStats,sampleOpaqueColor,printCentimeters,decodedMegabytes,defaultTastes,parseTastes,sameTaste,readNumber} from './domain.mjs';
import {Bridge,sameTarget,readDocument,capture,sourceIndices,resolveSources,insertMasked,finishScript,removeNamedScript,restorePreviewScript,visibilityScript,captureSelection,groupAndVerify,blocksSource,checkTransferState,readTabInventory} from './adapter.mjs?rev=227';
const $=id=>document.getElementById(id),embedded=parent!==window,origin=(()=>{try{const o=new URL(document.referrer).origin;return ['https://www.photopea.com','https://photopea.com'].includes(o)?o:'https://www.photopea.com'}catch{return 'https://www.photopea.com'}})(),bridge=embedded?new Bridge(window,parent,origin,{timeoutMs:180000}):null;
const titles={halftone:'Semitonos',alpha:'Borrar semitransparencias',color:'Borrar color'},actions={halftone:'Aplicar semitonos',alpha:'Borrar semitransparencias',color:'Borrar color seleccionado'};
const byTool=Object.fromEntries(Object.keys(titles).map(t=>[t,{...initial,tool:t}]));let tool='halftone',src=null,doc=null,busy=false,activeWorker=null,liveTimer=null,revision=0,previewImage=null,showOriginal=false,previewRecord=null,lastResult=null,editing=null,lastApplied=null,sourceMode='active',errorText='',connecting=false;
function loadStore(){try{return JSON.parse(localStorage.getItem('nerditos-v2-operations')||'{}')||{}}catch{return {}}}
let prepared=null,exportRevision=-1,records=loadStore(),queue=[],queueEdit=-1,chosenSourceName=null,viewer=null,previewReadyRev=-1,previewError=false,sourceSerial=0,previewAckKey=-1,tastes=loadTastes();
const numberFields={pitch:[2,300,1],density:[0,200,1],strength:[0,100,1],tolerance:[0,100,1],angle:[0,180,1],gamma:[.25,3,.05]};
function loadTastes(){try{const raw=localStorage.getItem('nerditos-v2-tastes');return raw==null?defaultTastes():parseTastes(JSON.parse(raw))}catch{return defaultTastes()}}
function persistTastes(){try{localStorage.setItem('nerditos-v2-tastes',JSON.stringify(tastes))}catch{status('No se pudieron guardar los gustos en este navegador.',true)}}
const previewController=createLatestPreview({makeWorker:()=>new Worker(new URL('./worker-v227.mjs',import.meta.url),{type:'module'}),onResult:(m,rev)=>{if(m.kind==='need-source'){previewAckKey=-1;if(rev===revision&&src)sendPreview();return;}if(rev!==revision||!src||m.kind!=='preview')return;previewAckKey=sourceSerial;previewImage=new ImageData(new Uint8ClampedArray(m.data),m.w,m.h);previewReadyRev=rev;previewError=false;draw();viewer?.update()},onError:(e,rev)=>{previewAckKey=-1;if(rev!==revision)return;previewError=true;$('previewState').textContent=e.message;$('retryPreview').hidden=false;log(e.message);viewer?.update()},onState:pending=>{if(previewError)return;$('previewState').textContent=pending?'Actualizando…':src&&previewReadyRev===revision?'Vista al día':src?'Vista pendiente':'Sin diseño';$('retryPreview').hidden=true}});
function selectionDB(){return new Promise((resolve,reject)=>{const q=indexedDB.open('nerditos-dtf-v2',1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains('selections'))q.result.createObjectStore('selections')};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
async function selectionSnapshot(key,blob){
 const db=await selectionDB();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('selections',blob?'readwrite':'readonly'),store=tx.objectStore('selections'),r=blob?store.put(blob,key):store.get(key);tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('No se guardó la selección'))})}finally{db.close()}
}
function persist(){records=pruneOperations(records);try{localStorage.setItem('nerditos-v2-operations',JSON.stringify(records))}catch{status('No se pudieron guardar los parámetros localmente. La máscara sigue en el PSD.',true)}}
const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
function status(s,error=false){$('status').textContent=s;$('status').classList.toggle('is-error',!!error);errorText=s}
function cancelPreview(){previewAckKey=-1;previewController.cancel()}
function sendPreview(){if(!src){cancelPreview();return}const p=src.proxy,scale=src.scale,msg={kind:'preview',key:sourceSerial,w:p.width,h:p.height,steps:previewSteps(),scale,proxy:scale<1};if(previewAckKey!==sourceSerial){msg.data=p.data;if(src.selection)msg.selection=src.selection}previewController.request(msg,revision)}
function log(s){$('log').textContent=(new Date().toLocaleTimeString()+' '+s+'\n'+$('log').textContent).slice(0,5000)}
function setBusy(v){busy=v;if(v)cancelPreview();else if(src&&previewReadyRev!==revision&&!previewController.isPending()&&!previewError)changed(true);buttons()}
function buttons(){
 for(const b of document.querySelectorAll('[data-tool],#settings input,#settings select,#swatches button,#tastes button,#saveTaste,#reset,#source,#sync,#edit,#history,#hideSource,#diagnostic,#file,#exportSettings,#importSettings,#retryPreview,#queueAdd,#queueClear,#expand,#useResult,[data-queue],[data-history]'))b.disabled=busy||connecting||b.dataset.boundary==='1';
 $('apply').disabled=busy||connecting||!src;$('apply').textContent=queue.length?'Revisar secuencia ('+queue.length+')':'Revisar resultado';$('apply').title=src?'Abrir la revisión antes de modificar el PSD':embedded?'Vincula un diseño para poder revisarlo':'Carga una imagen para poder revisarla';$('expand').disabled=busy||connecting||!src;$('retryPreview').disabled=busy||connecting||!src;$('queueAdd').disabled=busy||connecting||queue.length>=12||!!editing;$('queueClear').disabled=busy||connecting;$('useResult').disabled=busy||connecting||!embedded||!$('history').value;$('edit').disabled=busy||connecting||!embedded||!$('history').value;$('hideSource').disabled=busy||connecting||queue.length>0;
 $('restore').disabled=busy||connecting||(!previewRecord&&!lastApplied);
 $('savePNG').disabled=connecting||(busy?!lastResult?.png:!src&&!lastResult?.png);$('savePSD').disabled=connecting||(busy?!lastResult?.psd:!src&&!lastResult?.psd);
 $('cancel').hidden=!activeWorker;$('indicator').classList.toggle('on',!!src);$('file').hidden=true;$('pickFile').hidden=embedded;$('pickFile').disabled=busy||connecting;
}
function options(){return normalize(byTool[tool])}

function previewSteps(){return queue.length?queue.map(normalize):[options()]}
function confirmLabel(){return queue.length?'Aplicar siguiente paso · '+stepTitle(queue[0]):editing?'Aplicar nueva versión':'Aplicar '+stepTitle(options()).toLowerCase()}
function actionButton(text,title,fn,disabled=false){const b=document.createElement('button');b.type='button';b.textContent=text;b.title=title;b.setAttribute('aria-label',title);b.dataset.queue='1';if(disabled)b.dataset.boundary='1';b.disabled=disabled||busy||connecting;b.onclick=fn;return b}
function selectStep(i){if(i<0||i>=queue.length)return;queueEdit=i;tool=queue[i].tool;byTool[tool]=normalize(queue[i]);editing=null;changed()}
function clearQueue(){queue=[];queueEdit=-1;changed()}
function addStep(t=tool){if(queue.length>=12)return status('Máximo 12 pasos pendientes.');editing=null;const o=normalize(byTool[t]);queue.push({...o});selectStep(queue.length-1);status('Paso preparado. Aún no se ha modificado el PSD.')}
function renderQueue(){
 const box=$('queueList');box.replaceChildren();$('queueCount').textContent=queue.length+' '+(queue.length===1?'paso':'pasos');$('queueClear').hidden=!queue.length;
 $('queueAdd').textContent=queue.length?'＋ Añadir otro paso de '+titles[tool].toLowerCase():'＋ Preparar una secuencia';
 $('queueHint').textContent=queue.length?'Elige otra herramienta para añadirla. Pulsa un paso para editarlo; puedes reordenarlos antes de aplicar.':'Combina herramientas y revisa el resultado antes de aplicar.';
 $('toolHint').textContent=queue.length?'En secuencia, elegir otra herramienta añade un paso.':'Elige una herramienta y ajusta sus parámetros.';
 $('reviewHint').textContent=queue.length?'El visor muestra todos los pasos pendientes. Se confirma uno a la vez, conservando una máscara por paso.':'Revisa el efecto antes de aplicarlo al PSD.';
 $('editingTag').textContent=queue.length?'Paso '+(queueEdit+1)+' de '+queue.length:editing?'Nueva versión':'Ajustes';
 queue.forEach((o,i)=>{const row=document.createElement('div');row.className='step-row'+(i===queueEdit?' active':'');const body=actionButton('','Editar paso '+(i+1),()=>selectStep(i));body.className='step-text';const title=document.createElement('strong'),sub=document.createElement('small');title.textContent=(i+1)+'. '+stepTitle(o);sub.textContent=describeStep(o);body.append(title,sub);const actions=document.createElement('div');actions.className='step-actions';
 const move=delta=>{const next=i+delta;if(next<0||next>=queue.length)return;queue=moveStep(queue,i,delta);selectStep(next)};
 actions.append(actionButton('↑','Subir paso',()=>move(-1),i===0),actionButton('↓','Bajar paso',()=>move(1),i===queue.length-1),actionButton('×','Quitar paso',()=>{queue.splice(i,1);if(queue.length)selectStep(Math.min(i,queue.length-1));else clearQueue()}));row.append(body,actions);box.append(row)});
}
function setSourceMode(mode,name=null){chosenSourceName=name;for(const o of $('source').options)if(o.value==='previous'||o.value==='operation')o.hidden=o.value!==mode;$('source').value=mode}
function advanceQueue(){if(queue.length){queue.shift();queueEdit=queue.length?0:-1;if(queue.length){tool=queue[0].tool;byTool[tool]=normalize(queue[0])}}editing=null}
async function useOperation(name){if(!name||busy||connecting)return;editing=null;setSourceMode('operation',name);await sync({fromName:name,manual:true})}

function largeFileNote(){if(!src||src.width*src.height<8e6)return '';const mp=src.width*src.height/1e6;return ' Archivo de '+(mp>=10?mp.toFixed(0):mp.toFixed(1))+' MP: la vista es miniatura y el cálculo final usa unos '+decodedMegabytes(src.width,src.height)+' MB.'}
function paintSourceFacts(){
 if(!src){$('memoryNote').hidden=true;return}
 const dpi=options().dpi,pixels=src.width*src.height,mp=pixels/1e6,big=pixels>=8e6,approx=src.scale<1&&previewSteps().some(s=>s.tool==='halftone'&&s.pitch*src.scale<1.75);
 $('doc').textContent=(src.key?src.key.name:'Archivo local')+' · '+src.width+' × '+src.height+' px';
 $('doc').title=src.width+' × '+src.height+' px a '+dpi+' DPI = '+printCentimeters(src.width,dpi)+' × '+printCentimeters(src.height,dpi)+' cm.';
 $('detail').textContent='Vista auxiliar · '+(mp>=10?mp.toFixed(0):mp>=1?mp.toFixed(1):mp.toFixed(2))+' MP · '+(src.scale<1?(approx?'miniatura aproximada':'miniatura'):'resolución original');
 $('detail').title=approx?'En la miniatura los puntos quedan por debajo de 2 px, así que ves cobertura. Ampliar a 100% o más calcula los puntos reales.':src.scale<1?'La miniatura no enseña cada punto. Ampliar calcula un recorte a resolución real.':'Resolución original.';
 $('memoryNote').hidden=!big;if(big)$('memoryNote').textContent='Unos '+decodedMegabytes(src.width,src.height)+' MB al decodificar. La miniatura no es el archivo final.';
}
function renderControls({light=false}={}){
 const o=options();$('toolTitle').textContent=titles[tool];$('toolDescription').textContent=tool==='halftone'?'Convierte tonos o transparencias en una trama de puntos. Los huecos dejan ver la camiseta.':tool==='alpha'?'Limpia las zonas semitransparentes para evitar restos de tinta. El modo por umbral permite conservar más detalle.':'Selecciona un color con los presets, el código HEX o pulsando sobre la vista previa. Los tonos coincidentes quedarán transparentes.';$('colorSettings').hidden=tool==='alpha';$('halfSettings').hidden=tool!=='halftone';$('alphaSettings').hidden=tool!=='alpha';$('colorLabel').textContent=tool==='color'?'Color que deseas eliminar':'Color de camiseta';
 for(const k of Object.keys(initial))if(k!=='tool'&&$(k)&&String($(k).value)!==String(o[k]))$(k).value=o[k];if($('hex').value!==o.fabric)$('hex').value=o.fabric;$('cutoffRow').hidden=o.alphaMode==='strict';
 for(const k of Object.keys(numberFields)){const el=$(k+'Num');if(el&&document.activeElement!==el&&String(el.value)!==String(o[k]))el.value=o[k]}
 if($('cutoffNum')&&document.activeElement!==$('cutoffNum')){const pct=String(Math.round(o.cutoff/255*100));if($('cutoffNum').value!==pct)$('cutoffNum').value=pct}
 $('lpi').textContent=src?(o.dpi/o.pitch).toFixed(1)+' LPI · '+printCentimeters(src.width,o.dpi)+' × '+printCentimeters(src.height,o.dpi)+' cm. Subir el DPI reduce ese tamaño.':(o.dpi/o.pitch).toFixed(1)+' LPI · el tamaño en cm aparece al cargar un archivo.';
 markTastes();
 paintSourceFacts();
 document.querySelectorAll('[data-tool]').forEach(b=>{b.classList.toggle('selected',b.dataset.tool===tool);b.setAttribute('aria-pressed',String(b.dataset.tool===tool))});
 $('preview').classList.toggle('eyedrop',tool==='color');$('preview').title=tool==='color'?'Clic en un píxel con tinta para tomar su color':'';
 document.querySelectorAll('#swatches button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.color===o.fabric)));
 $('editHint').textContent=editing?'Editando parámetros de '+editing.name+' · se conserva la versión anterior.':'Los resultados son capas con máscara rasterizada. Puedes editarlas en Photopea.';
 if(!light){renderQueue();renderTastes();buttons();}else if(queueEdit>=0){const row=$('queueList').children[queueEdit];if(row){row.querySelector('strong').textContent=(queueEdit+1)+'. '+stepTitle(o);row.querySelector('.step-text small').textContent=describeStep(o)}}
}
function renderTastes(){
 const box=$('tastes');if(!box)return;box.replaceChildren();
 for(const t of tastes){const row=document.createElement('div');row.className='taste-row';const b=document.createElement('button');b.type='button';b.dataset.taste=t.id;b.textContent=t.name;b.title=describeStep(t.options);b.onclick=()=>applyTaste(t);const x=document.createElement('button');x.type='button';x.textContent='×';x.title='Quitar '+t.name;x.setAttribute('aria-label','Quitar '+t.name);x.onclick=()=>removeTaste(t.id);row.append(b,x);box.append(row)}
 markTastes();
}
function markTastes(){const o=options();for(const b of $('tastes').querySelectorAll('[data-taste]')){const t=tastes.find(x=>x.id===b.dataset.taste);b.setAttribute('aria-pressed',String(!!t&&tool==='halftone'&&sameTaste(o,t.options)))}}
function applyTaste(t){if(busy||connecting)return;const dpi=byTool.halftone.dpi;tool='halftone';byTool.halftone=normalize({...t.options,tool:'halftone',dpi});editing=null;$('history').value='';changed();status('Gusto '+t.name+' en la vista. Revisa antes de aplicar.')}
function removeTaste(id){if(busy||connecting)return;const gone=tastes.find(t=>t.id===id);tastes=tastes.filter(t=>t.id!==id);persistTastes();renderTastes();status(gone?'Gusto '+gone.name+' quitado. Los demás siguen en este navegador.':'Gusto quitado.')}
function saveTaste(){
 const name=$('tasteName').value.trim().replace(/\s+/g,' ').slice(0,24);
 if(!name){status('Ponle un nombre al gusto.',true);return}
 if(tastes.length>=12){status('Máximo 12 gustos. Quita uno para guardar otro.',true);return}
 if(tastes.some(t=>t.name.toLowerCase()===name.toLowerCase())){status('Ya hay un gusto con ese nombre.',true);return}
 tastes.push({id:uid().replace(/[^a-z0-9]/gi,'').slice(0,16),name,options:normalize({...byTool.halftone,tool:'halftone'})});
 persistTastes();$('tasteName').value='';renderTastes();status('Gusto '+name+' guardado. Pulsa su botón para volver a usarlo.');
}
function commitTyped(key){
 const [a,b,step]=numberFields[key],n=readNumber($(key+'Num').value);
 if(n==null){status('Escribe un número.',true);renderControls({light:true});return}
 let v=Math.round(n/step)*step;v=Math.min(b,Math.max(a,v));v=step>=1?Math.round(v):Math.round(v*1000)/1000;
 byTool[tool][key]=v;changed(true);
}
function commitCutoff(){
 const n=readNumber($('cutoffNum').value);
 if(n==null){status('Escribe un porcentaje del 1 al 100.',true);renderControls({light:true});return}
 const pct=Math.min(100,Math.max(1,Math.round(n)));byTool[tool].cutoff=Math.min(255,Math.max(1,Math.round(pct/100*255)));changed(true);
}
let paintedImage=null;
function draw(){
 const c=$('preview'),im=src&&(showOriginal?src.proxy:previewImage||src.proxy);$('empty').hidden=!!im;c.hidden=!im;
 c.parentElement.style.background=$('fabricView').checked?options().fabric:'';
 if(im&&im!==paintedImage){if(c.width!==im.width)c.width=im.width;if(c.height!==im.height)c.height=im.height;c.getContext('2d').putImageData(im,0,0);paintedImage=im}if(!im)paintedImage=null;
 $('original').classList.toggle('selected',showOriginal);$('effect').classList.toggle('selected',!showOriginal);$('original').setAttribute('aria-pressed',String(showOriginal));$('effect').setAttribute('aria-pressed',String(!showOriginal));
}
function changed(light=false){
 if(queueEdit>=0&&queueEdit<queue.length)queue[queueEdit]=options();
 revision++;prepared=null;previewError=false;previewReadyRev=-1;showOriginal=false;renderControls({light});draw();
 if(!src){cancelPreview();return}
 sendPreview();viewer?.update();
}
function history(state){
 const el=$('history'),old=el.value;el.replaceChildren(new Option('Seleccionar operación',''));const list=sortedHistory(records,state?.layers||[]),box=$('operationList');box.replaceChildren();
 for(const r of list){el.add(new Option(stepTitle(r.options)+' · '+r.name.split(' | ').at(-1),r.name));const row=document.createElement('div');row.className='step-row';const b=actionButton('','Seleccionar '+stepTitle(r.options),()=>{el.value=r.name;buttons()});b.className='step-text';b.dataset.history='1';const title=document.createElement('strong'),small=document.createElement('small');title.textContent=stepTitle(r.options);small.textContent=describeStep(r.options)+(r.parent?' · encadenado':'');b.append(title,small);const use=actionButton('Usar','Usar resultado como origen',()=>useOperation(r.name));use.dataset.history='1';row.append(b,use);box.append(row)}
 if([...el.options].some(o=>o.value===old))el.value=old;
}
async function readBlob(blob,key,names,state,selectionBlob=null){
 const bmp=await createImageBitmap(blob);try{const width=bmp.width,height=bmp.height;if(key&&(key.w!==width||key.h!==height))throw Error('Las dimensiones del origen no coinciden.');
 const scale=Math.min(1,900/Math.max(width,height),Math.sqrt(460800/(width*height))),c=document.createElement('canvas');c.width=Math.max(1,Math.round(width*scale));c.height=Math.max(1,Math.round(height*scale));const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(bmp,0,0,c.width,c.height);const proxy=ctx.getImageData(0,0,c.width,c.height);let any=false;for(let i=3;i<proxy.data.length;i+=4)if(proxy.data[i]){any=true;break}if(!any)throw Error('El origen capturado está vacío. Activa una capa con píxeles y actualiza el origen.');
 let selection=null;if(selectionBlob){const sb=await createImageBitmap(selectionBlob);try{if(sb.width!==width||sb.height!==height)throw Error('Selección de tamaño incorrecto.');ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(sb,0,0,c.width,c.height);const a=ctx.getImageData(0,0,c.width,c.height).data;selection=Uint8Array.from({length:c.width*c.height},(_,i)=>a[i*4+3]);if(!selection.some(x=>x>0))throw Error('La selección está vacía.');}finally{sb.close()}}cancelPreview();sourceSerial++;src={blob,key,names,state,width,height,scale,proxy,selectionBlob,selection};previewImage=null;previewReadyRev=-1;$('origin').textContent=names?.join(' + ')||'Archivo local';if(width*height>=8e6)log('Archivo grande ('+(width*height/1e6).toFixed(1)+' MP, unos '+decodedMegabytes(width,height)+' MB decodificados). La miniatura es rápida; el PSD y el PNG se generan con cada píxel.');changed();
 }finally{bmp.close()}
}
function restoreStoreKey(key){return 'nerditos-v2-preview-'+key.source+'|'+key.name+'|'+key.w+'x'+key.h}
function savePreview(r){try{if(r)localStorage.setItem(restoreStoreKey(r.key),JSON.stringify(r));else if(doc)localStorage.removeItem(restoreStoreKey(doc.key))}catch{}}
function findPreview(key){try{return JSON.parse(localStorage.getItem(restoreStoreKey(key))||'null')}catch{return null}}
async function clearPreview(){
 if(!previewRecord)return;
 const r=previewRecord;if((await bridge.script(restorePreviewScript(r.key,r.name,r.originals))).value!==true)throw Error('No se confirmó la retirada de la vista previa.');previewRecord=null;try{localStorage.removeItem(restoreStoreKey(r.key))}catch{};log('Vista temporal retirada.');
}
async function sync({edit=null,manual=false,fromName=null}={}){
 if(!embedded||busy||connecting)return;if(bridge.pending){status('Photopea está respondiendo. Puedes seguir ajustando la vista previa.');return}connecting=true;buttons();clearTimeout(liveTimer);try{
 await clearPreview();let state=await readDocument(bridge);if(!state){src=null;doc=null;$('doc').textContent='Sin documento';$('origin').textContent='Abre un PSD o PNG en Photopea.';status('Esperando documento.');return;}
 if(blocksSource(bridge,state)){src=null;doc=null;throw Error('Este PSD es auxiliar, no es el diseño original. Ciérralo sin guardar si no lo modificaste y vuelve a tu diseño.');}doc=state;const recovered=findPreview(state.key);if(recovered){previewRecord=recovered;await clearPreview();state=await readDocument(bridge,state.key);doc=state}
 const orphan=state.layers.find(l=>l.name.startsWith('NERDITOS | PREVIEW |'));if(orphan){src=null;throw Error('Hay una vista previa de otra sesión. Ocúltala y activa el origen manualmente antes de sincronizar.')}
 const mode=$('source').value,custom=fromName||(['previous','operation'].includes(mode)?chosenSourceName:null);const selected=edit?!!edit.selection:mode==='selection';const indices=edit?resolveSources(state,edit.names):custom?resolveSources(state,[custom]):sourceIndices(state,selected?'active':mode);
 const names=indices.map(i=>state.layers[i].name);if(new Set(names).size!==names.length||names.some(n=>state.layers.filter(l=>l.name===n).length!==1))throw Error('Los nombres del origen están repetidos. Renombra las capas seleccionadas para poder identificarlas sin riesgo.');
 status('Leyendo origen…');let selectionBlob=custom&&src?.names?.length===1&&src.names[0]===custom?src.selectionBlob:null;if(selected){if(edit?.selectionKey){try{selectionBlob=await selectionSnapshot(edit.selectionKey)}catch(e){log('No se pudo recuperar selección: '+e.message)}}if(!selectionBlob)selectionBlob=await captureSelection(bridge,state);}const blob=await capture(bridge,state,indices);await readBlob(blob,state.key,names,state,selectionBlob);history(state);document.querySelector('.source-panel').open=false;status((edit?'Parámetros recuperados. La edición crea una nueva versión; los pasos posteriores no se recalculan.':custom?'Resultado elegido como origen. Puedes añadir otro efecto.':'Documento vinculado. Elige una herramienta.')+largeFileNote());log('Origen: '+names.join(' + ')+' · '+state.key.w+'×'+state.key.h);
 }catch(e){cancelPreview();src=null;previewImage=null;$('doc').textContent='Sin origen vinculado';status(e.message,true);log(e.message)}
 finally{connecting=false;buttons();draw()}
}
function task(msg,onArtifact=()=>{}){
 return new Promise((resolve,reject)=>{
  let w,settled=false,idle,hard,phase='inicio';
  const done=(e,v)=>{if(settled)return;settled=true;clearTimeout(idle);clearTimeout(hard);if(w){w.onmessage=null;w.onerror=null;w.onmessageerror=null;w.terminate()}if(activeWorker===w)activeWorker=null;task.cancel=null;e?reject(e):resolve(v);buttons()};
  const arm=()=>{clearTimeout(idle);idle=setTimeout(()=>done(Error('El cálculo dejó de responder en '+phase+'. Puedes reintentar o guardar los archivos disponibles.')),idleLimit(phase))};
  try{
   w=new Worker(new URL('./worker-v227.mjs',import.meta.url),{type:'module'});activeWorker=w;buttons();$('progress').hidden=false;$('progress').value=0;
   task.cancel=()=>done(Error('Cálculo cancelado.'));
   w.onmessage=e=>{try{const m=e.data;if(m.kind==='phase')phase=m.text;arm();if(m.kind==='phase'){status(m.text);$('progress').value=m.pct;log(m.text);return}if(m.kind==='progress'){$('progress').value=Math.min(99,m.pct);return}if(m.kind==='artifact'){onArtifact(m);return}if(m.error)done(Error(m.error));else if(m.kind==='built'||m.kind==='verified'){$('progress').value=100;done(null,m)}else done(Error('Respuesta inesperada del motor.'))}catch(e){done(e)}};
   w.onerror=e=>done(Error(e.message||'Error del motor de procesamiento.'));w.onmessageerror=()=>done(Error('No se pudo recibir el archivo generado.'));
   arm();hard=setTimeout(()=>done(Error('El cálculo superó el límite de 15 minutos.')),900000);w.postMessage(msg);
  }catch(e){done(e)}
 });
}
function cacheArtifact(m,name,rev){
 if(rev!==exportRevision){lastResult={name};exportRevision=rev}
 if(m.kind==='artifact'){lastResult[m.format]=m.blob;log(m.format.toUpperCase()+' listo · '+(m.blob.size/1048576).toFixed(1)+' MB')}
 else {for(const k of ['psd','png'])if(m[k])lastResult[k]=m[k];Object.assign(lastResult,{w:m.w,h:m.h,opaque:m.opaque,partial:m.partial,hash:m.hash})}
 buttons();
}
async function exportLocal(format){
 if(connecting)return;
 if(busy){if(lastResult?.[format])download(lastResult[format],lastResult.name.replaceAll('|','-')+'.'+format);return;}
 if(lastResult?.[format]&&(!src||exportRevision===revision)){download(lastResult[format],lastResult.name.replaceAll('|','-')+'.'+format);return}
 if(!src)return;
 const s=src,o=queue.length?normalize(queue[0]):options(),name=label(o,uid()),rev=revision;
 setBusy(true);try{
  status('Preparando '+format.toUpperCase()+' localmente…');
  const result=await task({kind:'build',format,blob:s.blob,options:o,name,selectionBlob:s.selectionBlob},m=>cacheArtifact(m,name,rev));
  cacheArtifact(result,name,rev);download(lastResult[format],lastResult.name.replaceAll('|','-')+'.'+format);status(format.toUpperCase()+' listo. No se modificó Photopea.');
 }catch(e){status(e.message,true);log(e.message)}
 finally{$('progress').hidden=true;setBusy(false)}
}

async function perform(isPreview=false){
 if(isPreview||busy||connecting||!src)return;if(embedded&&(bridge.pending||bridge.broken)){status('Photopea no está disponible. Puedes guardar PSD o PNG localmente.',true);return}clearTimeout(liveTimer);setBusy(true);const started=performance.now(),s=src,o=!isPreview&&queue.length?normalize(queue[0]):options(),id=prepared?.revision===revision?prepared.id:uid(),name=label(o,id),stage='NERDITOS | PENDING | '+id;let stageCreated=false,committed=false,transferStarted=false;const buildRevision=revision;
 try{
  let result,reused=false;if(prepared?.revision===buildRevision&&prepared.source===s){result=prepared.result;reused=true;status('Reutilizando archivos ya generados…');}else{prepared=null;status('Generando archivos localmente…');result=await task({kind:'build',blob:s.blob,options:o,name,selectionBlob:s.selectionBlob},m=>cacheArtifact(m,name,buildRevision));prepared={id,revision:buildRevision,source:s,result};}
  cacheArtifact(result,name,buildRevision);log((reused?'Reutilizado · ':'Listo en '+((performance.now()-started)/1000).toFixed(1)+' s · ')+'PSD '+(result.psd.size/1048576).toFixed(2)+' MB · '+result.opaque+' opacos / '+result.partial+' parciales');
  if(embedded){$('progress').removeAttribute('value');status('Archivos listos · verificando documento activo…');await clearPreview();const state=await readDocument(bridge,s.key);if(!state)throw Error('El documento ya no está abierto.');resolveSources(state,s.names);}
  if(!embedded){prepared=null;advanceQueue();await readBlob(result.png,null,null,null,s.selectionBlob);if(!queue.length){showOriginal=true;draw()}if(!queue.length)exportRevision=revision;status(queue.length?'Paso preparado. Revisa el siguiente efecto.':'PSD editable y PNG preparados. Puedes encadenar otro efecto.');return}
  const verify=async(blob,phase)=>{status('Verificando '+phase+'…');const actual=await task({kind:'verify',blob,options:o});try{matchStats(result,actual)}catch(e){throw Error(phase+': '+e.message)}};
  transferStarted=true;let out=await insertMasked(bridge,{key:s.key,blob:result.psd,w:s.width,h:s.height,name,stage,verify,onPhase:s=>{status(s);log(s);$('progress').removeAttribute('value')}});stageCreated=true;if(!isPreview){status('Organizando grupo editable…');$('progress').removeAttribute('value');out=await groupAndVerify(bridge,s.key,stage,verify);}
  const current=out.layers.map(l=>l.name);if(!s.names.every(n=>current.filter(x=>x===n).length===1))throw Error('El origen cambió durante la operación.');
  const hideNames=isPreview||queue.length||$('hideSource').checked?[...s.names]:[];if(editing&&!isPreview)hideNames.push(editing.name);
  if(isPreview){const pName='NERDITOS | PREVIEW | '+id,originals=out.layers.filter(l=>hideNames.includes(l.name));previewRecord={key:s.key,name:pName,originals};savePreview(previewRecord);
   if((await bridge.script(finishScript(out,stage,pName,hideNames))).value!==true)throw Error('No se confirmó la vista previa.');stageCreated=false;status('Vista temporal en el lienzo. Ver original la retira.');
  }else{
   status('Confirmando resultado en Photopea…');$('progress').removeAttribute('value');if((await bridge.script(finishScript(out,stage,name,hideNames))).value!==true)throw Error('No se confirmó la aplicación.');stageCreated=false;committed=true;prepared=null;
   const rec={name,names:s.names,options:o,key:s.key,selection:!!s.selectionBlob,created:Date.now(),parent:s.names.length===1&&records[s.names[0]]?s.names[0]:null,previous:editing?.name||null};if(s.selectionBlob){try{rec.selectionKey=editing?.selectionKey||name;await selectionSnapshot(rec.selectionKey,s.selectionBlob)}catch(e){delete rec.selectionKey;log('Selección no guardada: '+e.message)}}records[name]=rec;persist();lastApplied={key:s.key,name,originals:out.layers.filter(l=>hideNames.includes(l.name))};advanceQueue();setSourceMode('previous',name);doc=await readDocument(bridge,s.key);history(doc);$('history').value=name;try{await readBlob(result.png,s.key,[name],doc,s.selectionBlob)}catch(e){src=null;previewImage=null;throw Error('El efecto se aplicó; actualiza el origen antes de continuar. '+e.message)}if(!queue.length){showOriginal=true;draw()}renderControls();if(!queue.length){showOriginal=true;draw()}if(!queue.length)exportRevision=revision;status('Máscara aplicada · '+(result.partial?'conserva '+result.partial.toLocaleString()+' píxeles semitransparentes':'alfa binario verificado')+'. '+(queue.length?'Quedan '+queue.length+' pasos. Revisa y confirma el siguiente.':'Resultado listo como origen del siguiente efecto.'));log('Aplicado '+name);
  }
 }catch(e){if(committed){src=null;previewImage=null;status('Efecto aplicado. Actualiza el origen antes de continuar. '+e.message,true);log(e.message);}else{let confirmedRollback=false;if(embedded&&transferStarted&&!bridge.broken){try{await bridge.script(removeNamedScript(s.key,stage));await bridge.script(removeNamedScript(s.key,stage+' GROUP'));if(previewRecord)await clearPreview();confirmedRollback=true}catch(recovery){log('Recuperación: '+recovery.message)}}const files=lastResult?.psd&&lastResult?.png?' Puedes guardar el PSD o el PNG.':lastResult?.png?' Puedes guardar el PNG.':lastResult?.psd?' Puedes guardar el PSD.':'';status(applyFailureLead({preview:isPreview,transferred:embedded&&transferStarted,confirmedRollback})+e.message+files,true);log(errorText);}}
 finally{$('progress').hidden=true;setBusy(false);buttons()}
}
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}
for(const [n,c] of presets){const b=document.createElement('button');b.style.background=c;b.dataset.color=c;b.title=n+' '+c;b.setAttribute('aria-label',n);b.onclick=()=>{byTool[tool].fabric=c;changed()};$('swatches').append(b)}
for(const k of Object.keys(initial))if(k!=='tool'&&$(k))$(k).oninput=()=>{byTool[tool][k]=typeof initial[k]==='number'?Number($(k).value):$(k).value;changed(true)};
for(const k of Object.keys(numberFields))$(k+'Num').addEventListener('change',()=>commitTyped(k));
$('cutoffNum').addEventListener('change',commitCutoff);$('saveTaste').onclick=saveTaste;
$('hex').onchange=()=>{if(/^#[0-9a-f]{6}$/i.test($('hex').value)){byTool[tool].fabric=$('hex').value;changed()}else{renderControls();status('Usa un color HEX de 6 dígitos, como #171717.',true)}};
document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{if(busy||connecting)return;if(queue.length){if(b.dataset.tool!==tool)addStep(b.dataset.tool);return}tool=b.dataset.tool;editing=null;$('history').value='';changed()});
$('reset').onclick=()=>{byTool[tool]={...initial,tool};changed()};$('original').onclick=()=>{showOriginal=true;draw()};$('effect').onclick=()=>{showOriginal=false;draw()};$('fabricView').onchange=draw;
$('preview').onclick=e=>{if(tool!=='color'||!src||busy)return;const c=$('preview'),shown=showOriginal||!previewImage?src.proxy:previewImage,r=c.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)*c.width/Math.max(1,r.width)),y=Math.floor((e.clientY-r.top)*c.height/Math.max(1,r.height)),hex=sampleOpaqueColor(shown.data,shown.width,shown.height,x,y);if(!hex){status('Ese punto es transparente. Pulsa un píxel que todavía tenga tinta.',true);return}byTool[tool].fabric=hex;changed()};
$('source').onchange=()=>{editing=null;const mode=$('source').value;if(!['previous','operation'].includes(mode))chosenSourceName=null;$('history').value='';sync({manual:true})};$('sync').onclick=()=>{editing=null;sync({manual:true})};$('history').onchange=buttons;$('useResult').onclick=()=>useOperation($('history').value);$('queueAdd').onclick=()=>addStep();$('queueClear').onclick=clearQueue;
$('pickFile').onclick=e=>{e.preventDefault();e.stopPropagation();if(!busy&&!connecting)$('file').click()};
$('file').onchange=async()=>{if($('file').files[0])try{queue=[];queueEdit=-1;editing=null;await readBlob($('file').files[0],null,null,null);status('Archivo listo.'+largeFileNote())}catch(e){status(e.message)}};
$('edit').onclick=()=>{const r=records[$('history').value];if(!r){editing=null;status('Selecciona una operación guardada.');return}queue=[];queueEdit=-1;editing=r;tool=r.options.tool;byTool[tool]=normalize(r.options);renderControls();setSourceMode(r.selection?'selection':'active');sync({edit:r})};
$('exportSettings').onclick=()=>download(new Blob([JSON.stringify({version:1,operations:Object.values(records)},null,2)],{type:'application/json'}),'nerditos-ajustes.json');
$('importSettings').onclick=()=>$('settingsFile').click();
$('settingsFile').onchange=async()=>{try{const file=$('settingsFile').files[0];if(!file)return;const merged=mergeOperations(records,JSON.parse(await file.text()));if(!merged.imported)throw Error('El archivo no tiene operaciones válidas.');records=merged.records;persist();history(doc);status('Ajustes importados: '+merged.imported+(merged.skipped?' · '+merged.skipped+' incompletos se omitieron.':'')+'. Selecciona una operación.')}catch(e){status(e.message==='Unexpected end of JSON input'||e instanceof SyntaxError?'El archivo de ajustes no es JSON válido.':e.message,true)}finally{$('settingsFile').value=''}};
viewer=createViewer({dialog:$('reviewDialog'),getSource:()=>src,getResult:()=>previewReadyRev===revision?previewImage:null,getSteps:previewSteps,getFabric:()=>options().fabric,onConfirm:()=>perform(false),confirmLabel,onStatus:status});$('retryPreview').onclick=()=>changed();$('apply').onclick=()=>viewer.open();$('expand').onclick=()=>viewer.open();
$('restore').onclick=async()=>{if(!embedded||busy||connecting)return;if(bridge.pending){status('Photopea está respondiendo. Intenta de nuevo.');return}setBusy(true);try{;clearTimeout(liveTimer);if(previewRecord)await clearPreview();else if(lastApplied){const state=await readDocument(bridge,lastApplied.key),flags=state.layers.map(l=>l.name===lastApplied.name?false:lastApplied.originals.find(x=>x.name===l.name)?.visible??l.visible);if((await bridge.script(visibilityScript(state,flags))).value!==true)throw Error('No se restauró el original.');lastApplied=null}status('Original visible.')}catch(e){status(e.message)}finally{setBusy(false)}};
$('cancel').onclick=()=>task.cancel?.();$('savePSD').onclick=()=>exportLocal('psd');$('savePNG').onclick=()=>exportLocal('png');
$('diagnostic').onclick=async()=>{if(!embedded){log('Modo independiente');return}if(busy||connecting||bridge.pending){status('Photopea está respondiendo.');return}setBusy(true);try{const s=await readDocument(bridge);log(JSON.stringify(s,null,2));if(s){const tabs=await readTabInventory(bridge,s.key);log(JSON.stringify(tabs,null,2));status('Lectura confirmada · '+tabs.length+' documentos abiertos. No se crearon archivos.')}else status('No hay documento abierto.')}catch(e){log(e.message);status(e.message)}finally{setBusy(false)}};
renderControls();draw();if(embedded){setTimeout(()=>sync(),300);setInterval(async()=>{
 // Auto-discover only while no source is linked. Never lock sliders or swap
 // the source of a draft in response to a background document query.
 if(src||busy||connecting||previewRecord||viewer?.isOpen()||document.hidden||bridge.pending||bridge.broken)return;
 let s;try{s=await readDocument(bridge)}catch(e){log(e.message);return}
 if(src||busy||connecting)return;
 if(blocksSource(bridge,s)){doc=null;$('doc').textContent='PSD auxiliar';status('Vuelve a tu diseño original. No se procesará este archivo auxiliar.');return}
 if(s){editing=null;lastApplied=null;queue=[];queueEdit=-1;setSourceMode('active');sync()}
 },2500);window.addEventListener('pagehide',()=>{cancelPreview();if(previewRecord&&!bridge.pending&&!busy)bridge.script(restorePreviewScript(previewRecord.key,previewRecord.name,previewRecord.originals)).catch(()=>{})})}else{$('doc').textContent='Modo independiente';$('origin').textContent='Carga un PNG, JPEG o WebP para generar un PSD editable.';$('source').hidden=true;$('sync').hidden=true;$('edit').hidden=true;$('history').hidden=true;$('useResult').hidden=true;$('hideSource').parentElement.hidden=true;$('restore').hidden=true;status('Pulsa Cargar para elegir una imagen.');buttons()}
