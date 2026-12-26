// Safe expression parser and symbolic differentiation for finite 0/0 limits.
// Unsupported or ambiguous inputs go to the general lesson generator.
const N=v=>({v}), X={x:true}, isN=n=>'v'in n;
function op(k,a,b){
  if(k==='+'&&isN(a)&&a.v===0)return b;
  if(k==='+'&&isN(b)&&b.v===0)return a;
  if(k==='-'&&isN(b)&&b.v===0)return a;
  if(k==='*'&&((isN(a)&&a.v===0)||(isN(b)&&b.v===0)))return N(0);
  if(k==='*'&&isN(a)&&a.v===1)return b;
  if(k==='*'&&isN(b)&&b.v===1)return a;
  if(k==='^'&&isN(b)&&b.v===1)return a;
  if(k==='^'&&isN(b)&&b.v===0)return N(1);
  if(isN(a)&&isN(b)){const v=calculate(k,a.v,b.v);if(Number.isFinite(v))return N(v)}
  return {k,a,b};
}
const fns={sin:Math.sin,cos:Math.cos,tan:Math.tan,exp:Math.exp,ln:Math.log,sqrt:Math.sqrt};
function calculate(k,a,b){return k==='+'?a+b:k==='-'?a-b:k==='*'?a*b:k==='/'?a/b:a**b}
function parse(s){
  s=s.replace(/[−–]/g,'-').replace(/[·×]/g,'*').replace(/÷/g,'/').replace(/[²³⁴⁵⁶⁷⁸⁹⁰¹]+/g,m=>'^'+[...m].map(c=>'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('')).replace(/π/g,'pi').replace(/\s/g,'').toLowerCase();
  const ts=s.match(/\d+(?:\.\d+)?|\.\d+|sin|cos|tan|exp|sqrt|ln|pi|e|x|[()+*/^-]/g);
  if(!ts||ts.join('')!==s||ts.length>65)throw Error('unsupported expression');
  let i=0;
  function atom(){const t=ts[i++];if(t==='('){const a=sum();if(ts[i++]!==')')throw Error();return a}if(t==='x')return X;if(t==='pi'||t==='e')return N(t==='pi'?Math.PI:Math.E);if(t in fns){if(ts[i++]!=='(')throw Error();const a=sum();if(ts[i++]!==')')throw Error();return {k:t,a}}if(t&&/^\d|^\./.test(t))return N(Number(t));throw Error()}
  function power(){const a=atom();if(ts[i]==='^'){i++;return op('^',a,unary())}return a}
  function unary(){if(ts[i]==='-'){i++;return op('*',N(-1),unary())}if(ts[i]==='+'){i++;return unary()}return power()}
  function product(){let a=unary();while(ts[i]&&(/[*/]/.test(ts[i])||/^(?:\d|\.|x|e|pi|\(|sin|cos|tan|exp|sqrt|ln)/.test(ts[i]))){const k=/^[*/]$/.test(ts[i])?ts[i++]:'*';a=op(k,a,unary())}return a}
  function sum(){let a=product();while(ts[i]==='+'||ts[i]==='-'){const k=ts[i++];a=op(k,a,product())}return a}
  const result=sum();if(i!==ts.length)throw Error();return result;
}
function val(n,x){if(isN(n))return n.v;if(n.x)return x;if(n.k in fns)return fns[n.k](val(n.a,x));return calculate(n.k,val(n.a,x),val(n.b,x))}
function derivative(n){
  if(isN(n))return N(0);if(n.x)return N(1);
  const {k,a,b}=n,d=derivative(a),m=(a,b)=>op('*',a,b),p=(a,b)=>op('^',a,b),q=(a,b)=>op('/',a,b);
  if(k==='+'||k==='-')return op(k,d,derivative(b));
  if(k==='*')return op('+',m(d,b),m(a,derivative(b)));
  if(k==='/')return q(op('-',m(d,b),m(a,derivative(b))),p(b,N(2)));
  if(k==='^'&&isN(b))return m(m(b,p(a,N(b.v-1))),d);
  if(k==='^'&&isN(a)&&a.v>0)return m(m(n,N(Math.log(a.v))),derivative(b));
  if(k==='sin')return m({k:'cos',a},d);
  if(k==='cos')return m(m(N(-1),{k:'sin',a}),d);
  if(k==='tan')return q(d,p({k:'cos',a},N(2)));
  if(k==='exp')return m(n,d);
  if(k==='ln')return q(d,a);
  if(k==='sqrt')return q(d,m(N(2),n));
  throw Error();
}
const fmt=n=>String(Number(n.toPrecision(7))).replace('-','−');
function fraction(n){for(let d=1;d<=48;d++){let p=Math.round(n*d);if(Math.abs(p/d-n)<1e-10)return d===1?fmt(p):fmt(p)+'/'+d}return '≈ '+fmt(n)}
const obj=(id,type,x,y,dimensions,color,label)=>({id,type,position:{x,y},dimensions,color,...(label?{label}:{})});
const text=(id,label,x,y)=>obj(id,'text',x,y,{fontSize:19},'#203b30',label);
const line=(id,x,y,dx,dy,color='#82978c')=>obj(id,'line',x,y,{dx,dy,strokeWidth:2},color);
export function finiteLimitLesson({question,context='',conceptId=''}) {
  const source=context.split('\n').find(s=>/^Question:.*(?:limit|lim)/i.test(s))||question;
  const match=source.match(/(?:limit\s+as\s+x\s+approaches\s+|lim\s*[_({ ]*x\s*(?:→|->)\s*)([+-]?\d+(?:\.\d+)?)\s*(?:[)}]\s*)?(?:of\s+)?(.+?)(?:\s+using\b|\s+by\b|\s+with\b|[?]$|\.$|$)/i);
  if(!match)return null;
  try {
    const at=Number(match[1]), expression=match[2].trim(), ast=parse(expression);
    if(ast.k!=='/'||Math.abs(at)>100)return null;
    let a=ast.a,b=ast.b;const rows=[];
    for(let order=0;order<=4;order++){
      const av=val(a,at),bv=val(b,at);
      if(!Number.isFinite(av)||!Number.isFinite(bv))return null;
      rows.push({order,av,bv});
      if(Math.abs(bv)>1e-9)break;
      if(Math.abs(av)>1e-9||order===4)return null;
      a=derivative(a);b=derivative(b);
    }
    if(rows.length<2)return null;
    const last=rows.at(-1),answer=last.av/last.bv;if(!Number.isFinite(answer))return null;
    // Independently check both sides approach the computed ratio and avoid cancellation near the hole.
    for(const delta of [-.01,-.005,.005,.01]){const v=val(ast,at+delta);if(!Number.isFinite(v)||Math.abs(v-answer)>.1*Math.max(1,Math.abs(answer)))return null}
    const span=.9, sides=[-1,1].map(sign=>Array.from({length:49},(_,i)=>{const x=at+sign*(.012+(span-.012)*i/48);return {x,y:val(ast,x)}}));
    if(sides.flat().some(p=>!Number.isFinite(p.y)))return null;
    let low=Math.min(answer,...sides.flat().map(p=>p.y)),high=Math.max(answer,...sides.flat().map(p=>p.y));
    const padding=Math.max((high-low)*.12,Math.abs(answer)*.015,.001);low-=padding;high+=padding;
    const sx=x=>55+(x-at+span)/(2*span)*460,sy=y=>340-(y-low)/(high-low)*235;
    const curve=(points,id)=>obj(id,'polyline',0,0,{points:points.map(p=>({x:sx(p.x),y:sy(p.y)})),strokeWidth:4},'#316a4c');
    const cx=sx(at),cy=sy(answer);
    const axes=[line('bottom',55,340,460,0),line('left-edge',55,105,0,235),line('approach',cx,105,0,235,'#b7a16e'),text('x-label','x = '+fmt(at),cx,365),text('y-label','f(x)/g(x)',130,80),line('limit-guide',55,cy,460,0,'#b7a16e'),text('limit-height',fmt(answer),105,cy-20)];
    const curves=[curve(sides[0],'left-curve'),curve(sides[1],'right-curve')];
    const hole=obj('hole','circle',cx,cy,{radius:6},'#f5eedc');
    const primes=['','′','″','‴','⁽⁴⁾'];
    const steps=rows.map(({order,av,bv})=>{
      const values='f'+primes[order]+'('+fmt(at)+') = '+fmt(av)+'; g'+primes[order]+'('+fmt(at)+') = '+fmt(bv);
      const done=order===last.order;
      return {duration:4200,description:order===0?'For '+expression+', both numerator and denominator approach zero. 0/0 is indeterminate, not the answer.':done?'The differentiated denominator is nonzero. The ratio gives the limit; both branches approach the same height.':'The differentiated ratio still gives 0/0. Apply L’Hôpital’s rule again.',formula:values+(done?' → '+fraction(answer):' → 0/0'),objects:[...axes,...curves,hole,text('stage',order===0?'Substitute':done?'Limit = '+fraction(answer):'Differentiate '+order+(order===1?' time':' times'),650,155),text('numerator','f'+primes[order]+' = '+fmt(av),650,215),text('denominator','g'+primes[order]+' = '+fmt(bv),650,270)]};
    });
    return {conceptId:conceptId||'finite-limit',title:'Limits and L’Hôpital’s rule',description:'Follow the original ratio as x approaches '+fmt(at)+'. Differentiate numerator and denominator until the indeterminate form is resolved.',renderer:'svg',steps};
  } catch {return null}
}
