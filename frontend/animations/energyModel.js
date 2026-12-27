// Ideal frictionless slide, SI units. Mass is a non-rotating point/block.
// The reference height is the bottom of the incline; energy is conserved.
const g=9.81;
const number=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
export function validEnergyData(d){
 return !!d&&Object.keys(d).every(k=>['mass','height','speed','angle','phase'].includes(k))&&
 number(d.mass,.01,1000)&&number(d.height,.01,1000)&&number(d.speed,0,100)&&number(d.angle,5,90)&&['start','descend','finish'].includes(d.phase);
}
export function energyState(d,f){
 if(!validEnergyData(d))throw Error('Invalid energy simulation parameters');
 const sin=Math.sin(d.angle*Math.PI/180),a=g*sin,length=d.height/sin;
 const endSpeed=Math.sqrt(d.speed*d.speed+2*a*length),end=2*length/(endSpeed+d.speed);
 const progress=d.phase==='start'?0:d.phase==='finish'?1:Math.max(0,Math.min(1,f));
 const t=end*progress,x=Math.min(length,d.speed*t+.5*a*t*t);
 const h=Math.max(0,d.height-x*sin),v=d.speed+a*t;
 const potential=d.mass*g*h,kinetic=.5*d.mass*v*v,total=d.mass*g*d.height+.5*d.mass*d.speed*d.speed;
 return {t,end,position:x/length,h,v,potential,kinetic,total};
}
export function energyPlan(input){
 const title=input.question.match(/^Explain (.+?) in a short visual lesson/i)?.[1]||input.question;
 const source=(input.context||'').split('\n').filter(l=>/^Question:/.test(l)).join(' ')||input.question;
 // This model demonstrates conversion of gravitational potential energy to
 // translational kinetic energy, not rotation, springs, drag or friction.
 if(!/\b(?:mechanical energy|conservation of energy|energy conservation|potential (?:and|to) kinetic energy|kinetic and potential energy|energy (?:conversion|transformation|transfer)|gravitational potential energy)\b/i.test(title+' '+source))return null;
 if(/\b(?:spring|elastic|electrical|chemical|thermal|rotational|rolling|rolls|drag|air resistance|friction|collision|work done|pendulum)\b/i.test((title+' '+source).replace(/frictionless|without friction|no friction|ignoring air resistance/gi,'')))return null;
 const mass=source.match(/\b(\d+(?:\.\d+)?)\s*kg\b/i),height=source.match(/\b(?:height of|height is|from a height of|from|at)\s*(\d+(?:\.\d+)?)\s*m\b/i);
 const rest=/\b(?:from rest|released from rest|starts? at rest|dropped)\b/i.test(source);
 const exact=!!(mass&&height&&rest);
 const d={mass:exact?Number(mass[1]):2,height:exact?Number(height[1]):2.5,speed:0,angle:/\b(?:drop|fall|falling|dropped)\b/i.test(source)?90:30,phase:'start'};
 // Use an explicitly illustrative example if the source lacks unambiguous
 // complete initial conditions; never present fabricated values as the quiz.
 if(!validEnergyData(d))return null;
 const base=exact?'Using the stated mass and vertical height; ideal motion without energy loss.':'Illustrative example: a 2 kg block released from rest 2.5 m above the bottom on a frictionless incline.';
 const step=(phase,heading,description,formula,label,value)=>({description,formula,panel:{kind:'energy',heading,items:[{label,value}],data:{...d,phase}}});
 return {description:base,steps:[
 step('start','Energy at the top','At release the speed is zero. Relative to the bottom, the block has gravitational potential energy.','U = mgh; K = 0','Release','At rest'),
 step('descend','Watch energy convert','Gravity accelerates the block as its height falls. The live bars share a fixed total: lost potential energy becomes kinetic energy.','U + K = constant','Descent','U decreases, K increases'),
 step('finish','Energy at the bottom','At the bottom the chosen height reference is zero. In this ideal model all the initial potential energy has become translational kinetic energy.','½mv² = mgh₀','Bottom','Maximum speed')
 ]};
}
