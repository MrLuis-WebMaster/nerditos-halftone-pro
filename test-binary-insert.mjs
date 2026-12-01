import {insertBinary,binaryInventoryScript,claimBinaryScript,copyBinaryScript,closeBinaryScript,parseInventory,STAGE,wrap} from './photopea-v161.mjs';
let checks=0;function check(x){if(!x)throw Error('binary test '+(checks+1));checks++}
const original={name:'Design',source:'local,1,Design',width:100,height:120,layers:[{name:'Background',visible:true}]};
original.activeLayer=original.layers[0];
let clipboard=null,reply,closed=0;
function makeTemp(){const src={name:'file.psd',source:'local,2,file.psd',width:100,height:120,layers:[{name:'Background',bounds:[13,20,85,110],visible:true}],selection:{selectAll(){},copy(){clipboard=src.layers[0].bounds.slice()}},close(){closed++;app.documents.splice(app.documents.indexOf(src),1)}};return src}
original.paste=function(){if(!clipboard)throw Error('no pixels');const layer={name:'Layer 1',visible:true,bounds:clipboard.map((v,i)=>v+(i%2?3:4)),translate(x,y){this.bounds=this.bounds.map((v,i)=>v+(i%2?y:x))}};this.layers.unshift(layer);this.activeLayer=layer;return layer};
const app={documents:[original],activeDocument:original,echoToOE(s){reply=JSON.parse(s.slice(13))}},SaveOptions={DONOTSAVECHANGES:0};
const target={name:original.name,source:original.source,w:100,h:120};
function command(script){reply=null;new Function('app','SaveOptions',wrap(script))(app,SaveOptions);if(!reply?.ok)throw Error(reply?.error||'no reply');return reply.value}
const bridge={async script(body){return {value:command(body)}},async call(bytes){check(bytes instanceof ArrayBuffer);const d=makeTemp();app.documents.push(d);app.activeDocument=d}};
check(parseInventory(command(binaryInventoryScript(target))).length===1);
check(command(claimBinaryScript([target],100,120))==='WAIT');
await insertBinary(bridge,{arrayBuffer:async()=>new ArrayBuffer(4)},target,100,120);
check(app.documents.length===1&&closed===1&&app.activeDocument===original);
check(original.layers.length===2&&original.layers[0].name===STAGE);
check(original.layers[0].bounds.join(',')==='13,20,85,110');
check(original.layers[1].visible);
original.layers.shift();original.activeLayer=original.layers[0];
const priorPaste=original.paste;original.paste=function(){throw Error('paste failed')};
let error;try{await insertBinary(bridge,{arrayBuffer:async()=>new ArrayBuffer(4)},target,100,120)}catch(e){error=e}
check(error?.message==='paste failed');check(app.documents.length===1&&closed===2);check(original.layers.length===1&&original.layers[0].visible);
original.paste=priorPaste;
const unrelated={name:'other',source:'local,99,other',width:100,height:120,layers:[]};app.documents.push(unrelated);
let rejected=false;try{command(claimBinaryScript([target],100,120))}catch{rejected=true}check(rejected);check(app.documents.includes(unrelated));
console.log(checks+' binary insertion model checks passed');
