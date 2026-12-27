import {mechanicsPlan} from '../frontend/animations/mechanics.js';
import {energyPlan} from '../frontend/animations/energyModel.js';
import {evidencePlan} from '../frontend/animations/offlineReview.js';
import {kinematicsPlan} from '../frontend/animations/kinematics.js';
import {rollingPlan} from '../frontend/animations/rollingLesson.js';
import {vectorResult,sampleFunction} from '../frontend/animations/diagramMath.js';
import {normalizeExpression} from '../frontend/shared/mathExpression.js';
import {validTeachingPlan,validPanel,diagramKinds,isPlaceholderFlow} from '../frontend/animations/templateContract.js';
import {createHash} from 'node:crypto';
const trim=(s,n)=>[...String(s||'').trim()].slice(0,n).join('');
const item=(label,value)=>({label,value});
const panel=(kind,heading,items,data)=>({kind,heading,items,...(data?{data}:{})});
const step=(kind,heading,items,description,formula,data)=>({panel:panel(kind,heading,items,data),description,...(formula?{formula}:{})});
export function titleFor(question){
  return trim(question.match(/^Explain (.+?) in a short visual lesson/i)?.[1]||question,100)||'Concept review';
}
function quizEvidence(context){
  const matches=[...context.matchAll(/^Question:\s*(.+)\nI answered:\s*(.+)\nCorrect:\s*(.+)/gm)];
  return matches.slice(0,2).map(m=>({question:trim(m[1],350),selected:trim(m[2],110),expected:trim(m[3],110),fullExpected:trim(m[3],350)}));
}
function answerSteps(context){
  return quizEvidence(context).map(e=>step('comparison','Return to your quiz',[item('Your answer',e.selected),item('Quiz answer key',e.expected)],
    trim(e.question+' — The quiz answer key gives: '+e.fullExpected,500)));
}
// The provider occasionally returns extra properties, missing optional
// fields, oversized labels, or a partial storyboard. Keep meaningful text and
// valid semantic diagrams, never raw geometry. Invalid data becomes a guided
// step and is sent back for repair rather than throwing away all useful work.
export function normalizeTeachingPlan(raw){
  if(!raw||!Array.isArray(raw.steps))return null;
  const steps=[];
  const allowed={
    plot:['expression','xMin','xMax'],vector:['matrix','vector'],motion:['left','right','mass','velocity','duration'],
    rolling:['first','second','angle','length','radius','phase'],projectile:['speed','angle','height','phase','symbolic'],spring:['phase'],scatter:['phase'],collision:['phase','ramp'],
    pendulum:['length','amplitude'],wave:['amplitude','wavelength','frequency'],energy:['mass','height','speed','angle','phase'],
    flow:['nodes','links','focus'],bars:['values','unit']
  };
  for(const s of raw.steps.slice(0,5)){
    if(!s||typeof s.description!=='string'||!s.description.trim())continue;
    const p=s.panel||{};
    if(p.kind==='flow'&&isPlaceholderFlow(p.data))continue;
    const heading=trim(p.heading||s.heading||s.title||s.description,70),description=trim(s.description,360);
    const items=Array.isArray(p.items)?p.items.slice(0,4).filter(i=>typeof i?.label==='string'&&typeof i?.value==='string'&&i.label.trim()&&i.value.trim()).map(i=>item(trim(i.label,32),trim(i.value,110))):[];
    let kind=p.kind, data;
    if(allowed[kind]&&p.data&&typeof p.data==='object'){
      data=Object.fromEntries(allowed[kind].filter(k=>Object.hasOwn(p.data,k)).map(k=>[k,p.data[k]]));
      if(kind==='flow'){
        if(Array.isArray(data.nodes))data.nodes=data.nodes.map(n=>({label:trim(n?.label,24),...(typeof n?.detail==='string'&&n.detail.trim()?{detail:trim(n.detail,36)}:{})}));
        if(Array.isArray(data.links))data.links=data.links.map(l=>({from:l?.from,to:l?.to,label:trim(l?.label,22)}));
      }
      if(kind==='bars'&&Array.isArray(data.values))data.values=data.values.map(v=>({label:trim(v?.label,20),amount:v?.amount}));
    }
    let panel={kind,heading,items:items.length?items:[item('Focus',trim(heading,110))],...(data?{data}:{})};
    if(!validPanel(panel)){
      panel={kind:'guided',heading,items:items.slice(0,2).length?items.slice(0,2):[item('Focus',trim(description,110))]};
    }
    if(!validPanel(panel))continue;
    const formula=typeof s.formula==='string'&&s.formula.trim()?trim(s.formula,160):undefined;
    if(steps.some(q=>q.description===description))continue;
    steps.push({description,panel,...(formula?{formula}:{})});
  }
  if(steps.length<3)return null;
  const description=trim(raw.description||raw.title||steps[0].description,300);
  return {description,steps};
}
export function matchesTopic(input,plan){
  const title=input.question.match(/^Explain (.+?) in a short visual lesson/i)?.[1];
  if(!title)return true;
  const ignore=new Set(['the','and','for','with','from','how','using','basic','core','concept','principle','introduction','application','rule','process','finding','correctly']);
  const tokens=(v)=>(String(v).toLowerCase().match(/[a-z]{3,}/g)||[]).filter(w=>!ignore.has(w)).map(w=>w.replace(/s$/,''));
  const expected=tokens(title),actual=tokens(JSON.stringify(plan));
  const overlaps=(a,b)=>a.filter(w=>b.some(v=>v===w||(w.length>=5&&v.startsWith(w))));
  if(!expected.length||overlaps(expected,actual).length)return true;
  // A concept title may be abstract, whereas a correct response refers to the
  // actual example (e.g. 'eigenspace' -> 'matrix', 'eigenvector', 'null space').
  const evidence=(input.context||'').split('\n').filter(l=>/^(Question|Correct|Explanation):/.test(l)).join(' ');
  const contextTokens=[...new Set(tokens(evidence))].filter(w=>w.length>=4&&!['question','correct','answer','explanation','which','what','following','given','choose','select','value','result','option','equal','find','because','statement','number','about'].includes(w));
  return overlaps(contextTokens,actual).length>=Math.min(2,contextTokens.length)&&contextTokens.length>=2;
}
export function compileTemplate(input,plan,{fallback=false,includeQuiz=true}={}){
  if(!fallback&&!validTeachingPlan(plan))throw Error('Invalid teaching plan');
  const hasDiagram=plan.steps.some(s=>diagramKinds.includes(s.panel.kind));
  const steps=[...plan.steps,...(includeQuiz&&!hasDiagram?answerSteps(input.context||''):[])];
  if(!steps.length||!steps.every(s=>validPanel(s.panel)))throw Error('Invalid panel');
  return {engine:'v3',presentation:'template',fallback,conceptId:input.conceptId||'v3-'+createHash('sha256').update(input.question).digest('hex').slice(0,16),title:titleFor(input.question),description:plan.description,renderer:'svg',
    steps:steps.map(s=>({...s,duration:Math.min(10000,Math.max(4000,2000+s.description.length*34)),objects:[]}))};
}
export function fallbackLesson(input){
  return compileTemplate(input,evidencePlan(input),{fallback:true,includeQuiz:false});
}
// Curated concrete examples. Never execute user or model code; these are
// teaching simulations, explicitly distinguished from an unseen quiz snippet.
export function curatedTemplate(input){
  const topic=titleFor(input.question);
  let plan=mechanicsPlan(input)||rollingPlan(input)||kinematicsPlan(input)||energyPlan(input);
  if(plan)return compileTemplate(input,plan);
  if(/constructors?\b/i.test(topic)&&/destructors?\b/i.test(topic)){
    plan={description:'C++ example: a Buffer owns a dynamically allocated array. Follow the object and its resource through their lifetimes.',steps:[
      step('state','Before construction',[item('Buffer object','Not alive'),item('Heap array','Not allocated')],'Entering a scope prepares storage for Buffer b. The constructor will initialize its members.'),
      step('state','Constructor runs',[item('Object b','data → array'),item('Heap array','new int[3]{1,2,3}')],'The constructor initializes data with the address of a newly allocated array. The object now owns this resource.','Buffer() : data(new int[3]{1,2,3}) {}'),
      step('state','Object is in use',[item('Object b','data[0] = 9'),item('Heap array','[9, 2, 3]')],'The object is alive; changing data[0] updates the owned array. The constructor does not run again for this assignment.'),
      step('state','Destructor runs',[item('Object b','Lifetime ends'),item('Heap array','Released by delete[]')],'When b leaves its scope, its destructor releases the owned array. This is a resource-owning example; not every destructor manually frees memory.','~Buffer() { delete[] data; }')
    ]};
  }else if(/linked list/i.test(topic)&&/insert/i.test(topic)){
    plan={description:'Singly linked list insertion example: insert X between A and B without losing the rest of the list.',steps:[
      step('sequence','Original list',[item('A','next → B'),item('B','next → nullptr')],'A points to B. The new node X is separate.'),
      step('state','Preserve the next link',[item('A','next → B'),item('X','next → B'),item('B','next → nullptr')],'Set X.next to A.next first, preserving the address of B.','X->next = A->next;'),
      step('sequence','Connect the new node',[item('A','next → X'),item('X','next → B'),item('B','next → nullptr')],'Change A.next to X. Following links now visits A, X, B.','A->next = X;')
    ]};
  }else if(/balanced forces|force[s]? in balance|newton.s first law/i.test(topic)){
    plan={description:'Interactive example: a 2 kg block on a frictionless horizontal surface. Follow its motion while the applied horizontal forces change.',steps:[
      step('motion','Balanced forces: initially at rest',[item('Net force','0 N'),item('Initial velocity','0 m/s')],'Equal opposing forces cancel. Starting from rest, the block stays still.','ΣFₓ = 0 N; a = 0 m/s²',{left:5,right:5,mass:2,velocity:0,duration:2}),
      step('motion','Balanced forces: constant velocity',[item('Net force','0 N'),item('Initial velocity','1 m/s')],'The moving block slides with constant velocity. Zero acceleration does not mean zero velocity.','v = 1 m/s; Δx = vt',{left:5,right:5,mass:2,velocity:1,duration:2}),
      step('motion','Unbalanced forces: acceleration',[item('Net force','3 N right'),item('Acceleration','1.5 m/s²')],'An 8 N rightward force and a 5 N leftward force give a 3 N net force. A 2 kg block speeds up to the right.','a = (8 − 5)/2 = 1.5 m/s²',{left:5,right:8,mass:2,velocity:1,duration:2})
    ]};
  }
  if(!plan&&/matrix|linear transformation/i.test(topic)){
    const source=input.context||input.question;
    const m=source.match(/\[\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]\s*,\s*\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]\s*\]/);
    const v=source.match(/vector\s*(?:[A-Za-z]\s*=\s*)?\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)/i);
    if(m&&v){
      const matrix=m.slice(1).map(Number),vector=v.slice(1).map(Number),out=vectorResult(matrix,vector);
      if(out){
        const [a,b,c,d]=matrix,[x,y]=vector,[u,w]=out;
        const tuple=(n)=>'('+n.join(', ')+')';
        plan={description:'Plot the original vector, compute the two output coordinates, then visualize the actual matrix transformation.',steps:[
          step('vector','Original vector',[item('Input',tuple(vector))],'The sage-green arrow starts at the origin and ends at the given input vector.','v = '+tuple(vector),{matrix:[1,0,0,1],vector}),
          step('equation','Multiply each row',[item('First coordinate',a+' × '+x+' + '+b+' × '+y+' = '+u),item('Second coordinate',c+' × '+x+' + '+d+' × '+y+' = '+w)],'Each output coordinate is the dot product of a matrix row with the input vector.'),
          step('vector','Transform the vector',[item('Output',tuple(out))],'The dark wood-colored arrow moves from the original vector to the computed transformed vector. The intermediate motion is an illustration of the transformation, not a physical trajectory.','Tv = '+tuple(out),{matrix,vector})
        ]};
      }
    }
  }
  if(!plan&&/\b(?:graph|plot|sketch)\b/i.test(topic)){
    const source=(input.context||'').split('\n').find(l=>/^Question:/i.test(l))||input.question;
    const m=source.match(/(?:f\(x\)|y)\s*=\s*(.+?)(?:\s+(?:on|for|over|from|using|and)\b|[?.]$|$)/i);
    if(m){
      const expression=m[1].trim(),range=source.match(/(?:on|over)\s*\[\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\]/i);
      const xMin=range?Number(range[1]):-5,xMax=range?Number(range[2]):5;
      if(sampleFunction(expression,xMin,xMax)){
        const data={expression,xMin,xMax};
        plan={description:'Computed graph of the supplied function. Follow sampled points across the displayed interval.',steps:[
          step('plot','The original function',[item('Function',expression)],'The curve is calculated from the expression, rather than guessed by the AI.','y = '+expression,data),
          step('plot','Read the coordinates',[item('Displayed interval',xMin+' ≤ x ≤ '+xMax)],'As the marker moves from left to right, its y-coordinate is the function value at that x.',undefined,data),
          step('plot','Observe the curve',[item('Trace','Calculated function values')],'Follow the shape over the displayed interval. Breaks represent values omitted near discontinuities or beyond the visible range.',undefined,data)
        ]};
      }
    }
  }
  if(!plan&&/historical timeline|chronological order/i.test(topic)&&/1990.*2010.*2020|historical timeline/i.test(topic+' '+input.context)){
    plan={description:'Example: arrange three years from earliest to latest.',steps:[
      step('timeline','Find the earliest year',[item('1990','Earliest')],'Compare the numerical year values. 1990 comes before 2010 and 2020.'),
      step('timeline','Add the next year',[item('1990','First'),item('2010','Second')],'2010 is later than 1990 but earlier than 2020.'),
      step('timeline','Complete the chronology',[item('1990','First'),item('2010','Second'),item('2020','Third')],'The order is oldest to newest.','1990 < 2010 < 2020')
    ]};
  }
  if(!plan&&/^photosynthesis(?: process)?$/i.test(topic)){
    plan={description:'The net chemical equation for photosynthesis. Track the inputs, light energy, and products.',steps:[
      step('reaction','Inputs and products',[item('Reactants','6 CO₂ + 6 H₂O'),item('Products','C₆H₁₂O₆ + 6 O₂')],'Plants use light energy to make carbohydrate from carbon dioxide and water. Oxygen is released.'),
      step('comparison','Count carbon atoms',[item('Reactants','6 carbon atoms'),item('Products','6 carbon atoms')],'Carbon is conserved: six carbon dioxide molecules provide six carbon atoms in glucose.'),
      step('state','Check the balanced equation',[item('Hydrogen','12 → 12 atoms'),item('Oxygen','18 → 18 atoms')],'The net equation conserves carbon, hydrogen, and oxygen atoms. Light provides energy; it is not an atom source.','6 CO₂ + 6 H₂O → C₆H₁₂O₆ + 6 O₂')
    ]};
  }
  if(plan&&/linked list/i.test(topic)&&/insert/i.test(topic)){
    const layouts=[{nodes:[{label:'A'},{label:'B'},{label:'X',detail:'new node'}],links:[{from:0,to:1,label:'next'}],focus:2},
      {nodes:[{label:'A'},{label:'X'},{label:'B'}],links:[{from:0,to:2,label:'next'},{from:1,to:2,label:'X.next'}],focus:1},
      {nodes:[{label:'A'},{label:'X'},{label:'B'}],links:[{from:0,to:1,label:'next'},{from:1,to:2,label:'next'}],focus:1}];
    plan.steps.forEach((s,i)=>{s.panel={...s.panel,kind:'flow',data:layouts[i]}});
  }
  if(plan&&/constructors?\b/i.test(topic)&&/destructors?\b/i.test(topic)){
    const labels=[['Storage','Array absent','prepare'],['Buffer b','Heap array','owns'],['Buffer b','[9, 2, 3]','updates'],['Buffer ends','Array released','delete[]']];
    plan.steps.forEach((s,i)=>{const [a,b,rel]=labels[i];s.panel={...s.panel,kind:'flow',data:{nodes:[{label:a},{label:b}],links:[{from:0,to:1,label:rel}],focus:1}}});
  }
  if(plan&&/historical timeline/i.test(topic)){
    plan.steps.forEach((s,i)=>{s.panel={...s.panel,kind:'flow',data:{nodes:[{label:'1990'},{label:'2010'},{label:'2020'}],links:[{from:0,to:1,label:'20 years later'},{from:1,to:2,label:'10 years later'}],focus:i}}});
  }
  if(plan&&/^photosynthesis(?: process)?$/i.test(topic)){
    const links=[{from:0,to:1,label:'light energy'},{from:1,to:2,label:'produces'}];
    plan.steps.forEach((s,i)=>{s.panel={...s.panel,kind:'flow',data:{nodes:[{label:'CO₂ + H₂O',detail:'Reactants'},{label:'Photosynthesis',detail:'Chloroplast'},{label:'Sugar + O₂',detail:'Products'}],links,focus:i}}});
  }
  return plan?compileTemplate(input,plan):null;
}

export function checkDiagramGrounding(input,plan,{reviewDerivedCurves=false}={}){
  const source=(input.context||'').split('\n').find(l=>/^Question:/i.test(l))||input.question;
  const known=source.match(/(?:f\(x\)|y)\s*=\s*(.+?)(?:\s+(?:on|for|over|from|using|and|at)\b|[,;]|[?.]$|$)/i)?.[1];
  for(const s of plan.steps||[]){
    if(s.panel?.kind==='plot'&&s.panel.data){
      const expr=s.panel.data.expression;
      if(known&&normalizeExpression(known)!==normalizeExpression(expr)&&!reviewDerivedCurves){
        // The model may have generated a derivative or an unrelated curve;
        // keep the textual worked step but do not show an unverified graph.
        s.panel={kind:'guided',heading:s.panel.heading,items:s.panel.items.slice(0,2)};
      }else if(!known)s.panel.heading=('Example: '+s.panel.heading).slice(0,70);
    }
    if(['motion','vector','rolling','projectile','pendulum','wave','energy','bars'].includes(s.panel?.kind))s.panel.heading=('Example: '+s.panel.heading).slice(0,70);
  }
  return plan;
}
