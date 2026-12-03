import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
for(const path of ['v2/app.mjs','v2/app-v212.mjs','v2/app-v220.mjs','v2/app-v221.mjs','v2/app-v222.mjs','v2/app-v223.mjs','v2/app-v224.mjs','v2/app-v225.mjs','v2/app-v226.mjs','v2/app-v227.mjs']){
 const app=await readFile(new URL('../'+path,import.meta.url),'utf8');
 assert.ok(!/\bprobe\s*\(|openMaskedTest|selectProbeScript|bridge\.call\(/.test(app));
 assert.ok(!/setTimeout\(\(\)=>perform\(true\)/.test(app));
 assert.equal((app.match(/await insertMasked\(/g)||[]).length,1);
}
for(const path of ['index.html','panel-v16.html','panel-v161.html']){
 const html=await readFile(new URL('../'+path,import.meta.url),'utf8');
 assert.ok(html.includes('app-v227.mjs'));assert.ok(!html.includes('id="live"'));assert.ok(html.includes('id="reviewDialog"'));assert.ok(html.includes('id="queueList"'));assert.ok(!html.includes('id="canvasPreview"'));
}
console.log('PASS: all plugin entrypoints, no diagnostic PSDs, no automatic transfers');

const current=await readFile(new URL('./app-v227.mjs',import.meta.url),'utf8');assert.ok(!/perform\(true\)/.test(current));assert.ok(current.includes('blocksSource(bridge,s)'));assert.ok(current.includes('createLatestPreview'));
