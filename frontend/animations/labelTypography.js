import { formatAcademicText, hasAcademicNotation } from '../shared/academicNotation.js';
export function formatVisualLabel(value='',subject='') {
  let text=formatAcademicText(value,subject);
  if(/physics|mechanics|mathematics|math|engineering|chemistry|ece\s*105/i.test(subject)){
    const subs='₀₁₂₃₄₅₆₇₈₉';
    const greek={theta:'θ',alpha:'α',beta:'β',omega:'ω',phi:'φ',lambda:'λ'};
    text=text.replace(/\b(theta|alpha|beta|omega|phi|lambda)(\d+)\b/gi,(_,name,d)=>greek[name.toLowerCase()]+[...d].map(n=>subs[n]).join(''));
    text=text.replace(/\b([mvrfFap])([0-9]+)\b/g,(_,name,d)=>name+[...d].map(n=>subs[n]).join(''));
  }
  return {text,math:text!==value||hasAcademicNotation(value)};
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
