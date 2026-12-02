import assert from 'node:assert/strict';
import {waitForEditor,PHOTOPEA_ORIGIN} from './live-handshake.mjs';
function mock(){
 function target(){const handlers=new Map();return {addEventListener(k,f){handlers.set(k,f)},removeEventListener(k,f){if(handlers.get(k)===f)handlers.delete(k)},emit(k,e){handlers.get(k)?.(e)}}}
 const events=target(),frame=target(),messages=[];let timer;
 const clock={setTimeout(f){timer=f;return 1},clearTimeout(){timer=null}};
 const host={postMessage(msg,origin){messages.push({msg,origin})}};frame.contentWindow=host;
 const message=(data,origin=PHOTOPEA_ORIGIN,source=host)=>events.emit('message',{data,origin,source});
 return {events,frame,host,messages,message,clock,expire(){timer?.()}};
}
{
 const m=mock(),p=waitForEditor({...m,files:['data:image/png;base64,AAAA']});
 assert.deepEqual(JSON.parse(decodeURIComponent(m.frame.src.split('#')[1])),{files:['data:image/png;base64,AAAA']});
 m.frame.emit('load',{});m.message('done','https://example.test');m.message('done',PHOTOPEA_ORIGIN,{});assert.equal(m.messages.length,0);
 m.message('done');assert.equal(m.messages.length,1);
 const nonce=JSON.parse(m.messages[0].msg.slice('app.echoToOE('.length,-2));let ready=false;p.then(()=>{ready=true});
 m.message('done');m.message(nonce,'https://example.test');await Promise.resolve();assert.equal(ready,false);assert.equal(m.messages.length,1);
 m.message(nonce);await Promise.resolve();assert.equal(ready,false);m.message('done');assert.equal(await p,m.host);m.message('done');assert.equal(m.messages.length,1);
}
{
 const m=mock(),p=waitForEditor(m);m.expire();await assert.rejects(p,/phase=loading/);assert.equal(m.messages.length,0);
}
{
 const m=mock(),p=waitForEditor(m);m.message('done');m.expire();await assert.rejects(p,/phase=echo/);assert.equal(m.messages.length,1);
}
console.log('PASS: no premature scripts, ready/echo/done, source/origin validation, seeded configuration and timeouts');
