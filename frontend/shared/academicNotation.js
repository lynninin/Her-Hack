// Display-only formatting. Keep canonical quiz answers, code and AI payloads unchanged.
const SUPER = Object.fromEntries(Array.from('0123456789+-=()abdefghijklmnoprstuvwxyz').map((c,i)=>[c,Array.from('⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ᵃᵇᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ')[i]]))
const SUB = Object.fromEntries(Array.from('0123456789+-=()aehijklmnoprstuvx').map((c,i)=>[c,Array.from('₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ')[i]]))
const GREEK = {alpha:'α',beta:'β',gamma:'γ',delta:'δ',epsilon:'ε',zeta:'ζ',eta:'η',theta:'θ',iota:'ι',kappa:'κ',lambda:'λ',mu:'μ',nu:'ν',xi:'ξ',pi:'π',rho:'ρ',sigma:'σ',tau:'τ',upsilon:'υ',phi:'φ',chi:'χ',psi:'ψ',omega:'ω',Delta:'Δ',Gamma:'Γ',Theta:'Θ',Lambda:'Λ',Xi:'Ξ',Pi:'Π',Sigma:'Σ',Phi:'Φ',Psi:'Ψ',Omega:'Ω'}
const greekWords = Object.keys(GREEK).join('|')
const mapped = (value, map) => [...value].every(c=>map[c]) ? [...value].map(c=>map[c]).join('') : null
const chemElements = new Set('H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' '))
const isChemFormula = token => {
  const parts = token.match(/[A-Z][a-z]?\d*|[()\[\]]\d*/g)
  return parts && parts.join('') === token && parts.some(p=>/\d/.test(p)) && parts.every(p=>/^[()\[\]]/.test(p)||chemElements.has(p.replace(/\d+$/,'')))
}
const codeSubject = subject => /computer science|programming|software|coding|c\+\+|\b(?:ece\s*150|javascript|python)\b/i.test(subject)
const scienceSubject = subject => /mathematics|math|calculus|algebra|statistics|physics|mechanics|chemistry|biology|engineering|\bece\s*105\b/i.test(subject)
const chemistrySubject = subject => /chemistry|biolog|biochem/i.test(subject)
const unmistakableMath = /\\(?:int|frac|sqrt|sum|lim|ln|log|sin|cos|tan|exp|pi|theta|cdot|times|leq|geq)(?=\b|_)|(?:\b(?:integral|int|sqrt|sum|lim)\s*(?:_\s*|\())|[∫π√∑]|[a-z0-9)]\s*\^\s*(?:\{[^{}]+\}|[-+]?\d+)|\b(?:pi|theta|omega|lambda)\s*[*\/]|[*\/]\s*(?:pi|theta|omega|lambda)\b|\bf\s*['′″]*\(x\)\s*=/i
const obviousCode = /\b(?:std::|nullptr|malloc\(|printf\(|cout\s*<<|#include|public:|return\s+|int\s+[a-zA-Z_]\w*\s*=)|\w+\s*->\s*\w+\s*\(|\w+\.(?:next|push|pop)\b|\+\+|--|===|!==|&&|\|\|/
const bound = '(?:\\{([^{}]+)\\}|([+-]?\\d+|[a-zA-Z]))'
const integralBounds = new RegExp('\\b(?:int|integral)\\s*_\\s*'+bound+'\\s*\\^\\s*'+bound,'gi')
const vulgar = {'1/2':'½','1/3':'⅓','2/3':'⅔','1/4':'¼','3/4':'¾','1/5':'⅕','2/5':'⅖','3/5':'⅗','4/5':'⅘','1/6':'⅙','5/6':'⅚','1/8':'⅛','3/8':'⅜','5/8':'⅝','7/8':'⅞'}

function scientificSpan(text, subject) {
  if (codeSubject(subject) || obviousCode.test(text)) return text
  const science = scienceSubject(subject)
  const chem = chemistrySubject(subject)
  const strong = unmistakableMath.test(text) || /(?:→|->)\s*[+-]?(?:oo|inf(?:inity)?)(?![A-Za-z])/i.test(text)
  // Recognize familiar chemical tokens even if the uploaded subject is broad.
  if (chem || /\b(?:H2O|CO2|O2|N2|H2|CH4|H2SO4|Na2CO3|C6H12O6)\b/.test(text)) {
    if (chem) text = text.replace(/(?<![A-Za-z0-9])([A-Z][a-z]?)([2-9])([+-])(?=\s|$|[,;])/g,(m,atom,n,sign)=>chemElements.has(atom)?atom+mapped(n+sign,SUPER):m)
    text = text.replace(/(?<![A-Za-z0-9])(\d*)((?:[A-Z][a-z]?\d*|[()\[\]]\d*)+)(?![A-Za-z0-9])/g, (token,coefficient,formula) => isChemFormula(formula) ? coefficient+formula.replace(/\d+/g,d=>mapped(d,SUB)) : token)
    text = text.replace(/([A-Z][a-z]?|[₀-₉])\^\{?(\d*[+-])\}?/g,(_m,a,b)=>a+mapped(b,SUPER))
    if (chem) text = text.replace(/<=>|<->/g,'⇌').replace(/->|=>/g,'→')
  }
  const math = strong || (science && /[A-Za-zα-ωΑ-Ω]_+(?:\{[A-Za-z0-9]+\}|[₀-₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ])/u.test(text)) || (science && /[=<>±]|\b(?:pi|theta|omega|lambda)\b|\^|\b(?:[A-Za-z]_\w+)\b|\d\s*[*×]\s*\w/.test(text))
  if (!math) {
    const fraction = science && text.trim().match(/^([+-]?\d+)\s*\/\s*(\d+)$/)
    return fraction ? (vulgar[fraction[1]+'/'+fraction[2]] || fraction[1]+' / '+fraction[2]) : text
  }
  text = text.replace(/\\(?:left|right)\b/g,'')
    .replace(/\\(ln|log|sin|cos|tan|exp|arcsin|arccos|arctan)\b/g,'$1')
    .replace(/\\int(?=\s|$)/g,'∫').replace(/\\(?:int|sqrt|sum|lim)(?=\b|_)/g, m=>m.slice(1))
    .replace(/\\(?:cdot|times|div|leq?|geq?|neq|approx|infty|pm|mp|to|rightarrow|in)\b/g,m=>({cdot:'·',times:'×',div:'÷',le:'≤',leq:'≤',ge:'≥',geq:'≥',neq:'≠',approx:'≈',infty:'∞',pm:'±',mp:'∓',to:'→',rightarrow:'→',in:'∈'})[m.slice(1)])
    .replace(integralBounds,(_m,a1,a2,b1,b2)=>{
      const a=a1??a2,b=b1??b2,low=mapped(a,SUB),high=mapped(b,SUPER)
      return low!==null&&high!==null?'∫'+low+high:'∫ ['+a+' → '+b+']'
    })
    .replace(/\b(?:integral|int)\s*(?=\()/gi,'∫ ')
    .replace(/\bint\s+(?=[A-Za-z0-9(])/g, (m,offset,source)=> /\bd[xtuy]\b/.test(source.slice(offset)) ? '∫ ' : m)
    .replace(/\b(?:sqrt|square_root)\s*\(/gi,'√(')
    .replace(/\bsqrt\{([^{}]+)\}/g,'√($1)')
    .replace(/\bsum\s*\(/gi,'∑(')
    .replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g,(_m,a,b)=>vulgar[a+'/'+b]||'('+a+') ÷ ('+b+')')
    .replace(new RegExp('(?:\\\\)?\\b('+greekWords+')\\b','g'),(_m,name)=>GREEK[name])
    .replace(/\b(?:infinity|infty)\b/gi,'∞')
    .replace(/(→|->)\s*([+-]?)\s*(?:oo|inf)\b/gi,(_m,arrow,sign)=>'→ '+(sign==='-'?'−':sign)+'∞')
    .replace(/([A-Za-z0-9)\]])\^\(([^()]*)\)/g,(m,base,exp)=>{const sup=mapped(exp.replace(/\s/g,''),SUPER);return sup===null?m:base+sup})
    .replace(/([A-Za-z0-9)\]])\^\{([^{}]+)\}|([A-Za-z0-9)\]])\^([-+]?\d+|[a-zA-Z])/g,(m,a,b,c,d)=>{const sup=mapped(b??d,SUPER);return sup===null?m:(a??c)+sup})
    .replace(/([A-Za-zα-ωΑ-Ω])_+(?=[₀-₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ])/gu,'$1')
    .replace(/\b([A-Za-zα-ωΑ-Ω])_+(?:\{([^{}]+)\}|([a-zA-Z0-9]+)\b)/g,(m,a,b,c)=>{const sub=mapped(b??c,SUB);return sub===null?m:a+sub})
    .replace(/\b([a-zA-Z])('+)(?=\()/g,(_m,a,p)=>a+p.replace(/'/g,'′'))
    .replace(/\((\d+)\s*\/\s*(\d+)\)/g,(m,a,b)=>vulgar[a+'/'+b]||m)
    .replace(/<=/g,'≤').replace(/>=/g,'≥').replace(/!=/g,'≠').replace(/\+\/-/g,'±').replace(/->/g,'→')
    .replace(/(?<=[\p{L}\p{N})\]²³])\s*\*\s*(?=[\p{L}\p{N}(√∫]|$)/gu,' · ')
    .replace(/\s+-\s+/g,' − ').replace(/\b([a-zA-Z]|\d+)-(?=[a-zA-Z](?:\b|[⁰¹²³⁴⁵⁶⁷⁸⁹])|\d)/g,'$1 − ')
    .replace(/\b(\d+)\s*deg\b/gi,'$1°')
  return text
}

export function formatAcademicText(value = '', subject = '') {
  // Inline code and fenced examples are preserved verbatim.
  return String(value).split(/(```[\s\S]*?```|`[^`]*`)/g).map((part,i)=>i%2?part:scientificSpan(part,subject)).join('')
}
export function hasAcademicNotation(value='') { return unmistakableMath.test(value) }
