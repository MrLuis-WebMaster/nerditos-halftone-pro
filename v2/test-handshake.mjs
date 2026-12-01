import assert from 'node:assert/strict';
import {waitForEditor,PHOTOPEA_ORIGIN} from './live-handshake.mjs';
function mock(){
 function target(){const handlers=new Map();return {addEventListener(k,f){handlers.set(k,f)},removeEventListener(k,f){if(handlers.get(k)===f)handlers.delete(k)},emit(k,e){handlers.get(k)?.(e)}}}
 const events=target(),frame=target(),messages=[];let timer,interval,now=0;
 const clock={Date:{now:()=>now},setTimeout(f){timer=f;return 1},setInterval(f){interval=f;return 2},clearTimeout(){timer=null},clearInterval(){interval=null}};
 const host={postMessage(msg,origin){messages.push({msg,origin})}};frame.contentWindow=host;
 const message=(data,origin=PHOTOPEA_ORIGIN,source=host)=>events.emit('message',{data,origin,source});
 return {events,frame,host,messages,message,clock,tick(){now+=6000;interval?.()},expire(){timer?.()}};
}
{
 const m=mock(),p=waitForEditor(m);assert.ok(m.frame.src.includes('/#'));m.message('done');assert.equal(m.messages.length,1);
 const nonce=JSON.parse(m.messages[0].msg.slice('app.echoToOE('.length,-2));let ready=false;p.then(()=>{ready=true});
 m.message(nonce,'https://example.test');m.message('done');await Promise.resolve();assert.equal(ready,false);
 m.message(nonce);await Promise.resolve();assert.equal(ready,false);m.message('done');assert.equal(await p,m.host);
}
{
 const m=mock(),p=waitForEditor(m);m.tick();m.tick();assert.equal(m.messages.length,2);m.expire();await assert.rejects(p,/handshake timed out/);
}
console.log('PASS: readiness listener, exact origin, echo + done, retries and timeout');
