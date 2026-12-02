import {Bridge,readDocument,capture,insertMasked,groupAndVerify,selectProbeScript,captureSelection,finishScript,readTabInventory} from './adapter.mjs';
import {MaskedPSD,inspectLayerMasks} from './psd.mjs';
import {maskTile,stats,scan,matchStats} from './domain.mjs';
import {waitForEditor,PHOTOPEA_ORIGIN} from './live-handshake.mjs';
const origin=PHOTOPEA_ORIGIN,host=document.querySelector('iframe').contentWindow,logs=[];
function log(s){logs.push(s);console.log('[DTF live] '+s);document.querySelector('pre').textContent=logs.join('\n')}
async function pixels(blob){const b=await createImageBitmap(blob);const c=new OffscreenCanvas(b.width,b.height),ctx=c.getContext('2d');ctx.drawImage(b,0,0);const data=ctx.getImageData(0,0,b.width,b.height).data;const v={w:b.width,h:b.height,...scan(stats(),Uint8Array.from({length:b.width*b.height},(_,i)=>data[i*4+3]))};b.close();return v}
function make(data,mask,w,h,name){const p=new MaskedPSD(w,h,name);p.push(data,mask);return new Blob(p.finish(),{type:'image/vnd.adobe.photoshop'})}
try{
 const w=4,h=4,data=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++){data[i*4]=i%4===0?0:220;data[i*4+1]=i%4===0?0:60;data[i*4+2]=i%4===0?0:90;data[i*4+3]=i%3===0?128:255}
 const sourceMask=Uint8Array.from({length:w*h},(_,i)=>data[i*4+3]);
 const seed=new Uint8Array(await make(data,sourceMask,w,h,'NERDITOS Live Source').arrayBuffer());
 const uri='data:application/octet-stream;base64,'+btoa(String.fromCharCode(...seed));
 log('Starting Photopea with a small PSD fixture');
 await waitForEditor({frame:document.querySelector('iframe'),log,files:[uri]});
 const bridge=new Bridge(window,host,origin);
 const original=await readDocument(bridge);if(!original||original.key.w!==w||original.key.h!==h||!original.layers.some(l=>l.name==='NERDITOS Live Source'))throw Error('Seed PSD not loaded correctly');const key=original.key;
 matchStats({w,h,...scan(stats(),sourceMask)},await pixels(await capture(bridge,original,[0])));log('PASS: source PSD alpha');
 let previous='NERDITOS Live Source',maskCount=0;const baseline=await readTabInventory(bridge,key);
 for(const tool of ['halftone','alpha','color']){
  const name='NERDITOS Live '+tool,stage='PENDING '+tool,mask=maskTile(data,w,h,{tool,mode:'uniform',fabric:'#000000',tolerance:0,pitch:2,alphaMode:'strict'});
  const expected={w,h,...scan(stats(),mask)};if(!expected.opaque&&!expected.partial)throw Error('Test fixture produced no pixels');
  const verify=async b=>matchStats(expected,await pixels(b));
  await insertMasked(bridge,{key,blob:make(data,mask,w,h,name),w,h,name,stage,verify,onPhase:log});
  const grouped=await groupAndVerify(bridge,key,stage,verify);const bytes=await capture(bridge,grouped,null,'psd');
  const masks=inspectLayerMasks(new Uint8Array(await bytes.arrayBuffer())).filter(l=>l.name==='Resultado RGB + mascara'&&l.hasMask);if(masks.length!==++maskCount)throw Error('Missing new user mask for '+tool);
  if((await bridge.script(finishScript(grouped,stage,name,[previous]))).value!==true)throw Error('Commit failed for '+tool);previous=name;
  const after=await readTabInventory(bridge,key);if(after.length!==baseline.length)throw Error('Auxiliary PSD remained open after '+tool);
  log('PASS: '+tool+' mask transfer, group, commit and tab cleanup');
 }
 await bridge.script(selectProbeScript(key));const s=await readDocument(bridge,key);log('Capturing selection with operation group active');const sel=await captureSelection(bridge,s);const restored=await readDocument(bridge,key);if(JSON.stringify(restored.layers)!==JSON.stringify(s.layers)||restored.active!==s.active)throw Error('Selection capture did not restore original layers and active group');
 matchStats({w,h,...scan(stats(),Uint8Array.from({length:w*h},(_,i)=>i%4<2?255:0))},await pixels(sel));
 log('PASS: arbitrary selection capture');window.__liveResult={ok:true,logs};
}catch(e){log('FAIL: '+(e.message||String(e)));window.__liveResult={ok:false,logs,error:e.message||String(e)}}
