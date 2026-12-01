import {render} from './engine.mjs';
self.onmessage=({data:{data,w,h,o}})=>{try{const r=render(data,w,h,o);self.postMessage({data:r.data.buffer,opaque:r.opaque},[r.data.buffer]);}catch(e){self.postMessage({error:e.message});}};
