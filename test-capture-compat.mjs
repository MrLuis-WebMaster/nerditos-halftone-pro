import {Bridge,PREVIEW,prepareCaptureScript,restoreCaptureScript,captureWithState} from './photopea-v161.mjs';

let count=0;const assert=x=>{if(!x)throw Error('regression '+count);count++};
const key={name:'d',source:'s',w:1,h:1},state=v=>JSON.stringify(key)+'\n'+JSON.stringify(v),normal=[{name:'Background',visible:true}],withPreview=[...normal,{name:PREVIEW,visible:true}];
let calls=[];const ok={async script(body){calls.push(body);if(calls.length===1)return {value:state(normal)};if(calls.length===2)return {bytes:new ArrayBuffer(1)};throw Error('Unexpected change to normal layers')}};
const image=await captureWithState(ok);assert(image.value.w===1&&calls.length===2);
let failed=false;calls=[];try{await captureWithState({async script(body){calls.push(body);return {value:null}}})}catch(e){failed=true;assert(!e.message.includes("reading 'key'"))}assert(failed&&calls.length===1);
let seq=0;try{await captureWithState({async script(){seq++;if(seq===1)return {value:state(withPreview)};if(seq===2)return {value:true};if(seq===3)throw Error('export failed');if(seq===4)return {value:true};throw Error('unexpected')}})}catch(e){assert(e.message==='export failed'&&seq===4)}
const bridge=Object.create(Bridge.prototype);bridge.script=Bridge.prototype.script;bridge.seq=0;bridge.call=async (script,marker)=>[marker+JSON.stringify({ok:true,value:state(normal)})];const legacy=await bridge.script(prepareCaptureScript());assert(legacy.value.key.name==='d'&&legacy.value.unchanged===true);
bridge.call=async (script,marker)=>[marker+JSON.stringify({ok:true,value:null})];failed=false;try{await bridge.script(prepareCaptureScript())}catch(e){failed=true;assert(!e.message.includes("reading 'key'"))}assert(failed);
failed=false;try{restoreCaptureScript(null)}catch(e){failed=true;assert(!e.message.includes("reading 'key'"))}assert(failed);
console.log(count+' capture compatibility checks passed');