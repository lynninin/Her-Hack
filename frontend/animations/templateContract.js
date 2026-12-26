// V3's deliberately small semantic contract. No coordinates, markup, CSS,
// arbitrary geometry, script, or model-selected animation timings.
export const templateKinds = ['state','sequence','comparison','timeline','equation','reaction','guided','force'];
const validText=(v,n)=>typeof v==='string'&&v.trim().length>0&&[...v].length<=n;
const only=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
export function validPanel(p){
  return only(p,['kind','heading','items'])&&templateKinds.includes(p.kind)&&validText(p.heading,70)&&Array.isArray(p.items)&&p.items.length>=1&&p.items.length<=4&&
    (['comparison','reaction','force'].includes(p.kind)?p.items.length===2:['equation','guided'].includes(p.kind)?p.items.length<=2:true)&&
    (p.kind!=='force'||p.items.every(i=>/^(?:←\s*)?\d+(?:\.\d+)?\s*N(?:\s*→)?$/.test(i?.value)))&&
    p.items.every(i=>only(i,['label','value'])&&validText(i.label,32)&&validText(i.value,110));
}
export function validTeachingPlan(p){
  return only(p,['description','steps'])&&validText(p.description,300)&&Array.isArray(p.steps)&&p.steps.length>=3&&p.steps.length<=5&&
    p.steps.every(s=>only(s,['description','formula','panel'])&&validText(s.description,360)&&(s.formula===undefined||validText(s.formula,160))&&validPanel(s.panel))&&
    new Set(p.steps.map(s=>JSON.stringify(s.panel.items))).size===p.steps.length&&new Set(p.steps.map(s=>s.description)).size===p.steps.length;
}
export function validateTemplateLesson(lesson){
  if(lesson?.engine!=='v3'||lesson.presentation!=='template'||typeof lesson.fallback!=='boolean'||!Array.isArray(lesson.steps)||lesson.steps.length<1||lesson.steps.length>7||
    !lesson.steps.every(s=>validPanel(s.panel)&&Array.isArray(s.objects)&&s.objects.length===0))throw new Error('Invalid structured lesson.');
  return lesson;
}

// JSON Schema for the provider. The runtime validator additionally rejects
// duplicate states, invalid kind-specific counts and all presentation fields.
const str={type:'string'};
export const teachingResponseSchema={type:'object',properties:{description:str,steps:{type:'array',minItems:3,maxItems:5,items:{type:'object',properties:{description:str,formula:str,panel:{type:'object',properties:{kind:{type:'string',enum:templateKinds.filter(k=>k!=='force')},heading:str,items:{type:'array',minItems:1,maxItems:4,items:{type:'object',properties:{label:str,value:str},required:['label','value']}}},required:['kind','heading','items']}},required:['description','panel']}}},required:['description','steps']};
