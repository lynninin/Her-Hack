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
export function normalizeExpression(s){return s.replace(/[−–]/g,'-').replace(/[·×]/g,'*').replace(/÷/g,'/').replace(/[²³⁴⁵⁶⁷⁸⁹⁰¹]+/g,m=>'^'+[...m].map(c=>'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('')).replace(/π/g,'pi').replace(/\s/g,'').toLowerCase();
}
export function parse(s,{simplify=true}={}){
  const make=(k,a,b)=>simplify?op(k,a,b):({k,a,b});
  s=normalizeExpression(s);
  const ts=s.match(/\d+(?:\.\d+)?|\.\d+|sin|cos|tan|exp|sqrt|ln|pi|e|x|[()+*/^-]/g);
  if(!ts||ts.join('')!==s||ts.length>65)throw Error('unsupported expression');
  let i=0;
  function atom(){const t=ts[i++];if(t==='('){const a=sum();if(ts[i++]!==')')throw Error();return a}if(t==='x')return X;if(t==='pi'||t==='e')return N(t==='pi'?Math.PI:Math.E);if(t in fns){if(ts[i++]!=='(')throw Error();const a=sum();if(ts[i++]!==')')throw Error();return {k:t,a}}if(t&&/^\d|^\./.test(t))return N(Number(t));throw Error()}
  function power(){const a=atom();if(ts[i]==='^'){i++;return make('^',a,unary())}return a}
  function unary(){if(ts[i]==='-'){i++;return make('*',N(-1),unary())}if(ts[i]==='+'){i++;return unary()}return power()}
  function product(){let a=unary();while(ts[i]&&(/[*/]/.test(ts[i])||/^(?:\d|\.|x|e|pi|\(|sin|cos|tan|exp|sqrt|ln)/.test(ts[i]))){const k=/^[*/]$/.test(ts[i])?ts[i++]:'*';a=make(k,a,unary())}return a}
  function sum(){let a=product();while(ts[i]==='+'||ts[i]==='-'){const k=ts[i++];a=make(k,a,product())}return a}
  const result=sum();if(i!==ts.length)throw Error();return result;
}
export function val(n,x){if(isN(n))return n.v;if(n.x)return x;if(n.k in fns)return fns[n.k](val(n.a,x));return calculate(n.k,val(n.a,x),val(n.b,x))}
export function derivative(n){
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
