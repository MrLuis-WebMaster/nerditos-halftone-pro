import {PREFIX,PRESETS,preset,activeScript,sameTarget,importScript,placeScript,finishPlaceScript,removeScript,wrap} from './photopea.mjs';
let checks=0;const check=x=>{if(!x)throw Error('Check '+(checks+1)+' failed');checks++};
const d={name:'design.psd',source:'local,1,design.psd',width:4000,height:6000,layers:[],saveToOE(){this.exported=true}};
const original={name:'Original',visible:true};d.layers.push(original);d.activeLayer=original;
let reply,bounds=[0,0,800,1200],opens=0;
const app={documents:[d],activeDocument:d,echoToOE(s){reply=JSON.parse(s.slice(13))},open(url,as,smart){check(smart===true&&url.startsWith('data:image/png;base64,'));opens++;const l={name:'placed',visible:true,bounds:[...bounds],resize(x,y){let b=this.bounds;this.bounds=[b[0],b[1],b[0]+(b[2]-b[0])*x/100,b[1]+(b[3]-b[1])*y/100]},translate(x,y){let b=this.bounds;this.bounds=[b[0]+x,b[1]+y,b[2]+x,b[3]+y]},remove(){d.layers.splice(d.layers.indexOf(this),1)}};d.layers.unshift(l);d.activeLayer=l}};
const key={name:d.name,source:d.source,w:4000,h:6000},name=PREFIX+'abc12345',url='data:image/png;base64,AAAA';
const AnchorPosition={TOPLEFT:1};
function command(script){reply=null;new Function('app','AnchorPosition',wrap(script))(app,AnchorPosition);if(!reply?.ok)throw Error(reply?.error||'No reply');return reply.value}
function insert(preview,hide,w,h){const c=command(placeScript(key,name,url));return command(finishPlaceScript(key,name,{...c,preview,hideOriginals:hide,w,h,finalName:'Final'}))}
check(sameTarget(command(activeScript()),key));check(!sameTarget(key,{...key,source:'another'}));
check(!insert(true,false,800,1200).waiting);check(d.layers[0].name===name);check(d.layers[0].bounds.join(',')==='0,0,4000,6000');check(original.visible);check(app.documents.length===1);
insert(true,false,800,1200);check(d.layers.length===2);check(app.documents.length===1);
command(removeScript(key,name));check(d.layers.length===1&&original.visible);
insert(true,false,800,1200);command(importScript());check(d.exported&&d.layers.length===1);
bounds=[0,0,4000,6000];insert(false,true,4000,6000);check(d.layers[0].name==='Final');check(!original.visible);check(app.documents.length===1);
bounds=[0,0,100,100];let failed=false;try{insert(true,false,800,1200)}catch{failed=true}check(failed);check(d.layers.length===2);
failed=false;try{command(placeScript({...key,source:'wrong'},name,url))}catch{failed=true}check(failed);check(opens===5);
for(const [label,hex] of PRESETS){const p=preset({pitch:8},hex);check(p.fabric===hex&&p.mode==='fabric'&&p.inkMode==='original'&&p.pitch===8);}
console.log(checks+' same-document model checks passed');
