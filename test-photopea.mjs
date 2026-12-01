import {PREFIX,PREVIEW,STAGE,FINAL,PRESETS,preset,activeScript,sameTarget,importScript,cleanupScript,placeScript,finishPlaceScript,removeScript,verifyScript,commitScript,checkResult,wrap,prepareCaptureScript,prepareVerifyScript,captureScript,restoreCaptureScript,recoverScript,readCaptureStateScript,parseCaptureState,isolateCaptureScript,captureWithState} from './photopea-v161.mjs';
let checks=0;const check=x=>{if(!x)throw Error('Check '+(checks+1)+' failed');checks++};
const d={name:'design.psd',source:'local,1,design.psd',width:4000,height:6000,layers:[],saveToOE(){this.exported=this.layers.filter(x=>x.visible).map(x=>x.name)}};
function layer(name,visible=true,bounds=[0,0,4000,6000]){return {name,visible,bounds:[...bounds],resize(x,y){let b=this.bounds;this.bounds=[b[0],b[1],b[0]+(b[2]-b[0])*x/100,b[1]+(b[3]-b[1])*y/100]},translate(x,y){this.bounds=this.bounds.map((v,i)=>v+(i%2?y:x))},remove(){d.layers.splice(d.layers.indexOf(this),1)}}}
const original=layer('Background');d.layers.push(original);d.activeLayer=original;let reply,opens=0,bounds=[0,0,800,1200];
const app={documents:[d],activeDocument:d,echoToOE(s){reply=JSON.parse(s.slice(13))},open(url,as,smart){check(smart===true&&url.startsWith('data:image/png;base64,'));opens++;const l=layer('placed',true,bounds);d.layers.unshift(l);d.activeLayer=l}};
const key={name:d.name,source:d.source,w:4000,h:6000},url='data:image/png;base64,AAAA',AnchorPosition={TOPLEFT:1};
function command(script){reply=null;new Function('app','AnchorPosition',wrap(script))(app,AnchorPosition);if(!reply?.ok)throw Error(reply?.error||'No reply');return reply.value}
function insert(preview,w,h){const c=command(placeScript(key,PREVIEW,url));return command(finishPlaceScript(key,PREVIEW,{...c,preview,hideOriginals:true,w,h,finalName:FINAL}))}
check(sameTarget(command(activeScript()),key));command(importScript());check(opens===0&&d.layers.length===1);
insert(true,800,1200);check(d.layers[0].name===PREVIEW);check(original.visible);insert(true,800,1200);check(d.layers.length===2);command(importScript());check(d.layers.length===1&&opens===2);
d.layers.unshift(layer(PREFIX+'c7zc8'));command(importScript());check(d.layers.length===1);
bounds=[0,0,4000,6000];insert(false,4000,6000);check(d.layers[0].name===STAGE&&original.visible);command(verifyScript(key));check(d.exported.join(',')===STAGE&&original.visible);
const expected={w:4000,h:6000,opaque:12,hash:30};let fail=false;try{checkResult(expected,{...expected,opaque:0,partial:0})}catch{fail=true}check(fail);command(cleanupScript(key));check(d.layers.length===1&&original.visible);
insert(false,4000,6000);check(checkResult(expected,{...expected,partial:0}));command(commitScript(key,true));check(d.layers[0].name===FINAL&&!original.visible);check(d.layers.length===2);
command(importScript());check(d.exported.join(',')==='Background');check(!original.visible&&d.layers.length===2);check(opens===4);
insert(false,4000,6000);command(commitScript(key,true));check(d.layers.length===2&&d.layers.filter(x=>x.name===FINAL).length===1);check(app.documents.length===1);
for(const actual of [{...expected,partial:1},{...expected,hash:31},{...expected,w:3000},{...expected,opaque:11}]){let rejected=false;try{checkResult(expected,actual)}catch{rejected=true}check(rejected)}
for(const [label,hex] of PRESETS){const p=preset({pitch:8},hex);check(p.fabric===hex&&p.pitch===8)}
console.log(checks+' layer lifecycle and verification model checks passed');

const allBefore=d.layers.map(x=>x.visible).join(',');
const snapshot=command(prepareCaptureScript());check(d.layers.filter(x=>x.visible).map(x=>x.name).join(',')==='Background');
command(captureScript(snapshot.key));check(d.exported.join(',')==='Background');command(restoreCaptureScript(snapshot));check(d.layers.map(x=>x.visible).join(',')===allBefore);
insert(false,4000,6000);const stageSnapshot=command(prepareVerifyScript(key));check(d.layers.filter(x=>x.visible).map(x=>x.name).join(',')===STAGE);command(captureScript(key));check(d.exported.join(',')===STAGE);command(restoreCaptureScript(stageSnapshot));command(cleanupScript(key));
command(recoverScript());check(original.visible);check(d.layers.filter(x=>x.name===FINAL).every(x=>!x.visible));console.log(checks+' checks including separate capture and recovery');

const beforeRead=d.layers.map(l=>l.visible).join(',');
const parsed=parseCaptureState(command(readCaptureStateScript()));check(sameTarget(parsed.key,key));check(d.layers.map(l=>l.visible).join(',')===beforeRead);
for(const invalid of [null,undefined,{},'null','{}\n[]','{}\nnull']){let rejected=false;try{parseCaptureState(invalid)}catch(e){rejected=true;check(!e.message.includes("reading 'key'"))}check(rejected)}
command(isolateCaptureScript(parsed));check(d.layers.filter(l=>l.visible).map(l=>l.name).join(',')==='Background');command(restoreCaptureScript(parsed));check(d.layers.map(l=>l.visible).join(',')===beforeRead);
