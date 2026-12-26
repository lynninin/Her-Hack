// Provider supplies concepts and relationships, not layout. The renderer owns
// all geometry. Semantic flows are explanatory, not physical simulations.
const NS='http://www.w3.org/2000/svg';
const ink='#284b36',green='#497957',gold='#bd8042',cream='#fff8e3';
const el=(tag,attrs={},value)=>{const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(value!==undefined)n.textContent=value;return n};
const tx=(x,y,value,attrs={})=>el('text',{x,y,fill:ink,'font-size':15,'text-anchor':'middle',...attrs},value);
const wrap=(v,n=14)=>{const lines=[];for(const word of v.split(/\s+/)){if(word.length>n){for(let i=0;i<word.length;i+=n)lines.push(word.slice(i,i+n));continue}if(!lines.length||lines.at(-1).length+1+word.length>n)lines.push(word);else lines[lines.length-1]+=' '+word}return lines.slice(0,3)};
export function renderFlow(content,panel){
 const d=panel.data,svg=el('svg',{viewBox:'0 0 640 300',role:'img','aria-label':'Concept diagram: '+panel.heading,class:'scientific-diagram'});
 content.append(svg);
 const n=d.nodes.length,step=540/n,width=Math.min(116,step-12),positions=d.nodes.map((_,i)=>({x:50+step*(i+.5),y:138}));
 const marks=[],nodes=[];
 // Parallel distinct arc heights prevent ambiguous/overlapping arrow labels.
 d.links.forEach((edge,i)=>{
  const a=positions[edge.from],b=positions[edge.to],dir=Math.sign(b.x-a.x),y=100-i*25,start=a.x,end=b.x;
  const path=el('path',{d:'M '+start+' 106 V '+y+' H '+end+' V 104',fill:'none',stroke:'#84977d','stroke-width':2.5,'stroke-linejoin':'round'});
  svg.append(path,el('polygon',{points:(end-5)+',96 '+(end+5)+',96 '+end+',106',fill:'#84977d'}));
  const label=tx((start+end)/2,y-7,edge.label,{'font-size':11,stroke:cream,'stroke-width':4,'paint-order':'stroke'});svg.append(label);
  const dot=el('circle',{r:4,fill:gold,stroke:cream,'stroke-width':1.5});svg.append(dot);marks.push({path,dot});
 });
 d.nodes.forEach((node,i)=>{
  const p=positions[i],g=el('g'),rect=el('rect',{x:p.x-width/2,y:106,width,height:64,rx:9,fill:cream,stroke:'#77916a','stroke-width':2});
  g.append(rect);const lines=wrap(node.label,Math.max(8,Math.floor(width/8)));
  lines.forEach((v,j)=>g.append(tx(p.x,p.y+(j-(lines.length-1)/2)*15+4,v,{'font-size':13,'font-weight':600})));svg.append(g);
  if(node.detail)wrap(node.detail,Math.max(8,Math.floor(width/7))).forEach((v,j)=>svg.append(tx(p.x,190+j*14,v,{'font-size':12,fill:'#52684d'})));
  nodes.push(rect);
 });
 svg.append(tx(320,263,'Concept relationships',{'font-size':12,fill:'#6d795b'}));
 return f=>{
  let focus=d.focus;
  if(marks.length){
   const active=Math.min(marks.length-1,Math.floor(f*marks.length));
   marks.forEach(({path,dot},i)=>{const q=Math.min(1,Math.max(0,f*marks.length-i)),len=path.getTotalLength(),pt=path.getPointAtLength(q*len);dot.setAttribute('cx',pt.x);dot.setAttribute('cy',pt.y);dot.setAttribute('opacity',i===active?1:0);path.setAttribute('stroke',i<=active?green:'#b0bba2');});
   if(focus===undefined)focus=d.links[active].to;
  }
  nodes.forEach((rect,i)=>{rect.setAttribute('fill',i===focus?'#d6e7c3':cream);rect.setAttribute('stroke-width',i===focus?3:2)});
 };
}
export function renderBars(content,panel){
 const d=panel.data,svg=el('svg',{viewBox:'0 0 640 300',role:'img','aria-label':'Quantity comparison: '+panel.heading,class:'scientific-diagram'});
 content.append(svg);const maximum=Math.max(...d.values.map(x=>x.amount),1e-10),bars=[];
 d.values.forEach((v,i)=>{
  const y=34+i*(230/d.values.length),x=166;
  svg.append(tx(155,y+16,v.label,{'text-anchor':'end','font-size':13}),el('rect',{x,y,width:350,height:32,rx:5,fill:'#e3e9d5'}));
  const color=['#497957','#bd8042','#407d9b','#8b6ba3'][i],bar=el('rect',{x,y,width:0,height:32,rx:5,fill:color}),label=tx(535,y+17,'',{'text-anchor':'start','font-size':13});
  svg.append(bar,label);bars.push({bar,label,v});
 });
 return f=>bars.forEach(({bar,label,v})=>{bar.setAttribute('width',350*v.amount/maximum*f);label.textContent=Number((v.amount*f).toPrecision(3))+' '+d.unit});
}
