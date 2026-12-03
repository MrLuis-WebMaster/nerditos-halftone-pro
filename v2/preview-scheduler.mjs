// One worker, one running request, one replaceable pending request.
export function createLatestPreview({makeWorker,onResult,onError,onState=()=>{},delay=70,timeout=12000,clock=globalThis}){
 let worker=null,running=null,next=null,delayTimer=null,watchdog=null,serial=0,disposed=false;
 function state(){onState(!!(running||next||delayTimer!==null))}
 function clearDelay(){if(delayTimer!==null)clock.clearTimeout(delayTimer);delayTimer=null}
 function clearWatchdog(){if(watchdog!==null)clock.clearTimeout(watchdog);watchdog=null}
 function retire(){clearWatchdog();if(worker){worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;worker.terminate();worker=null}}
 function schedule(){if(disposed||running||!next)return;clearDelay();delayTimer=clock.setTimeout(()=>{delayTimer=null;pump()},delay)}
 function complete(err,data){
  const job=running;if(!job)return;running=null;clearWatchdog();
  if(err)retire();
  try{if(job.id===serial){if(err)onError(err,job.rev);else onResult(data,job.rev)}}finally{if(next)schedule();state()}
 }
 function pump(){
  if(disposed||running||!next){state();return}const job=next;next=null;running=job;
  try{
   if(!worker){worker=makeWorker();worker.onmessage=e=>{if(e.data?.error)complete(Error(e.data.error));else complete(null,e.data)};worker.onerror=e=>complete(Error(e.message||'No se pudo calcular la vista previa.'));worker.onmessageerror=()=>complete(Error('No se pudo leer la vista previa.'));}
   watchdog=clock.setTimeout(()=>complete(Error('La vista previa tardó demasiado. Puedes reintentar.')),timeout);
   worker.postMessage(job.message);
  }catch(e){complete(e)}
  state();
 }
 return {
  request(message,rev){if(disposed)return;next={message,rev,id:++serial};if(!running)schedule();state()},
  cancel(){serial++;next=null;running=null;clearDelay();retire();state()},
  dispose(){this.cancel();disposed=true},
  isPending:()=>!!(running||next||delayTimer!==null)
 };
}
// Keep the source pixels in the preview worker. Slider moves send parameters only.
export function previewCacheUpdate(cache,message){
 const w=message.w|0,h=message.h|0;
 if(message.data){
  const data=message.data instanceof Uint8ClampedArray?message.data:new Uint8ClampedArray(message.data);
  if(data.length!==w*h*4)return {cache,miss:false,error:'Vista previa de tamaño incorrecto.'};
  let selection=null;
  if(message.selection){selection=message.selection instanceof Uint8Array?message.selection:new Uint8Array(message.selection);if(selection.length!==w*h)return {cache,miss:false,error:'Selección de la vista inválida.'};}
  return {cache:{key:message.key,w,h,data,selection},miss:false,error:null};
 }
 if(!cache||cache.key!==message.key||cache.w!==w||cache.h!==h)return {cache,miss:true,error:null};
 return {cache,miss:false,error:null};
}
