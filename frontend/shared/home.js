import { getLatestSummary } from './learning.js';
import { getSubjects } from '../forest/database.js';
import { initForestMap, locations, START_X, TRAIL_POSITION_KEY, OLD_TRAIL_POSITION_KEY, migrateTrailPosition } from './forest-map.js';

const opening=document.getElementById('opening'), brand=document.getElementById('game-brand');
const arrival=document.getElementById('arrival'), title=document.getElementById('arrival-title');
const status=document.getElementById('arrival-status'), enter=document.getElementById('arrival-enter');
const hint=document.getElementById('walk-hint'), onward=document.getElementById('arrival-continue'), back=document.getElementById('arrival-back');
const sequence=Object.keys(locations);
let returnToStart=false, entering=false;
const result=getLatestSummary(), concepts=getSubjects().flatMap(s=>s.concepts);
const destinations={
  battle:{title:'Battle',href:'battle.html',status:result?result.answered+'/'+result.total+' answered · '+result.accuracy+'% correct':'Test your knowledge'},
  animation:{title:'Animation',href:'animations/animation.html',status:result?result.weak.length+' concepts to review':'Woodland cinema'},
  forest:{title:'My Forest',href:'forest/forest.html',status:concepts.length?concepts.filter(c=>c.mastered).length+'/'+concepts.length+' mastered':'Your own little estate'}
};
const key=TRAIL_POSITION_KEY;
let initialX=START_X, started=false, near=null;
try {
 const previous=sessionStorage.getItem(key),legacy=sessionStorage.getItem(OLD_TRAIL_POSITION_KEY);
 if(previous!==null){initialX=Number(previous)||START_X;started=true;}
 else if(legacy!==null){initialX=migrateTrailPosition(Number(legacy));started=true;sessionStorage.setItem(key,String(initialX));}
 sessionStorage.removeItem(OLD_TRAIL_POSITION_KEY);
}catch{}
function begin(){if(started)return;started=true;opening.hidden=true;brand.hidden=false;}
if(started){opening.hidden=true;brand.hidden=false;}
const world=initForestMap(document.getElementById('forest-map'),{initialX,onPosition(x){
  if(returnToStart&&x===START_X){returnToStart=false;started=false;opening.hidden=false;brand.hidden=true;try{sessionStorage.removeItem(key);sessionStorage.removeItem(OLD_TRAIL_POSITION_KEY);}catch{}}
  const stop=started?Object.keys(locations).find(k=>Math.abs(x-locations[k])<44):null;
  if(stop===near)return;
  near=stop;arrival.hidden=!stop;
  if(stop){const info=destinations[stop];title.textContent=info.title;status.textContent=info.status;enter.href=info.href;onward.innerHTML=stop==='forest'?'Back to start <span aria-hidden="true">↶</span>':'Continue <span aria-hidden="true">→</span>';hint.textContent='Enter or keep walking';}
  else hint.textContent='Walk with ← → or A / D';
}});
function savePosition(){try{if(started&&!entering)sessionStorage.setItem(key,String(world.position));}catch{}}
document.getElementById('start-walk').addEventListener('click',()=>{begin();world.strollTo(locations.battle);});
const keys=new Set();
const left=document.getElementById('walk-left'),right=document.getElementById('walk-right');
function steer(dir){returnToStart=false;begin();world.move(dir);left.setAttribute('aria-pressed',String(dir===-1));right.setAttribute('aria-pressed',String(dir===1));}
function stop(){world.stop();returnToStart=false;if(near)arrival.hidden=false;left.setAttribute('aria-pressed','false');right.setAttribute('aria-pressed','false');savePosition();}
for(const [button,dir] of [[left,-1],[right,1]]){
  let downAt=0;
  button.addEventListener('pointerdown',event=>{event.preventDefault();button.setPointerCapture(event.pointerId);downAt=performance.now();steer(dir);});
  button.addEventListener('pointerup',()=>{const tapped=performance.now()-downAt<180;stop();if(tapped)world.strollTo(world.position+dir*45);});
  button.addEventListener('pointercancel',stop);
  button.addEventListener('click',event=>{if(event.detail===0){begin();world.strollTo(world.position+dir*70);}});
}
window.addEventListener('keydown',event=>{
  const k=event.key.toLowerCase();if(!['arrowleft','arrowright','a','d'].includes(k))return;
  event.preventDefault();if(keys.has(k))return;keys.add(k);steer(['arrowleft','a'].includes(k)?-1:1);
});
window.addEventListener('keyup',event=>{const k=event.key.toLowerCase();if(!keys.delete(k))return;if(keys.size){const remaining=[...keys].at(-1);steer(['arrowleft','a'].includes(remaining)?-1:1);}else stop();});
window.addEventListener('blur',()=>{keys.clear();stop();});
window.addEventListener('pagehide',savePosition);
brand.addEventListener('click',()=>{started=false;try{sessionStorage.removeItem(key);sessionStorage.removeItem(OLD_TRAIL_POSITION_KEY);}catch{}});
onward.addEventListener('click',()=>{if(!near)return;const next=sequence[sequence.indexOf(near)+1];const target=next?locations[next]:START_X;returnToStart=!next;arrival.hidden=true;world.strollTo(target);});
back.addEventListener('click',()=>{if(!near)return;const previous=sequence[sequence.indexOf(near)-1];returnToStart=!previous;arrival.hidden=true;world.strollTo(previous?locations[previous]:START_X);});
enter.addEventListener('click',event=>{if(near&&event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){entering=true;world.stop();try{sessionStorage.setItem(key,String(locations[near]));}catch{}}});
// Returning from a learning page resumes the adventure at the same stop.
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
