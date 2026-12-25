// Typography is deterministic, not controlled by the generated drawing.
const SUPER = {'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','-':'⁻','+':'⁺'};
const SUB = {'0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉','-':'₋','+':'₊'};
const mapped=(value,map)=>[...value].map(c=>map[c]||c).join('');
export function formatVisualLabel(value='') {
  const math=/\bint_\{?[+-]?\d|\bpi\s*[*\/]|[*\/]\s*pi\b|\\(?:int|pi)\b|[∫π√∑]|[a-z0-9)]\^(?:\{[-+]?\d+\}|[-+]?\d+)|\bf\s*['′″]*\(x\)\s*=/i.test(value);
  if(!math)return {text:value,math:false};
  let text=value.replace(/\\int\b/g,'int').replace(/\\pi\b/g,'π');
  text=text.replace(/\bint_\{?([+-]?\d+)\}?\^\{?([+-]?\d+)\}?/g,(_m,a,b)=>'∫'+mapped(a,SUB)+mapped(b,SUPER))
    .replace(/\bpi\b/gi,'π')
    .replace(/\^\{([-+]?\d+)\}|\^([-+]?\d+)/g,(_m,a,b)=>mapped(a||b,SUPER))
    .replace(/\s*\*\s*/g,' · ')
    .replace(/\s+-\s+/g,' − ');
  return {text,math:true};
}
function luminance(color) {
  const rgb=/^#[0-9a-f]{6}$/i.test(color)?[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)):color.match(/\d+(?:\.\d+)?/g)?.slice(0,3).map(Number);
  if(!rgb||rgb.length!==3)return 1;
  return rgb.map(v=>{const c=v/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4}).reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);
}
export function contrastRatio(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
export function readableTextColor(background,preferred='#20382b') {
  if(contrastRatio(background,preferred)>=4.5)return preferred;
  if(contrastRatio(background,'#14291e')>=4.5)return '#14291e';
  return contrastRatio(background,'#000000')>=contrastRatio(background,'#ffffff')?'#000000':'#ffffff';
}
