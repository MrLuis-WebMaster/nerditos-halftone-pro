import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const root=resolve('.');
const server=createServer(async(req,res)=>{try{const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!p.startsWith(root+'/'))throw Error('Path');const data=await readFile(p);res.setHeader('Content-Type',extname(p)==='.mjs'?'text/javascript':extname(p)==='.html'?'text/html':'application/octet-stream');res.end(data)}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{browser=await chromium.launch({headless:true,args:['--no-sandbox']});const page=await browser.newPage();page.on('console',m=>console.log('browser:',m.text()));page.on('pageerror',e=>console.error(e));await page.goto('http://127.0.0.1:'+server.address().port+'/v2/live-test.html');await page.waitForFunction(()=>window.__liveResult!==undefined,{},{timeout:240000});const r=await page.evaluate(()=>window.__liveResult);console.log(r.logs.join('\n'));if(!r.ok)throw Error(r.error)}finally{await browser?.close();await new Promise(r=>server.close(r))}
