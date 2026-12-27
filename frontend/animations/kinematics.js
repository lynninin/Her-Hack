// Pure deterministic models. Units SI; all visualization parameters are semantic.
export function projectileState(d,f){
 const rad=d.angle*Math.PI/180,vx=d.speed*Math.cos(rad),vy=d.speed*Math.sin(rad);
 const end=(vy+Math.sqrt(vy*vy+2*9.81*d.height))/9.81;
 const t=end*Math.max(0,Math.min(1,f));
 return {t,x:vx*t,y:Math.max(0,d.height+vy*t-4.905*t*t),vx,vy:vy-9.81*t,end,range:vx*end,peak:d.height+Math.max(0,vy)**2/19.62};
}
export function pendulumState(d,f){
 const w=Math.sqrt(9.81/d.length),period=2*Math.PI/w,t=period*Math.max(0,Math.min(1,f)),amplitude=d.amplitude*Math.PI/180;
 return {t,period,theta:amplitude*Math.cos(w*t),omega:-amplitude*w*Math.sin(w*t)};
}
export function waveState(d,x,f){
 const t=(f||0)/d.frequency,k=2*Math.PI/d.wavelength,omega=2*Math.PI*d.frequency;
 return {t,y:d.amplitude*Math.sin(k*x-omega*t),speed:d.wavelength*d.frequency};
}
const item=(label,value)=>({label,value});
const s=(kind,heading,description,formula,data,label,value)=>({description,formula,panel:{kind,heading,items:[item(label,value)],data}});
export function kinematicsPlan(input){
 const source=(input.context||'').split('\n').filter(l=>/^Question:/.test(l)).join(' ');
 const quantity=(pattern)=>{const m=source.match(pattern);return m?Number(m[1]):null};
 const title=input.question.match(/^Explain (.+?) in a short visual lesson/i)?.[1]||input.question;
 // Only use curated assumptions for a clearly named concept. Otherwise Gemini
 // may use the same models with quantities extracted from the exact question.
 if(/\bprojectile (?:motion|trajectory|range)\b/i.test(title)){
  const speed=quantity(/(\d+(?:\.\d+)?)\s*m\s*\/\s*s\b/i),angle=quantity(/(\d+(?:\.\d+)?)\s*(?:°|degrees?)/i);
  const numeric=/\d/.test(source);
  if(numeric&&(speed===null||angle===null||!/level ground|same height|from the ground/i.test(source)))return null;
  const d={speed:speed??12,angle:angle??45,height:0};
  if(d.speed<1||d.speed>100||d.angle<=0||d.angle>85)return null;
  return {description:(numeric?'Using the question’s stated launch values: ':'Illustrative example: ')+'a projectile launched at '+d.speed+' m/s and '+d.angle+'° from level ground, ignoring air resistance.',steps:[
   s('projectile','Launch velocity','The horizontal velocity stays constant. Gravity changes only the vertical velocity.','vₓ = v₀ cos θ; vᵧ = v₀ sin θ − gt',d,'Launch',d.speed+' m/s at '+d.angle+'°'),
   s('projectile','Follow the trajectory','The moving dot follows a parabola. At the top, vertical velocity is zero, but horizontal velocity remains nonzero.','y = v₀ sin θ · t − ½gt²',d,'Apex','vᵧ = 0'),
   s('projectile','Return to ground','The projectile lands when its height returns to zero. For equal launch and landing heights, flight time is 2v₀ sinθ/g.','R = v₀² sin(2θ)/g',d,'Range','Horizontal displacement')
  ]};
 }
 if(/\b(?:simple pendulum|pendulum motion|pendulum period|pendulum oscillation)\b/i.test(title)){
  const length=quantity(/(\d+(?:\.\d+)?)\s*m\b/i),amplitude=quantity(/(\d+(?:\.\d+)?)\s*(?:°|degrees?)/i);
  if(/\d/.test(source)&&length===null)return null;
  const d={length:length??1,amplitude:amplitude??15};
  if(d.length<.1||d.length>20||d.amplitude<1||d.amplitude>15)return null;
  return {description:'Small-angle pendulum demonstration: '+d.length+' m length, '+d.amplitude+'° initial displacement, no damping. Unspecified parameters are illustrative.',steps:[
   s('pendulum','Release from rest','At maximum displacement the bob is momentarily stationary. Gravity pulls it toward equilibrium.','θ(t) ≈ θ₀ cos(√(g/L)t)',d,'Release',d.amplitude+'°'),
   s('pendulum','Swing through equilibrium','The bob moves fastest near the bottom, where displacement is zero.','ω = √(g/L)',d,'Equilibrium','Maximum speed'),
   s('pendulum','One full oscillation','The pendulum completes a cycle when it returns to its initial angle and direction of motion.','T ≈ 2π√(L/g)',d,'Period','Depends on length')
  ]};
 }
 if(/\b(?:traveling wave|travelling wave|wave speed|wave propagation|transverse waves?)\b/i.test(title)){
  if(/\d/.test(source))return null;
  const d={amplitude:.5,wavelength:2,frequency:1};
  return {description:'Illustrative travelling sinusoidal wave: amplitude 0.5 m, wavelength 2 m, frequency 1 Hz. No damping.',steps:[
   s('wave','Read amplitude and wavelength','The amplitude is the maximum displacement; wavelength measures the distance between matching points in the cycle.','y = A sin(kx − ωt)',d,'Wavelength','2 m'),
   s('wave','Watch the wave travel','The green wave pattern travels right. The gold marker follows a fixed material point and moves vertically.','k = 2π/λ; ω = 2πf',d,'Motion','Pattern vs particle'),
   s('wave','Connect frequency and speed','One cycle travels one wavelength in one period. The wave speed is wavelength times frequency.','v = λf',d,'Speed','2 m/s')
  ]};
 }
 return null;
}
