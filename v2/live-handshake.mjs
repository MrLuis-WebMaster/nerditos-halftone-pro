// Photopea documents "done" as the ready signal. Never send commands before it.
export const PHOTOPEA_ORIGIN='https://www.photopea.com';
export function waitForEditor({frame,events=window,origin=PHOTOPEA_ORIGIN,timeoutMs=90000,log=()=>{},clock=globalThis,files=[]}){
 return new Promise((resolve,reject)=>{
  let timer,finished=false,phase='loading';
  const nonce='NERDITOS_CI_READY_'+Math.random().toString(36).slice(2);
  const finish=error=>{if(finished)return;finished=true;clock.clearTimeout(timer);events.removeEventListener('message',onMessage);frame.removeEventListener('load',onLoad);error?reject(error):resolve(frame.contentWindow)};
  function onMessage(e){
   if(finished||e.source!==frame.contentWindow||e.origin!==origin)return;
   if(e.data==='done'&&phase==='loading'){
    phase='echo';log('Editor ready (done); sending script echo');
    try{frame.contentWindow.postMessage('app.echoToOE('+JSON.stringify(nonce)+');',origin)}catch(e){finish(e)}return;
   }
   if(e.data===nonce&&phase==='echo'){phase='echoed';log('Script echo received');return}
   if(e.data==='done'&&phase==='echoed'){log('Photopea handshake completed');finish()}
  }
  const onLoad=()=>log('Editor frame loaded; awaiting documented ready signal');
  events.addEventListener('message',onMessage);frame.addEventListener('load',onLoad);
  timer=clock.setTimeout(()=>finish(Error('Photopea readiness handshake timed out; phase='+phase)),timeoutMs);
  // Use standard defaults and seed a document in the live integration test.
  const config=files.length?{files}:{};
  frame.src=origin+'/#'+encodeURIComponent(JSON.stringify(config));
 });
}
