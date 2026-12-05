import {parseDocument,sourceIndices,resolveSources,visibilityScript,finishScript,restorePreviewScript,claimScript,duplicateScript,readScript,groupStageScript,cleanupTransferScript,isDiagnosticDocument,checkTransferState,transferInventoryScript,isAuxiliaryDocument,blocksSource,prepareDestinationScript,selectionLayerScript,restoreActiveScript,removeNamedScript} from './adapter.mjs';
let checks=0;const check=x=>{if(!x)throw Error('Adapter check '+(checks+1));checks++};
const state={key:{name:'x',source:'s',w:10,h:20},layers:[{name:'Top',visible:true},{name:'Hidden',visible:false}],active:0};
check(sourceIndices(state,'active')[0]===0);check(String(sourceIndices(state,'visible'))==='0');check(String(resolveSources(state,['Hidden','Top']))==='1,0');
let bad=false;try{parseDocument(null)}catch{bad=true}check(bad);bad=false;try{resolveSources({...state,layers:[...state.layers,{name:'Top',visible:true}]},['Top'])}catch{bad=true}check(bad);
const orig={name:'Top',visible:true},hidden={name:'Hidden',visible:false},d={...state.key,width:10,height:20,layers:[orig,hidden],activeLayer:orig};const app={documents:[d],activeDocument:d};function info(d){return {name:d.name,source:d.source,w:d.width,h:d.height}}function same(d,k){const x=info(d);return x.name===k.name&&x.source===k.source&&x.w===k.w&&x.h===k.h}function find(k){const x=app.documents.filter(d=>same(d,k));if(x.length!==1)throw Error('ambiguous');return x[0]}function run(body){return new Function('app','info','same','find','ElementPlacement','SaveOptions','SolidColor','ColorBlendMode',body)(app,info,same,find,{PLACEATBEGINNING:0,INSIDE:1,PLACEBEFORE:2},{DONOTSAVECHANGES:0},function(){this.rgb={}}, {NORMAL:0})}
check(parseDocument(run(readScript())).active===0);
run(visibilityScript(state,[false,true]));check(!orig.visible&&hidden.visible);run(visibilityScript(state,[true,false]));check(orig.visible&&!hidden.visible);
const temp={name:'tmp',source:'t',width:10,height:20,layers:[]};const layer={name:'NERDITOS | Test | 1',visible:true,duplicate(target){const c={name:this.name,visible:true,mask:true,remove(){target.layers.splice(target.layers.indexOf(c),1)}};target.layers.unshift(c);return c}};temp.layers=[layer];app.documents.push(temp);app.activeDocument=temp;const tempKey=info(temp);
check(JSON.parse(run(claimScript([state.key],10,20,layer.name))).source==='t');run(duplicateScript(state.key,tempKey,layer.name,'pending'));check(d.layers[0].mask&&orig.visible);const after=parseDocument(run(readScript(state.key)));run(finishScript(after,'pending','preview',['Top']));check(d.layers[0].name==='preview'&&!orig.visible);run(restorePreviewScript(state.key,'preview',[{name:'Top',visible:true}]));check(d.layers.length===2&&orig.visible&&!hidden.visible);
console.log(checks+' adapter lifecycle checks passed');

// Native grouping model: move only the newly-created result, never the source.
const result={name:'pending',visible:true,move(g){d.layers.splice(d.layers.indexOf(this),1);g.layers.push(this)}};
d.layers.unshift(result);d.layerSets={add(){const g={name:'Group',visible:true,layers:[]};d.layers.unshift(g);return g}};
run(groupStageScript(state.key,'pending'));check(d.layers[0].name==='pending'&&d.layers[0].layers[0].name==='Resultado RGB + mascara');check(d.layers.includes(orig)&&orig.visible);
console.log(checks+' checks including group lifecycle');

const extra={name:'user.psd',source:'user',width:10,height:20,layers:[{name:'Other',visible:true}],close(){throw Error('User document must never close')}};
let closed=0;
temp.close=function(){closed++;app.documents.splice(app.documents.indexOf(this),1)};
app.documents.push(extra);
run(cleanupTransferScript(state.key,[state.key],10,20,layer.name,null));
check(closed===1&&app.documents.includes(d)&&app.documents.includes(extra)&&app.activeDocument===d);
run(cleanupTransferScript(state.key,[state.key],10,20,layer.name,null));check(closed===1);
const old={name:'old.psd',source:'old',width:10,height:20,layers:[{name:layer.name}],close(){throw Error('Pre-existing document must never close')}};
app.documents.push(old);run(cleanupTransferScript(state.key,[state.key,info(old)],10,20,layer.name,null));check(app.documents.includes(old));
check(isDiagnosticDocument({key:{w:4,h:4},layers:[{name:'NERDITOS probe A abc123'}]}));
check(!isDiagnosticDocument({key:{w:100,h:4},layers:[{name:'NERDITOS probe A abc123'}]}));
console.log(checks+' checks including temporary-tab ownership and cleanup');

const readOnlyBridge={async script(body,options){check(!body.includes('NERDITOS probe')&&!body.includes('/^'));check(options.timeoutMs===25000);return {value:JSON.stringify([{key:state.key,names:['Top']}])}}};check((await checkTransferState(readOnlyBridge,state.key)).length===1);
let blocked=false;try{await checkTransferState({async script(){return {value:JSON.stringify([{key:state.key,names:['Top']},{key:{name:'file.psd',source:'a',w:4,h:4},names:['NERDITOS probe A abc']},{key:{name:'file.psd',source:'b',w:10,h:20},names:['NERDITOS | Semitonos | abc123']}])}}},state.key)}catch(e){blocked=e.message.includes('2 PSD')}check(blocked);
check(JSON.parse(run(transferInventoryScript(state.key))).some(d=>d.key.source===state.key.source));
console.log(checks+' checks including old probe-tab guard');

const orphan={key:{name:'file.psd',w:100,h:200,source:'temp'},layers:[{name:'NERDITOS | Semitonos | abc123',visible:true}]};
check(isAuxiliaryDocument(orphan));check(blocksSource({},orphan));
check(!isAuxiliaryDocument({...orphan,layers:[{name:'Original'}]}));check(!isAuxiliaryDocument({...orphan,key:{...orphan.key,name:'mi-diseno.psd'}}));
console.log(checks+' checks including orphan PSD source protection');

const rootGroup=d.layers[0];d.activeLayer=rootGroup.layers[0];run(prepareDestinationScript(state.key));check(d.layers.includes(d.activeLayer));check(d.activeLayer===rootGroup);
d.activeLayer=rootGroup;run(prepareDestinationScript(state.key));check(d.activeLayer===rootGroup);
console.log(checks+' checks including root insertion target after grouped operation');

const destinationScript=prepareDestinationScript(state.key);check(!/\bbreak\b|\.layers\[i\]|root=null|if\(!root\)/.test(destinationScript));
const rootBefore=d.layers.slice();run(destinationScript);check(d.layers.every((l,i)=>l===rootBefore[i])&&orig.visible&&!hidden.visible);
app.activeDocument=extra;let wrongDoc=false;try{run(destinationScript)}catch(e){wrongDoc=e.message.includes('documento original')}check(wrongDoc);app.activeDocument=d;
console.log(checks+' checks including minimal destination selection and unchanged layer visibility');

// Reproduce the live failure: artLayers.add inserts inside the active group.
let fills=0,moves=0;d.activeLayer=rootGroup;
d.selection={bounds:[0,0,5,10],fill(color,mode,opacity){check(color.rgb.red===255&&opacity===100);fills++}};
d.artLayers={add(){const l={name:'Layer',visible:false,move(anchor,where){check(anchor===rootGroup&&where===2);rootGroup.layers.splice(rootGroup.layers.indexOf(l),1);d.layers.unshift(l);moves++},remove(){for(const arr of [rootGroup.layers,d.layers]){const i=arr.indexOf(l);if(i>=0)arr.splice(i,1)}}};rootGroup.layers.unshift(l);return l}};
const selectionState=parseDocument(run(readScript(state.key))),selectionName='NERDITOS | SELECTION | regression';
check(run(selectionLayerScript(selectionState,selectionName))===true);check(moves===1&&fills===1);check(d.layers[0].name===selectionName&&d.layers[0].visible&&rootGroup.layers.length===1);
run(removeNamedScript(state.key,selectionName));run(restoreActiveScript(selectionState));check(d.activeLayer===rootGroup&&d.layers.every((l,i)=>l.name===selectionState.layers[i].name&&l.visible===selectionState.layers[i].visible));
d.selection.fill=()=>{throw Error('fill failure')};let fillFailed=false;try{run(selectionLayerScript(selectionState,selectionName))}catch(e){fillFailed=e.message==='fill failure'}check(fillFailed);check(!d.layers.some(l=>l.name===selectionName)&&rootGroup.layers.length===1);run(restoreActiveScript(selectionState));
console.log(checks+' checks including nested selection layer placement, cleanup and failure recovery');

// Reopen: Photopea reports a new wrapper for the inner result, so === misses it.
const inner={name:'Resultado RGB + mascara',visible:true};
const applied={name:'NERDITOS | Semitonos | abc',visible:true,layers:[inner]};
const hiddenSource={name:'Background',visible:false};
d.layers=[applied,hiddenSource];app.activeDocument=d;
d.activeLayer={name:'Resultado RGB + mascara',visible:true};
check(parseDocument(run(readScript(state.key))).active===0);
d.activeLayer=inner;check(parseDocument(run(readScript(state.key))).active===0);
const again={name:'NERDITOS | Semitonos | def',visible:true,layers:[{name:'Resultado RGB + mascara',visible:true}]};
d.layers=[applied,again];d.activeLayer={name:'Resultado RGB + mascara',visible:true};
check(parseDocument(run(readScript(state.key))).active===-1);
again.visible=false;check(parseDocument(run(readScript(state.key))).active===0);
d.activeLayer=inner;again.visible=true;check(parseDocument(run(readScript(state.key))).active===0);
const deep={name:'Art',visible:true},mid={name:'Mid',visible:true,layers:[deep]},hiddenRoot={name:'Hidden',visible:false,layers:[mid]},unrelated={name:'Photo',visible:true};
d.layers=[hiddenRoot,unrelated];d.activeLayer={name:'Art',visible:true};
check(parseDocument(run(readScript(state.key))).active===-1);
const older={name:'NERDITOS | Semitonos | old',visible:false,layers:[{name:'Resultado RGB + mascara',visible:true}]};
const newer={name:'NERDITOS | Semitonos | new',visible:false,layers:[{name:'Resultado RGB + mascara',visible:true}]};
d.layers=[older,newer,unrelated];d.activeLayer={name:'Resultado RGB + mascara',visible:true};
check(parseDocument(run(readScript(state.key))).active===-1);
newer.visible=true;check(parseDocument(run(readScript(state.key))).active===1);
let unresolved=false;try{sourceIndices({...state,active:-1},'active')}catch(e){unresolved=e.message.includes('Actualizar origen')}check(unresolved);
console.log(checks+' checks including reopen after a grouped apply');
