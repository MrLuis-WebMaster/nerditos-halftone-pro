import {PREFIX,PRESETS,preset,preflightScript,removeScript,insertScript,wrap} from './photopea.mjs';
let checks=0;const check=(x)=>{if(!x)throw Error('Model check '+(checks+1)+' failed');checks++};
const orig={name:'design.psd',source:'local,1,design.psd',width:4000,height:6000,layers:[]},originalLayer={name:'Logo',visible:true};orig.layers.push(originalLayer);
let reply;const app={documents:[orig],activeDocument:orig,echoToOE(s){reply=JSON.parse(s.slice(13))}};const ElementPlacement={PLACEATBEGINNING:1},AnchorPosition={TOPLEFT:1},SaveOptions={DONOTSAVECHANGES:1};
const key={name:orig.name,source:orig.source,w:4000,h:6000},name=PREFIX+'mock';
function pngDoc(w,h,bounds){const src={name:'png',source:'local,2,png',width:w,height:h,layers:[],close(){app.documents.splice(app.documents.indexOf(src),1)}};
 const a={bounds,duplicate(d){const l={name:'copy',visible:true,bounds:[...bounds],resize(x,y){const b=this.bounds;this.bounds=[b[0],b[1],b[0]+(b[2]-b[0])*x/100,b[1]+(b[3]-b[1])*y/100]},translate(x,y){const b=this.bounds;this.bounds=[b[0]+x,b[1]+y,b[2]+x,b[3]+y]},remove(){d.layers.splice(d.layers.indexOf(this),1)}};d.layers.unshift(l);return l}};src.layers.push(a);app.documents.push(src);app.activeDocument=src;return src}
function command(script){reply=null;new Function('app','ElementPlacement','AnchorPosition','SaveOptions',wrap(script))(app,ElementPlacement,AnchorPosition,SaveOptions);if(!reply?.ok)throw Error(reply?.error||'No reply');return reply.value}
check(command(preflightScript(key))===1);
pngDoc(800,1200,[0,0,800,1200]);check(command(insertScript(key,name,{preview:true,count:1,w:800,h:1200}))===true);check(orig.layers[0].name===name);check(originalLayer.visible);check(orig.layers[0].bounds[2]===4000&&orig.layers[0].bounds[3]===6000);check(app.documents.length===1);
pngDoc(800,1200,[0,0,800,1200]);command(insertScript(key,name,{preview:true,count:1,w:800,h:1200}));check(orig.layers.length===2);check(orig.layers[0].name===name);check(command(removeScript(key,name)));check(orig.layers.length===1&&originalLayer.visible);
pngDoc(4000,6000,[50,60,3000,5000]);command(insertScript(key,name,{preview:false,hideOriginals:true,count:1,w:4000,h:6000,finalName:'Final'}));check(orig.layers[0].name==='Final');check(!originalLayer.visible);check(orig.layers[0].bounds.join(',')==='50,60,3000,5000');check(orig.layers.length===2);
let threw=false;try{command(preflightScript({...key,name:'wrong'}))}catch{threw=true}check(threw);
for(const [label,hex] of PRESETS){const p=preset({pitch:8},hex);check(p.fabric===hex&&p.mode==='fabric'&&p.inkMode==='original'&&p.pitch===8)}
console.log(checks+' Photopea model/mock checks passed');
