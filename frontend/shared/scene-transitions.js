import { locations, TRAIL_POSITION_KEY } from './forest-map.js';
const root=new URL('../',import.meta.url);
const key=TRAIL_POSITION_KEY;
const pages=new Map([
 [new URL('index.html',root).pathname,'home'],
 [new URL('home.html',root).pathname,'home'],
 [root.pathname,'home'],
 [new URL('battle.html',root).pathname,'battle'],
 [new URL('animations/animation.html',root).pathname,'animation'],
 [new URL('forest/forest.html',root).pathname,'forest']
]);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let leaving=false;
const current=pages.get(location.pathname);
try{if(current&&current!=='home')sessionStorage.setItem(key,String(locations[current]));}catch{}
try{if(sessionStorage.getItem('knowledge-forest:scene-transition')){sessionStorage.removeItem('knowledge-forest:scene-transition');if(!reduced.matches)document.body.classList.add('scene-arriving');}}catch{}
document.addEventListener('click',event=>{
 if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 const link=event.target.closest('a[href]');if(!link||link.download||link.target&&link.target!=='_self')return;
 const url=new URL(link.href);if(url.origin!==location.origin||!pages.has(url.pathname))return;
 if(url.pathname===location.pathname&&url.search===location.search&&url.hash)return;
 const dest=pages.get(url.pathname);
 try{if(dest!=='home')sessionStorage.setItem(key,String(locations[dest]));}catch{}
 if(reduced.matches)return;
 event.preventDefault();if(leaving)return;leaving=true;
 try{sessionStorage.setItem('knowledge-forest:scene-transition','1');}catch{}
 document.body.classList.remove('scene-arriving');document.body.classList.add('scene-departing');
 setTimeout(()=>location.assign(url.href),350);
});
window.addEventListener('pageshow',event=>{if(event.persisted){leaving=false;document.body.classList.remove('scene-departing','scene-arriving');}});
