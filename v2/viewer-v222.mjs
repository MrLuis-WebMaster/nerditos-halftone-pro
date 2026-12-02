import {regionFor} from './pipeline.mjs';
const byId=(root,id)=>root.querySelector('[data-view="'+id+'"]');
export function createViewer({dialog,getSource,getResult,getSteps,getFabric,onConfirm,confirmLabel,onStatus}){
 let zoom=0,compare='split',divider=50,cx=.5,cy=.5,background='checker',worker=null,detail=null,request=0,timer=null,popup=null,other=null,opened=false;
 const surfaces=()=>[dialog,...(other&&popup&&!popup.closed?[other]:[])];
 function stop(){request++;clearTimeout(timer);worker?.terminate();worker=null}
 function setNote(s){for(const root of surfaces())byId(root,'note').textContent=s}
 function pair(){const s=getSource();if(!s)return null;if(zoom)return detail;const result=getResult();return result?{original:s.proxy,result}:null}
 function paint(root){
  const canvas=byId(root,'canvas'),p=pair(),source=getSource(),viewport=byId(root,'viewport');
  viewport.style.setProperty('--fabric',getFabric());viewport.dataset.background=background;
  canvas.hidden=!p;byId(root,'loading').hidden=!!p;byId(root,'loading').textContent=source?'Calculando vista…':'Sin diseño vinculado';
  byId(root,'split').hidden=compare!=='split';byId(root,'split').value=divider;
  byId(root,'pan').hidden=!zoom;byId(root,'x').value=Math.round(cx*100);byId(root,'y').value=Math.round(cy*100);
  byId(root,'zoom').value=String(zoom);byId(root,'bg').value=background;
  byId(root,'confirm').textContent=confirmLabel();byId(root,'confirm').disabled=!p;
  for(const b of root.querySelectorAll('[data-compare]')){b.classList.toggle('selected',b.dataset.compare===compare);b.setAttribute('aria-pressed',String(b.dataset.compare===compare))}
  if(!p)return;
  const a=p.original,b=p.result;canvas.width=a.width;canvas.height=a.height;
  canvas.classList.toggle('detail-mode',!!zoom);canvas.style.width=zoom?a.width*zoom+'px':'';canvas.style.height=zoom?a.height*zoom+'px':'';
  const c=canvas.getContext('2d');c.clearRect(0,0,canvas.width,canvas.height);
  if(compare==='original')c.putImageData(a,0,0);
  else if(compare==='result')c.putImageData(b,0,0);
  else{c.putImageData(a,0,0);const x=Math.round(a.width*divider/100);c.clearRect(x,0,a.width-x,a.height);c.putImageData(b,0,0,x,0,a.width-x,a.height);if(x>0&&x<a.width){c.fillStyle='#fff';c.fillRect(x,0,Math.max(1,Math.round(a.width/700)),a.height)}}
 }
 function refresh(){for(const r of surfaces())paint(r)}
 function scheduleDetail(){
  stop();detail=null;refresh();const s=getSource();if(!s||!zoom)return;
  const rev=request;setNote('Calculando detalle a resolución original…');
  timer=setTimeout(()=>{if(rev!==request)return;
   const region=regionFor(s.width,s.height,zoom,cx,cy,768),w=new Worker(new URL('./worker.mjs?rev=220',import.meta.url),{type:'module'});worker=w;
   w.onmessage=e=>{w.terminate();if(worker===w)worker=null;if(rev!==request)return;const m=e.data;if(m.error){setNote(m.error);return}detail={original:new ImageData(new Uint8ClampedArray(m.original),m.w,m.h),result:new ImageData(new Uint8ClampedArray(m.data),m.w,m.h)};setNote('Detalle real · '+m.region.w+' × '+m.region.h+' px · '+Math.round(zoom*100)+'% · posición '+m.region.x+', '+m.region.y);refresh()};
   w.onerror=()=>{w.terminate();if(worker===w)worker=null;if(rev===request)setNote('No se pudo calcular el detalle. Prueba la vista completa.')};
   w.postMessage({kind:'detail',blob:s.blob,selectionBlob:s.selectionBlob,steps:getSteps(),region});
  },90);
 }
 function changeZoom(z){zoom=z;if(zoom)scheduleDetail();else{stop();detail=null;setNote('Vista general aproximada. Usa el detalle real para revisar puntos y bordes.');refresh()}}
 function close(){opened=false;stop();detail=null;if(dialog.open)dialog.close();if(popup&&!popup.closed)popup.close();popup=null;other=null;if(document.fullscreenElement===document.documentElement)document.exitFullscreen().catch(()=>{});}
 function bind(root){
  for(const b of root.querySelectorAll('[data-compare]'))b.onclick=()=>{compare=b.dataset.compare;refresh()};
  byId(root,'split').oninput=e=>{divider=Number(e.target.value);refresh()};
  byId(root,'zoom').onchange=e=>changeZoom(Number(e.target.value));
  byId(root,'bg').onchange=e=>{background=e.target.value;refresh()};
  for(const axis of ['x','y'])byId(root,axis).oninput=e=>{if(axis==='x')cx=Number(e.target.value)/100;else cy=Number(e.target.value)/100;scheduleDetail()};
  byId(root,'close').onclick=()=>{if(root===dialog)close();else{popup?.close();popup=null;other=null}};
  byId(root,'confirm').onclick=e=>{if(!e.isTrusted||!opened||!pair())return;close();onConfirm()};
  byId(root,'fullscreen').onclick=async()=>{try{const element=root.ownerDocument.documentElement;if(element.ownerDocument.fullscreenElement)await element.ownerDocument.exitFullscreen();else if(element.requestFullscreen)await element.requestFullscreen();else throw Error('No disponible')}catch{setNote('Photopea no permite pantalla completa en este panel. Usa el visor en ventana.')}};
  byId(root,'popout').onclick=()=>openWindow();
  byId(root,'canvas').onclick=e=>{if(zoom)return;const rect=e.currentTarget.getBoundingClientRect();cx=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));cy=Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height));changeZoom(1)};
 }
 function openWindow(){
  try{if(popup&&!popup.closed){popup.focus();return}popup=window.open('','nerditos-dtf-viewer','popup,width=1180,height=860');if(!popup)throw Error('El navegador bloqueó la ventana.');
   const d=popup.document;d.title='NERDITOS · Visor de impresión';d.body.replaceChildren();
   const style=d.createElement('link');style.rel='stylesheet';style.href=new URL('./style-v222.css',import.meta.url).href;d.head.append(style);
   other=d.createElement('section');other.className='viewer-popout';for(const child of dialog.children)other.append(d.importNode(child,true));d.body.append(other);
   byId(other,'popout').hidden=true;bind(other);refresh();if(zoom)scheduleDetail();else setNote('Vista general aproximada. Pulsa la imagen para inspeccionar a resolución real.');popup.focus();
  }catch(e){popup=null;other=null;setNote('No se pudo abrir el visor en ventana. '+e.message);onStatus?.('El navegador restringió el visor externo.')}
 }
 bind(dialog);dialog.addEventListener('cancel',e=>{e.preventDefault();close()});dialog.addEventListener('close',()=>{if(opened)close()});
 return {open(){if(!getSource())return;opened=true;zoom=0;compare='split';detail=null;background='checker';dialog.showModal();setNote('Vista general aproximada. Pulsa la imagen o elige Detalle 100% para inspeccionar píxeles.');refresh()},update(){if(!opened)return;if(zoom)scheduleDetail();else refresh()},close,isOpen:()=>opened};
}
