import {validEnergyData} from './energyModel.js';
import {sampleFunction,vectorResult} from './diagramMath.js';
// V3's deliberately small semantic contract. No coordinates, markup, CSS,
// arbitrary geometry, script, or model-selected animation timings.
export const templateKinds = ['state','sequence','comparison','timeline','equation','reaction','guided','force','plot','vector','motion','rolling','projectile','pendulum','wave','energy','spring','collision','scatter','flow','bars'];
export const diagramKinds=['plot','vector','motion','rolling','projectile','pendulum','wave','energy','spring','collision','scatter','flow','bars'];
const validText=(v,n)=>typeof v==='string'&&v.trim().length>0&&[...v].length<=n;
const only=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
const num=(n,min,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
// Generic quiz-navigation labels have no pedagogical meaning inside a diagram.
export function isPlaceholderFlow(data){
  if(!Array.isArray(data?.nodes))return false;
  const generic=/^(?:the )?(?:question|identify the question|your choice|your answer|answer key|quiz answer key|correct answer|incorrect answer|source notes|concept|review|quiz|step [12345])$/i;
  return data.nodes.some(n=>generic.test(String(n?.label||'').trim())) || (Array.isArray(data.links)&&data.links.some(l=>/^(?:attempt|check|compare answers|read question)$/i.test(String(l?.label||'').trim())));
}
export function hasMeaningfulDiagram(lesson){
  return !lesson?.fallback&&(lesson?.presentation==='computed'||lesson?.steps?.some(s=>diagramKinds.includes(s.panel?.kind)&&!(s.panel.kind==='flow'&&isPlaceholderFlow(s.panel.data))));
}
export function validDiagramData(p){
  const d=p?.data;
  if(p.kind==='scatter')return only(d,['phase'])&&['before','after','angle'].includes(d.phase);
  if(p.kind==='spring')return only(d,['phase'])&&['compare','motion','energy'].includes(d.phase);
  if(p.kind==='collision')return only(d,['phase','ramp'])&&['approach','impact','depart'].includes(d.phase)&&typeof d.ramp==='boolean';
  if(p.kind==='energy')return validEnergyData(d);
  if(p.kind==='plot')return only(d,['expression','xMin','xMax'])&&!!sampleFunction(d.expression,d.xMin,d.xMax);
  if(p.kind==='vector')return only(d,['matrix','vector'])&&!!vectorResult(d.matrix,d.vector);
  if(p.kind==='motion')return only(d,['left','right','mass','velocity','duration'])&&num(d.left,0,100)&&num(d.right,0,100)&&num(d.mass,.2,100)&&num(d.velocity,-10,10)&&num(d.duration,.25,4);
  if(p.kind==='rolling')return only(d,['first','second','angle','length','radius','phase'])&&['disk','hoop','sphere'].includes(d.first)&&['disk','hoop','sphere'].includes(d.second)&&d.first!==d.second&&num(d.angle,5,45)&&num(d.length,1,10)&&num(d.radius,.1,.5)&&['start','race','finish'].includes(d.phase);
  if(p.kind==='projectile')return only(d,['speed','angle','height','phase','symbolic'])&&(d.phase===undefined||['flight','apex','landing'].includes(d.phase))&&(d.symbolic===undefined||typeof d.symbolic==='boolean')&&num(d.speed,1,100)&&num(d.angle,0,85)&&num(d.height,0,100)&&!(d.angle===0&&d.height===0);
  if(p.kind==='pendulum')return only(d,['length','amplitude'])&&num(d.length,.1,20)&&num(d.amplitude,1,15);
  if(p.kind==='wave')return only(d,['amplitude','wavelength','frequency'])&&num(d.amplitude,.01,20)&&num(d.wavelength,.05,100)&&num(d.frequency,.05,100);
  if(p.kind==='flow')return !isPlaceholderFlow(d)&&only(d,['nodes','links','focus'])&&Array.isArray(d.nodes)&&d.nodes.length>=2&&d.nodes.length<=4&&d.nodes.every(n=>only(n,['label','detail'])&&validText(n.label,24)&&(n.detail===undefined||validText(n.detail,36)))&&new Set(d.nodes.map(n=>n.label)).size===d.nodes.length&&Array.isArray(d.links)&&d.links.length>=1&&d.links.length<=3&&d.links.every(l=>only(l,['from','to','label'])&&Number.isInteger(l.from)&&Number.isInteger(l.to)&&l.from>=0&&l.to>=0&&l.from<d.nodes.length&&l.to<d.nodes.length&&l.from!==l.to&&validText(l.label,22))&&(d.focus===undefined||(Number.isInteger(d.focus)&&d.focus>=0&&d.focus<d.nodes.length));
  if(p.kind==='bars')return only(d,['unit','values'])&&typeof d.unit==='string'&&d.unit.length<=10&&Array.isArray(d.values)&&d.values.length>=2&&d.values.length<=4&&d.values.every(v=>only(v,['label','amount'])&&validText(v.label,20)&&num(v.amount,0,1e6))&&d.values.some(v=>v.amount>0);
  return d===undefined;
}
export function validPanel(p){
  return only(p,['kind','heading','items','data'])&&templateKinds.includes(p.kind)&&validText(p.heading,70)&&Array.isArray(p.items)&&p.items.length>=1&&p.items.length<=4&&
    (['comparison','reaction','force'].includes(p.kind)?p.items.length===2:['equation','guided'].includes(p.kind)?p.items.length<=2:true)&&
    (p.kind!=='force'||p.items.every(i=>/^(?:←\s*)?\d+(?:\.\d+)?\s*N(?:\s*→)?$/.test(i?.value)))&&
    p.items.every(i=>only(i,['label','value'])&&validText(i.label,32)&&validText(i.value,110))&&validDiagramData(p);
}
export function validTeachingPlan(p){
  return only(p,['description','steps'])&&validText(p.description,300)&&Array.isArray(p.steps)&&p.steps.length>=3&&p.steps.length<=5&&
    p.steps.every(s=>only(s,['description','formula','panel'])&&validText(s.description,360)&&(s.formula===undefined||validText(s.formula,160))&&validPanel(s.panel))&&
    new Set(p.steps.map(s=>JSON.stringify([s.panel.kind,s.panel.items,s.panel.data]))).size===p.steps.length&&new Set(p.steps.map(s=>s.description)).size===p.steps.length;
}
export function validateTemplateLesson(lesson){
  if(lesson?.engine!=='v3'||lesson.presentation!=='template'||typeof lesson.fallback!=='boolean'||!Array.isArray(lesson.steps)||lesson.steps.length<1||lesson.steps.length>7||
    !lesson.steps.every(s=>validPanel(s.panel)&&Array.isArray(s.objects)&&s.objects.length===0))throw new Error('Invalid structured lesson.');
  return lesson;
}

// JSON Schema for the provider. The runtime validator additionally rejects
// duplicate states, invalid kind-specific counts and all presentation fields.
const str={type:'string'};
export const teachingResponseSchema={type:'object',properties:{description:str,steps:{type:'array',minItems:3,maxItems:5,items:{type:'object',properties:{description:str,formula:str,panel:{type:'object',properties:{kind:{type:'string',enum:templateKinds.filter(k=>k!=='force')},heading:str,data:{type:'object',properties:{expression:str,xMin:{type:'number'},xMax:{type:'number'},matrix:{type:'array',items:{type:'number'},minItems:4,maxItems:4},vector:{type:'array',items:{type:'number'},minItems:2,maxItems:2},left:{type:'number'},right:{type:'number'},mass:{type:'number'},velocity:{type:'number'},duration:{type:'number'},first:str,second:str,angle:{type:'number'},length:{type:'number'},radius:{type:'number'},phase:str,ramp:{type:'boolean'},symbolic:{type:'boolean'},speed:{type:'number'},height:{type:'number'},amplitude:{type:'number'},wavelength:{type:'number'},frequency:{type:'number'},nodes:{type:'array',items:{type:'object',properties:{label:str,detail:str},required:['label']}},links:{type:'array',items:{type:'object',properties:{from:{type:'integer'},to:{type:'integer'},label:str},required:['from','to','label']}},focus:{type:'integer'},unit:str,values:{type:'array',items:{type:'object',properties:{label:str,amount:{type:'number'}},required:['label','amount']}}}},items:{type:'array',minItems:1,maxItems:4,items:{type:'object',properties:{label:str,value:str},required:['label','value']}}},required:['kind','heading','items']}},required:['description','panel']}}},required:['description','steps']};
