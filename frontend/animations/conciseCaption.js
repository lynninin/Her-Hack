// The diagram carries the explanation; one short caption is enough.
export function conciseCaption(value,limit=120){
 const text=String(value||'').replace(/\s+/g,' ').trim();
 if(text.length<=limit)return text;
 const first=text.match(/^.{1,120}?[.!?](?=\s|$)/)?.[0];
 if(first&&first.length<=limit)return first;
 const cut=text.slice(0,limit-1),boundary=cut.lastIndexOf(' ');
 return (boundary>limit/2?cut.slice(0,boundary):cut)+'…';
}
