import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const root=resolve('.'),dir=resolve('test-results/live'),diagnostics=[];
function record(s){console.log(s);diagnostics.push(s)}
const server=createServer(async(req,res)=>{try{const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!p.startsWith(root+'/'))throw Error('Path');const data=await readFile(p);res.setHeader('Content-Type',extname(p)==='.mjs'?'text/javascript':extname(p)==='.html'?'text/html':'application/octet-stream');res.end(data)}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser,page,deadline,failEditor;
await mkdir(dir,{recursive:true});
try{
 browser=await chromium.launch({headless:process.env.HEADED!=='1',args:['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 page=await browser.newPage({viewport:{width:1440,height:1000}});
 page.on('console',m=>record('browser '+m.type()+': '+m.text()));
 const editorCrash=new Promise((_,reject)=>{failEditor=reject});editorCrash.catch(()=>{});
 page.on('pageerror',e=>{record('pageerror: '+(e.stack||e.message));if(/reading 'q1'/.test(e.message))failEditor(Error('Photopea editor crashed: '+e.message))});
 page.on('requestfailed',r=>record('request failed: '+r.url()+' '+r.failure()?.errorText));
 page.on('response',r=>{if(r.status()>=400||r.request().isNavigationRequest())record('HTTP '+r.status()+' '+r.url())});
 page.on('framenavigated',f=>record('frame: '+f.url()));
 await page.goto('http://127.0.0.1:'+server.address().port+'/v2/live-test.html',{waitUntil:'domcontentloaded'});
 await Promise.race([editorCrash,page.waitForFunction(()=>window.__liveResult!==undefined,{},{polling:250,timeout:240000}),new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error('Live editor exceeded wall-clock deadline; see the last [DTF live] step')),245000)})]);
 const r=await page.evaluate(()=>window.__liveResult);record(r.logs.join('\n'));if(!r.ok)throw Error(r.error);
}catch(e){
 record('FAIL: '+e.message);
 if(page){await page.screenshot({path:dir+'/failure.png',timeout:10000}).catch(()=>{});await writeFile(dir+'/page.html',await page.content().catch(()=>''));for(const frame of page.frames().filter(f=>f.url().startsWith('https://www.photopea.com/'))){await writeFile(dir+'/editor.txt',await frame.locator('body').innerText({timeout:5000}).catch(e=>e.message));}}
 throw e;
}finally{clearTimeout(deadline);await writeFile(dir+'/diagnostics.log',diagnostics.join('\n'));await browser?.close();await new Promise(r=>server.close(r))}
