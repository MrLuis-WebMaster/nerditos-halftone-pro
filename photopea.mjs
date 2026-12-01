// Photopea commands are serialized: each waits for the host's "done".
export const PREFIX='NERDITOS · TEMP · ';
export const PRESETS=[
 ['Negro','#000000'],['Blanco','#ffffff'],['Rojo','#d52232'],['Verde','#218347'],['Azul','#2358c6'],['Azul marino','#142541'],['Gris','#777777'],['Blanco hueso','#eee1ce'],['Chocolate','#694532'],['Rosado','#ec9db3'],['Amarillo','#f2cc32'],['Morado','#783dab'],['Naranja','#e77a26']
];
export function preset(defaults,hex){return {...defaults,mode:'fabric',fabric:hex,tolerance:8,strength:100,inkMode:'original',alphaMode:'screen'};}
export class Bridge{
 constructor(win,host,origin){this.seq=0;this.win=win;this.host=host;this.origin=origin;this.pending=null;this.broken=false;win.addEventListener('message',e=>this.receive(e));}
 receive(e){if(e.source!==this.host||e.origin!==this.origin||!this.pending)return;const p=this.pending;if(e.data==='done'){if(p.marker&&!p.replies.some(x=>typeof x==='string'&&x.startsWith(p.marker)))return;clearTimeout(p.timer);this.pending=null;p.resolve(p.replies);}else if(typeof e.data==='string'||e.data instanceof ArrayBuffer)p.replies.push(e.data);}
 call(msg,marker=null){if(this.broken)return Promise.reject(Error('La conexión perdió sincronía. Recarga Photopea antes de reintentar.'));if(this.pending)return Promise.reject(Error('Photopea está ocupado.'));return new Promise((resolve,reject)=>{const p={resolve,reject,replies:[],marker};this.pending=p;p.timer=setTimeout(()=>{this.pending=null;this.broken=true;reject(Error('Photopea no respondió. Recarga antes de continuar.'));},600000);try{this.host.postMessage(msg,this.origin,msg instanceof ArrayBuffer?[msg]:[]);}catch(e){clearTimeout(p.timer);this.pending=null;reject(e);}});}
 async script(body){const marker='NERDITOS_RPC:'+ (++this.seq)+':';const reply=await this.call(wrap(body,marker),marker);const raw=reply.find(x=>typeof x==='string'&&x.startsWith(marker));if(!raw)throw Error('Photopea no confirmó la operación.');const data=JSON.parse(raw.slice(marker.length));if(!data.ok)throw Error(data.error);return {value:data.value,bytes:reply.find(x=>x instanceof ArrayBuffer)};}
}
const identity='function info(d){return {source:String(d.source||""),name:String(d.name),w:Number(d.width),h:Number(d.height)};} function same(d,k){var i=info(d);return i.source===k.source&&i.name===k.name&&i.w===k.w&&i.h===k.h;} function find(k){var found=null,n=0;for(var i=0;i<app.documents.length;i++){if(same(app.documents[i],k)){found=app.documents[i];n++;}}if(n!==1)throw Error("No se pudo identificar un único documento original.");return found;}';
export function wrap(body,marker='NERDITOS_RPC:'){return '(function(){try{'+identity+' var value=(function(){'+body+'})();app.echoToOE('+JSON.stringify(marker)+'+JSON.stringify({ok:true,value:value}));}catch(e){app.echoToOE('+JSON.stringify(marker)+'+JSON.stringify({ok:false,error:String(e.message||e)}));}})();';}
const topLayers='function named(d,n){var found=[];for(var i=0;i<d.layers.length;i++)if(d.layers[i].name===n)found.push(d.layers[i]);return found;}';
export function importScript(){return 'if(!app.documents.length)throw Error("Abre primero un documento.");var d=app.activeDocument,k=info(d);find(k);for(var i=0;i<d.layers.length;i++)if(String(d.layers[i].name).indexOf('+JSON.stringify(PREFIX)+')===0&&d.layers[i].visible)throw Error("Oculta o elimina la vista previa temporal anterior antes de importar.");k.dpi=Number(d.resolution)||0;d.saveToOE("png");return k;';}
export function preflightScript(target){return 'var d=find('+JSON.stringify(target)+');if(!same(app.activeDocument,'+JSON.stringify(target)+'))throw Error("Vuelve al documento original antes de continuar.");return app.documents.length;';}
export function removeScript(target,layerName){return topLayers+'var d=find('+JSON.stringify(target)+');var a=named(d,'+JSON.stringify(layerName)+');if(a.length>1)throw Error("Hay varias capas temporales con el mismo nombre. Elimínalas manualmente.");if(a.length===1)a[0].remove();return true;';}
export function insertScript(target,layerName,{preview,hideOriginals,count,w,h,finalName}){
 return topLayers+'var d=find('+JSON.stringify(target)+'),n='+JSON.stringify(layerName)+',src=app.activeDocument;'+
 'if(app.documents.length!=='+(count+1)+'||same(src,'+JSON.stringify(target)+')||Number(src.width)!=='+w+'||Number(src.height)!=='+h+'||src.layers.length!==1)throw Error("No se pudo identificar con seguridad el PNG recibido. La imagen queda abierta para revisión.");'+
 'var old=named(d,n);if(old.length>1)throw Error("Hay varias vistas previas con el mismo nombre.");'+
 'var originals=[];for(var i=0;i<d.layers.length;i++)if(d.layers[i].name!==n)originals.push(d.layers[i]);'+
 'var a=src.layers[0],sb=a.bounds;var sx=Number(sb[0]),sy=Number(sb[1]),sw=Number(sb[2])-sx,sh=Number(sb[3])-sy;var out=null;'+
 'try{out=a.duplicate(d,ElementPlacement.PLACEATBEGINNING);if(!out)throw Error("Photopea no devolvió la nueva capa.");app.activeDocument=d;d.activeLayer=out;out.name='+JSON.stringify(preview?layerName:finalName)+';'+
 (preview?'var b=out.bounds,bw=Number(b[2])-Number(b[0]),bh=Number(b[3])-Number(b[1]);if(bw<=0||bh<=0)throw Error("Vista previa vacía.");out.resize(Number(d.width)*100/bw,Number(d.height)*100/bh,AnchorPosition.TOPLEFT);b=out.bounds;out.translate(-Number(b[0]),-Number(b[1]));b=out.bounds;if(Math.abs(Number(b[2])-Number(d.width))>2||Math.abs(Number(b[3])-Number(d.height))>2)throw Error("No se pudo alinear la vista previa.");':
 'var b=out.bounds;if(Math.abs(Number(b[2])-Number(b[0])-sw)>0.5||Math.abs(Number(b[3])-Number(b[1])-sh)>0.5)throw Error("Photopea cambió las dimensiones de la capa; no se aplicó el resultado.");if(sw>0&&sh>0)out.translate(sx-Number(b[0]),sy-Number(b[1]));')+
 'out.visible=true;'+
 (hideOriginals&&!preview?'var visibility=[];try{for(var j=0;j<originals.length;j++){visibility.push([originals[j],originals[j].visible]);originals[j].visible=false;}}catch(e){for(var j=0;j<visibility.length;j++)try{visibility[j][0].visible=visibility[j][1];}catch(ignore){}throw e;}':'')+
 '}catch(e){if(out)try{out.remove();}catch(ignore){}throw e;}'+
 'if(old.length===1)old[0].remove();try{src.close(SaveOptions.DONOTSAVECHANGES);}catch(ignore){}app.activeDocument=d;d.activeLayer=out;return true;';
}
