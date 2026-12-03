import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const root=resolve('.');
const mime={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css'};
const server=createServer(async(req,res)=>{try{const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!p.startsWith(root+'/'))throw Error('Path');const data=await readFile(p);res.setHeader('Content-Type',mime[extname(p)]||'application/octet-stream');res.end(data)}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});const page=await browser.newPage({viewport:{width:360,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');
 assert.equal(await page.locator('#pickFile').isVisible(),true);assert.equal(await page.locator('#file').isHidden(),true);
 assert.equal(await page.locator('.sequence-panel h2').textContent(),'Secuencia de efectos');
 const chooser=page.waitForEvent('filechooser');await page.locator('#pickFile').click();await chooser;
 assert.equal(await page.locator('.source-panel').evaluate(el=>el.open),false);
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=160;c.height=120;const x=c.getContext('2d');x.fillStyle='#e43a55';x.fillRect(0,0,90,120);x.fillStyle='rgba(0,0,0,.5)';x.fillRect(90,0,70,120);return c.toDataURL('image/png').split(',')[1]});
 await page.locator('.source-panel summary').click();await page.locator('#file').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await page.waitForFunction(()=>!document.querySelector('#apply').disabled);await page.locator('.source-panel summary').click();
 await page.waitForFunction(()=>document.querySelector('#previewState').textContent==='Vista al día');
 assert.match(await page.locator('#lpi').textContent(),/1\.35 × 1\.02 cm/);assert.equal(await page.locator('#memoryNote').isHidden(),true);
 await page.locator('#dpi').evaluate(el=>{el.value='600';el.dispatchEvent(new Event('input',{bubbles:true}))});
 assert.match(await page.locator('#lpi').textContent(),/0\.68 × 0\.51 cm/);
 await page.locator('#dpi').evaluate(el=>{el.value='300';el.dispatchEvent(new Event('input',{bubbles:true}))});
 await page.setViewportSize({width:528,height:650});
 const before=await page.locator('.preview-panel').boundingBox();const actionBefore=await page.locator('#apply').boundingBox();
 assert.ok(before.y>=0&&before.y+before.height<650);assert.ok(actionBefore.y+actionBefore.height<=650);
 await page.locator('#workspaceScroll').evaluate(el=>el.scrollTop=el.scrollHeight);const after=await page.locator('.preview-panel').boundingBox();assert.equal(before.y,after.y);assert.equal((await page.locator('#apply').boundingBox()).y,actionBefore.y);assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),true);
 await page.locator('#workspaceScroll').evaluate(el=>el.scrollTop=0);
 await page.locator('#pitchNum').fill('12');await page.locator('#pitchNum').blur();
 await page.waitForFunction(()=>document.querySelector('#pitch').value==='12');
 await page.locator('#tasteName').fill('Mi trama');await page.locator('#saveTaste').click();
 await page.locator('#pitch').evaluate(el=>{el.value='8';el.dispatchEvent(new Event('input',{bubbles:true}))});
 await page.getByRole('button',{name:'Mi trama',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#pitch').value==='12'&&document.querySelector('#status').textContent.includes('Mi trama'));
 await page.getByRole('button',{name:'Fino',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#pitch').value==='4');
 await page.locator('#pitch').evaluate(el=>{for(let i=0;i<120;i++){el.value=String(3+i%45);el.dispatchEvent(new Event('input',{bubbles:true}))}});
 await page.waitForFunction(()=>document.querySelector('#previewState').textContent==='Vista al día');assert.equal(await page.locator('#pitch').isEnabled(),true);await page.setViewportSize({width:360,height:900});assert.equal(await page.locator('#expand').isEnabled(),true);
 await page.locator('#queueAdd').click();await page.locator('[data-tool="color"]').click();await page.locator('[data-tool="alpha"]').click();
 assert.equal(await page.locator('#queueList .step-row').count(),3);
 assert.ok(await page.locator('#queueList').getByRole('button',{name:'Subir paso'}).first().isDisabled());
 await page.locator('#queueList .step-row').nth(2).getByRole('button',{name:'Subir paso'}).click();
 await page.locator('#expand').click();await page.waitForFunction(()=>!document.querySelector('[data-view="confirm"]').disabled);
 assert.equal(await page.locator('#reviewDialog').evaluate(e=>e.open),true);
 await page.locator('[data-compare="result"]').click();await page.locator('[data-view="zoom"]').selectOption('2');
 await page.waitForFunction(()=>document.querySelector('[data-view="note"]').textContent.includes('Detalle real'));
 assert.equal(await page.locator('[data-view="canvas"]').evaluate(c=>c.width),160);
 await page.locator('[data-view="close"]').click();
 assert.equal(await page.locator('#reviewDialog').evaluate(e=>e.open),false);
 await page.locator('#queueClear').click();assert.equal(await page.locator('#queueList .step-row').count(),0);
 await page.locator('[data-tool="alpha"]').click();await page.locator('#apply').click();await page.waitForFunction(()=>!document.querySelector('[data-view="confirm"]').disabled);
 await page.locator('[data-view="confirm"]').click();await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('preparados'));
 assert.ok((await page.locator('#status').textContent()).includes('preparados'));assert.deepEqual(errors,[]);
 console.log('PASS: standalone UI, 360/528px, fixed preview and CTA, 120 slider changes, reorder, compare, detail and export');
 // A simulated parent editor exercises the actual iframe messaging bridge
 // without depending on Photopea availability. It deliberately counts all
 // document reads so idle polling regressions can be caught.
 const embeddedPage=await browser.newPage({viewport:{width:528,height:650}}),embeddedErrors=[];
 embeddedPage.on('pageerror',e=>embeddedErrors.push(e.message));
 // Serve both origins through Playwright interception. Avoid a public HTTPS
 // origin embedding loopback HTTP (Chromium local-network restrictions).
 const panel='https://nerditos-panel.test/index.html';
 await embeddedPage.route('https://nerditos-panel.test/**',async route=>{
  const path=resolve(root,'.'+new URL(route.request().url()).pathname);
  if(!path.startsWith(root+'/'))return route.fulfill({status:403,body:'invalid path'});
  try{await route.fulfill({contentType:mime[extname(path)]||'application/octet-stream',body:await readFile(path)})}catch{await route.fulfill({status:404,body:'not found'})}
 });
 await embeddedPage.route('https://www.photopea.com/**',route=>route.fulfill({contentType:'text/html',body:
  '<!doctype html><meta name="referrer" content="origin"><iframe id="panel" src="'+panel+'" style="position:fixed;inset:0;width:100%;height:100%;border:0"></iframe><script>'+
  'window.reads=0;window.transfers=0;window.messages=[];const fixture='+JSON.stringify(png)+';const info={key:{source:"mock",name:"Original.psd",w:160,h:120,dpi:300},layers:[{name:"Background",visible:true}],active:0};'+
  'window.addEventListener("message",e=>{if(e.source!==document.getElementById("panel").contentWindow||e.origin!=="https://nerditos-panel.test")return;if(typeof e.data!=="string"){window.transfers++;return}window.messages.push(e.data.slice(-300));const m=e.data.match(/NERDITOS_RPC:\\d+:/);if(!m)return;let value=true;if(e.data.includes("var active=-1")){window.reads++;value=JSON.stringify(info)}else if(e.data.includes("saveToOE")){const bytes=Uint8Array.from(atob(fixture),c=>c.charCodeAt(0));e.source.postMessage(bytes.buffer,e.origin)}e.source.postMessage(m[0]+JSON.stringify({ok:true,value}),e.origin);e.source.postMessage("done",e.origin)});</script>'}));
 embeddedPage.on('console',m=>{if(m.type()==='error')console.log('Mock editor console: '+m.text())});
 embeddedPage.on('requestfailed',r=>console.log('Mock request failed: '+r.url()+' '+r.failure()?.errorText));
 await embeddedPage.goto('https://www.photopea.com/');
 const frame=embeddedPage.frameLocator('#panel');
 try{await frame.locator('#previewState').filter({hasText:'Vista al día'}).waitFor({timeout:20000})}
 catch(e){console.log('Mock parent messages:',await embeddedPage.evaluate(()=>({reads:window.reads,messages:window.messages})));console.log('Mock panel status:',await frame.locator('#status').textContent({timeout:2000}).catch(()=>'(panel inaccessible)'));console.log('Mock errors:',embeddedErrors);throw e}
 const reads=await embeddedPage.evaluate(()=>window.reads);
 await frame.locator('#pitch').evaluate(async el=>{for(let i=0;i<45;i++){el.value=String(4+i%25);el.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,80))}});
 await frame.locator('#previewState').filter({hasText:'Vista al día'}).waitFor();
 assert.equal(await frame.locator('#pitch').isEnabled(),true);assert.equal(await frame.locator('#expand').isEnabled(),true);
 assert.equal(await embeddedPage.evaluate(()=>window.reads),reads);assert.equal(await embeddedPage.evaluate(()=>window.transfers),0);
 // Independent export must not read from or transfer to the editor.
 const dl=embeddedPage.waitForEvent('download');await frame.locator('#savePNG').click();const exported=await dl;assert.ok(exported.suggestedFilename().endsWith('.png'));await frame.locator('#status').filter({hasText:'PNG listo'}).waitFor();assert.equal(await embeddedPage.evaluate(()=>window.transfers),0);assert.equal(await embeddedPage.evaluate(()=>window.reads),reads);
 assert.deepEqual(embeddedErrors,[]);await embeddedPage.close();
 console.log('PASS: simulated embedded editor, sliders remain enabled across idle timer, no extra reads or PSD transfers');
}finally{await browser?.close();await new Promise(r=>server.close(r))}
