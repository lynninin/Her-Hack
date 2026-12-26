// Reuse the established scientific-animation palette. The cinema background,
// font, label plates and scene layout remain owned by the existing CSS.
export const forestPalette=Object.freeze([
 '#284b36','#497957','#78917a','#386c94','#aa7136','#ba8048',
 '#d9c79c','#aab78c','#fff9e8','#cbd5bc','#879672','#3b7862'
]);
const rgb=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
export function forestColor(color){
 if(typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color))return color;
 const c=rgb(color);
 return forestPalette.reduce((best,p)=>{
  const dist=v=>rgb(v).reduce((sum,n,i)=>sum+(n-c[i])**2,0);
  return dist(p)<dist(best)?p:best;
 },forestPalette[0]);
}
export function applyForestPalette(lesson){
 return {...lesson,steps:lesson.steps.map(s=>({...s,objects:s.objects.map(o=>({...o,color:forestColor(o.color)}))}))};
}
