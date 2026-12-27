// Deterministic visual lesson for explicit cubic inflection-point questions.
// No eval, model-generated code, or inference of missing coefficients.
const GREEN='#285b45', INK='#203b30', BLUE='#396d96', GOLD='#bd8537', GRAY='#82978c';
const fmt = n => String(Number(n.toPrecision(7)));
function parseCubic(expression) {
  const input = expression.replace(/\s+/g,'').replace(/−|–/g,'-').replace(/³/g,'^3').replace(/²/g,'^2').replace(/\^\{([23])\}/g,'^$1').replace(/\*/g,'');
  const terms = input.match(/[+-]?[^+-]+/g);
  if (!terms || terms.join('')!==input) return null;
  const coefficients = [0,0,0,0];
  for (const term of terms) {
    const m=term.match(/^([+-]?)(\d+(?:\.\d+)?|\.\d+)?(?:x(?:\^([123]))?)?$/i);
    if (!m || (!m[2]&&!/x/i.test(term))) return null;
    const power=/x/i.test(term)?Number(m[3]||1):0;
    coefficients[power]+=(m[1]==='-'?-1:1)*Number(m[2]||1);
  }
  if (!coefficients[3] || coefficients.some(n=>!Number.isFinite(n)||Math.abs(n)>1e6)) return null;
  return coefficients;
}
function polynomial(coefficients) {
  return coefficients.map((c,i)=>[c,i]).reverse().filter(([c])=>c!==0).map(([c,p],i)=>{
    const mag=Math.abs(c), sign=c<0?(i?' − ':'−'):(i?' + ':'');
    return sign+(p?(mag===1?'':fmt(mag))+'x'+(['','','²','³'][p]):fmt(mag));
  }).join('')||'0';
}
const shape=(id,type,x,y,dimensions,color,label)=>({id,type,position:{x,y},dimensions,color,...(label?{label}:{})});
const text=(id,label,x,y,fontSize=19,color=INK)=>shape(id,'text',x,y,{fontSize},color,label);
const line=(id,x,y,dx,dy,color=GRAY,strokeWidth=2)=>shape(id,'line',x,y,{dx,dy,strokeWidth},color);
export function cubicInflectionLesson({question,context='',conceptId=''}) {
  if (!/inflection|concavity|concave|拐点|凹凸/i.test(question+' '+context)) return null;
  // Prefer the original missed question to an AI-written summary.
  const source=context.split('\n').find(row=>/^Question:/i.test(row)&&/(?:f\s*\(\s*x\s*\)|y)\s*=/i.test(row)) || question;
  const match=source.match(/(?:f\s*\(\s*x\s*\)|y)\s*=\s*([+\-−–\d.xX^{}²³* \t]+)/i);
  if (!match) return null;
  const tail=source.slice(match.index+match[0].length);
  if (/^\s*(?:[\/×÷(\[{^]|sin\b|cos\b|tan\b|log\b|ln\b|exp\b|sqrt\b)/i.test(tail) || (/^[a-z]/i.test(tail) && !/\s$/.test(match[1]))) return null;
  const co=parseCubic(match[1].trim().replace(/\.$/,'')); if(!co)return null;
  const [d,c,b,a]=co;
  const x0=-b/(3*a), f=x=>((a*x+b)*x+c)*x+d, y0=f(x0);
  if(!Number.isFinite(y0)||Math.abs(x0)>1e5||Math.abs(y0)>1e9)return null;
  const span=Math.max(2, Math.min(8,Math.sqrt(Math.abs((3*a*x0*x0+2*b*x0+c)/a))+1));
  const xs=Array.from({length:81},(_,i)=>x0-span+i*span/40);
  const ys=xs.map(f); const low=Math.min(...ys),high=Math.max(...ys);
  if(!Number.isFinite(low)||!Number.isFinite(high)||high-low<1e-8)return null;
  const x=xv=>70+(xv-(x0-span))/(2*span)*430;
  const y=yv=>350-(yv-low)/(high-low)*255;
  const cx=x(x0),cy=y(y0);
  const curve=(id,indices,color)=>shape(id,'polyline',0,0,{points:indices.map(i=>({x:x(xs[i]),y:y(ys[i])})),strokeWidth:4},color);
  const axisY=low<=0&&high>=0?y(0):350;
  const axisX=x0-span<=0&&x0+span>=0?x(0):70;
  const leftSign=a>0?'−':'+',rightSign=a>0?'+':'−';
  const equation=text('equation','f(x) = '+polynomial(co),400,34,24);
  const axes=[line('axis-x',70,axisY,430,0),line('axis-y',axisX,95,0,255),text('x-axis','x',515,axisY,15),text('y-axis','f(x)',axisX,75,15)];
  const whole=curve('curve',Array.from({length:81},(_,i)=>i),GREEN);
  const left=curve('curve-left',Array.from({length:41},(_,i)=>i),BLUE);
  const right=curve('curve-right',Array.from({length:41},(_,i)=>i+40),GOLD);
  const marker=shape('point','circle',cx,cy,{radius:6},GREEN);
  const guide=line('guide',cx,95,0,255,'#a3b8a9',2);
  const pointLabel=text('point-label','x = '+fmt(x0),cx,375,18,GREEN);
  const first=text('derivative-1',"f′(x) = "+polynomial([c,2*b,3*a]),650,130,19);
  const second=text('derivative-2',"f″(x) = "+polynomial([2*b,6*a]),650,190,19);
  const solve=text('solve',"f″(x) = 0",650,245,20);
  const solution=text('solution','x = '+fmt(x0),650,285,24,GREEN);
  const leftLabel=text('left-label',leftSign==='−'?'Concave down':'Concave up',165,405,18,BLUE);
  const rightLabel=text('right-label',rightSign==='+'?'Concave up':'Concave down',420,405,18,GOLD);
  const result=text('result','('+fmt(x0)+', '+fmt(y0)+')',650,340,23,GREEN);
  const step=(description,objects)=>({description,duration:4500,objects:[equation,...axes,...objects]});
  return {conceptId:conceptId||'cubic-inflection',title:'Finding the inflection point',description:'Find where the cubic changes concavity, then verify the point on its graph.',renderer:'svg',steps:[
    step('The curve is the original cubic. An inflection point is where concavity changes, not necessarily where the slope is zero.',[whole]),
    step('Differentiate twice. The second derivative is '+polynomial([2*b,6*a])+'.',[whole,first,second]),
    step('Solve f″(x) = 0: x = '+fmt(x0)+'. This is a candidate; check for a sign change.',[whole,first,second,solve,solution,guide,pointLabel,marker]),
    step('The second derivative changes from '+leftSign+' to '+rightSign+' at x = '+fmt(x0)+'. The inflection point is ('+fmt(x0)+', '+fmt(y0)+').',[left,right,first,second,solve,solution,guide,marker,pointLabel,leftLabel,rightLabel,result])
  ]};
}

// Rose curves r = a cos(nθ) or a sin(nθ): compute geometry and the one-petal
// integral from the original question. Unsupported forms fall back to the AI.
function gcd(a,b){while(b){[a,b]=[b,a%b]}return Math.abs(a)}
function piRatio(num,den){
  const sign=num<0?'−':'',d=gcd(Math.abs(num),den), p=Math.abs(num)/d,q=den/d
  if(!p)return '0'
  return sign+(p===1?'':p)+'π'+(q===1?'':'/'+q)
}
function parseRose(source) {
  const s=source.replace(/\\theta\b/gi,'θ').replace(/(?<![A-Za-z])theta\b/gi,'θ').replace(/\\(?:cos|sin)\b/g,m=>m.slice(1))
    .replace(/\\(?:cdot|times)\b/g,'·').replace(/−|–/g,'-')
  const match=s.match(/\br\s*=\s*(\d+(?:\.\d{1,3})?)\s*[*·×]?\s*(cos|sin)\s*\(\s*(\d+)\s*[*·×]?\s*θ\s*\)/i)
  if(!match)return null
  const tail=s.slice(match.index+match[0].length)
  if(/^\s*(?:[+\-*/×·÷^]|\d|[a-z]\s*\()/i.test(tail))return null
  const a=Number(match[1]), n=Number(match[3])
  if(!(a>0&&a<=1000&&n>=2&&n<=8))return null
  const decimal=match[1].split('.')[1]?.length||0, scale=10**decimal, aInt=Math.round(a*scale)
  return {a,n,kind:match[2].toLowerCase(),aInt,scale}
}
function answeredPiRatio(context) {
  const line=context.split('\n').find(row=>/^I answered:/i.test(row))
  if(!line)return null
  const raw=line.replace(/^I answered:\s*/i,'').trim().replace(/\\pi|\bpi\b/gi,'π').replace(/\s|\*|·|×/g,'')
  const m=raw.match(/^(\d+(?:\.\d+)?)?π(?:\/(\d+(?:\.\d+)?))?$/)
  if(!m||Number(m[2]||1)===0)return null
  return {raw,multiple:Number(m[1]||1)/Number(m[2]||1)}
}
export function polarRoseAreaLesson({question,context='',conceptId=''}) {
  const source=context.split('\n').find(row=>/^Question:/i.test(row)&&/\br\s*=/i.test(row))||question
  // Do not silently solve a different task, such as total area or an intersection.
  if(!/area/i.test(source)||!/\b(?:one|a|single|each)\s+(?:rose\s+)?(?:petal|loop)\b|\barea\s+of\s+(?:the\s+)?petal\b|\bpetal\s+area\b/i.test(source)||
     /\b(?:total|entire|all petals|between|outside|intersection|overlap)\b/i.test(source))return null
  const parsed=parseRose(source);if(!parsed)return null
  const {a,n,kind,aInt,scale}=parsed
  const fn=kind==='cos'?Math.cos:Math.sin
  const lo=kind==='cos'?-Math.PI/(2*n):0, hi=kind==='cos'?Math.PI/(2*n):Math.PI/n
  const loLabel=kind==='cos'?piRatio(-1,2*n):'0', hiLabel=kind==='cos'?piRatio(1,2*n):piRatio(1,n)
  const petals=n%2===0?2*n:n
  const area=piRatio(aInt*aInt,4*n*scale*scale)
  const equation='r = '+fmt(a)+' '+kind+'('+n+'θ)'
  const cx=400,cy=225,size=168
  const axes=[line('axis-x',cx-size-38,cy,2*size+76,0,'#6d8275',1.6),line('axis-y',cx,cy-size-29,0,2*size+58,'#6d8275',1.6),
    text('x-axis','x',cx+size+49,cy,16),text('y-axis','y',cx,cy-size-42,16)]
  function point(t, radiusScale=1){
    const r=fn(n*t)*size*radiusScale
    return Math.abs(r)<1e-9?{x:0,y:0}:{x:r*Math.cos(t),y:-r*Math.sin(t)}
  }
  function petal(index,color,fillOpacity=0) {
    const start=lo+index*Math.PI/n
    const points=Array.from({length:65},(_,i)=>point(start+i*Math.PI/n/64))
    return shape('petal-'+index,'polyline',cx,cy,{points,strokeWidth:index===0?3.5:2,fillOpacity},color)
  }
  const all=Array.from({length:petals},(_,i)=>petal(i,'#365d49'))
  const focus=()=>[...all.slice(1),petal(0,GREEN,.2)]
  const boundary=(id,t,label,offset)=>{
    const len=size*.97
    const x=len*Math.cos(t), y=-len*Math.sin(t)
    return [line(id,cx,cy,x,y,GOLD,2.4),text(id+'-label','θ = '+label,cx+x+offset[0],cy+y+offset[1],17,GOLD)]
  }
  const limits=[...boundary('start-ray',lo,loLabel,[-12,16]),...boundary('end-ray',hi,hiLabel,[12,-16])]
  const tip=point((lo+hi)/2)
  const tipMarker=shape('petal-tip','circle',cx+tip.x,cy+tip.y,{radius:4},GREEN)
  const tipLabel=text('tip-label','r = '+fmt(a),cx+tip.x+(kind==='cos'?35:20),cy+tip.y+18,18,GREEN)
  const sector=()=>{
    const t=lo+(hi-lo)*.64
    const span=(hi-lo)*.045
    const points=[{x:0,y:0},...Array.from({length:12},(_,i)=>point(t-span+2*span*i/11)),{x:0,y:0}]
    return shape('thin-sector','polyline',cx,cy,{points,strokeWidth:1.5,fillOpacity:.62},GOLD)
  }
  const selected=answeredPiRatio(context)
  const onePetalMultiple=a*a/(4*n)
  const wasWhole=selected && Math.abs(selected.multiple-onePetalMultiple*petals)<1e-9 && petals>1
  const finalExplanation=wasWhole
    ? 'Your answer '+selected.raw+' is the area of all '+petals+' petals. The question asks for only one petal, so divide the total by '+petals+'.'
    : 'The area of one petal is '+area+'. Use only the interval that traces this petal exactly once, and keep the factor ½.'
  const step=(description,formula,objects)=>({description,formula,duration:5000,objects:[...axes,...objects]})
  return {conceptId:conceptId||'polar-rose-area',title:'Area of one rose petal',description:equation+' — trace one petal, identify its limits, then integrate.',renderer:'svg',steps:[
    step('This is the actual polar curve. It has '+petals+' petals; the maximum distance from the origin is '+fmt(a)+'.',equation,all),
    step('One petal begins and ends at the origin where r = 0. The highlighted petal is traced once between these two angles.',loLabel+' ≤ θ ≤ '+hiLabel,[...focus(),...limits,tipMarker,tipLabel]),
    step('A thin polar sector has area dA = ½r² dθ. Add these sectors over the highlighted petal only. Integrating '+kind+'² over this interval gives π/'+(2*n)+'.','A = ½ ∫ '+fmt(a*a)+' '+kind+'²('+n+'θ) dθ,   θ ∈ ['+loLabel+', '+hiLabel+']',[...focus(),...limits,sector()]),
    step(finalExplanation,'A = '+area,[...focus(),...limits,tipMarker,tipLabel])
  ]}
}
