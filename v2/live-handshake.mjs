// Subscribe before starting the frame; verify actual script round trip.
export const PHOTOPEA_ORIGIN='https://www.photopea.com';
export function waitForEditor({frame,events=window,origin=PHOTOPEA_ORIGIN,timeoutMs=120000,retryMs=6000,log=()=>{},clock=globalThis}){
 return new Promise((resolve,reject)=>{
  let timer,interval,finished=false,echo=false,sent=0,lastSent=-Infinity;
  const nonce='NERDITOS_CI_READY_'+Math.random().toString(36).slice(2);
  const finish=error=>{if(finished)return;finished=true;clock.clearTimeout(timer);clock.clearInterval(interval);events.removeEventListener('message',onMessage);frame.removeEventListener('load',onLoad);error?reject(error):resolve(frame.contentWindow)};
  const send=()=>{if(finished||echo||clock.Date.now()-lastSent<retryMs)return;lastSent=clock.Date.now();sent++;log('Handshake attempt '+sent);frame.contentWindow.postMessage('app.echoToOE('+JSON.stringify(nonce)+');',origin)};
  const onMessage=e=>{if(e.source!==frame.contentWindow||e.origin!==origin)return;if(e.data===nonce){echo=true;log('Photopea script echo confirmed');return}if(e.data==='done'){if(echo){log('Photopea handshake completed');finish()}else send()}};
  const onLoad=()=>{log('Editor frame load event');send()};
  events.addEventListener('message',onMessage);frame.addEventListener('load',onLoad);
  timer=clock.setTimeout(()=>finish(Error('Photopea readiness handshake timed out: '+sent+' attempts, script echo='+echo)),timeoutMs);
  interval=clock.setInterval(send,retryMs);
  frame.src=origin+'/#'+encodeURIComponent(JSON.stringify({environment:{intro:false,lang:'en',vmode:0}}));
 });
}
