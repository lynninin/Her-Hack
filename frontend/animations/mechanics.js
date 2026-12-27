// Question-specific ideal mechanical models; illustrative quantities are normalized.
const clamp=f=>Math.max(0,Math.min(1,f));
export function springState(f,multiple=1){
 const phase=2*Math.PI*clamp(f),x=multiple*Math.cos(phase),v=-multiple*Math.sin(phase);
 return {x,v,potential:x*x,kinetic:v*v,total:multiple*multiple};
}
export function collisionState(f,phase){
 const t=clamp(f),after=phase==='depart'||(phase==='impact'&&t>=.5);
 return {first:after?0:1,second:after?1:0,p:1,K:1,
 x1:phase==='approach'?t:1,x2:phase==='depart'?t:0};
}
const step=(kind,phase,heading,description,formula,items,data={})=>({description,formula,panel:{kind,heading,items:[{label:heading,value:items}],data:{...data,phase}}});
export function mechanicsPlan(input){
 const questions=(input.context||'').split('\n').filter(l=>/^Question:/.test(l));
 // Do not conflate several different quiz problems into a single example.
 if(questions.length>1)return null;
 const q=questions[0]||input.question;
 if(/\b(?:mass.spring|spring.mass|spring system|simple harmonic motion)\b/i.test(q)&&/amplitude/i.test(q)&&/doubl(?:e|ed|es|ing)|twice|2A/i.test(q)&&/energy/i.test(q)&&!/damp|friction|different mass|different spring/i.test(q)){
  return {description:'Double the amplitude; compare motion and energy.',steps:[
   step('spring','compare','Same spring, twice the amplitude','Both oscillate at the same frequency.','T = 2π√(m/k)','A → 2A'),
   step('spring','motion','Watch both springs','The larger amplitude gives twice the maximum speed.','vₘₐₓ = ωA','vₘₐₓ → 2vₘₐₓ'),
   step('spring','energy','Four times the energy','Energy scales with amplitude squared.','E = ½kA²','E → 4E')
  ]};
 }
 // A glancing collision of equal masses with one initially stationary:
 // conservation implies perpendicular nonzero outgoing velocity vectors.
 if(/\bcollid|collision/i.test(q)&&/\belastic(?:ally)?\b/i.test(q)&&/equal mass|same mass|identical (?:blocks|balls|objects)/i.test(q)&&/stationary|at rest/i.test(q)&&/angle between|perpendicular|right angle/i.test(q)&&!/inelastic|stick|\d+\s*(?:°|degrees?)/i.test(q)){
  return {description:'Illustrative glancing collision of equal masses.',steps:[
   step('scatter','before','Before collision','Only the incoming mass has momentum.','p = mv','Initial momentum'),
   step('scatter','after','After collision','The outgoing momentum vectors add to the original.','p⃗ = p⃗₁ + p⃗₂','Vector addition'),
   step('scatter','angle','Why 90°?','Kinetic energy conservation makes the dot product zero.','p⃗₁ · p⃗₂ = 0','Perpendicular velocities')
  ]};
 }
 // Equal mass, stationary target, head-on elastic impact, not oblique impacts.
 if(/\bcollid|collision/i.test(q)&&/\belastic(?:ally)?\b/i.test(q)&&/equal mass|same mass|identical (?:blocks|balls|objects)/i.test(q)&&/stationary|at rest/i.test(q)&&!/angle|oblique|two.dimension|inelastic|stick|perpendicular|scatter/i.test(q)){
  const ramp=/incline|ramp|slope/i.test(q);
  return {description:'Equal masses: an elastic, head-on collision.',steps:[
   step('collision','approach','Before impact',ramp?'The first block gains speed down the incline.':'One moving block approaches the stationary block.','p = mv; K = ½mv²','m₁ moves; m₂ rests',{ramp}),
   step('collision','impact','At impact','Momentum and kinetic energy are conserved.','pᵢ = p_f; Kᵢ = K_f','Equal masses exchange velocities',{ramp}),
   step('collision','depart','After impact','The first stops; the second takes its velocity.','v₁′ = 0; v₂′ = v','Velocity transfers',{ramp})
  ]};
 }
 // Symbolic ground-level projectile at its apex. Never invent numeric quiz data.
 if(/projectile/i.test(q)&&/highest point|apex|top of (?:its |the )?trajectory/i.test(q)&&/acceleration|velocity/i.test(q)&&/ignor(?:e|ing) air resistance|no air resistance|neglect(?:ing)? air resistance/i.test(q)&&/ground level|from the ground|above the horizontal/i.test(q)&&!/\d+\s*(?:m\/s|degrees?|°)/i.test(q)){
  const d={speed:12,angle:45,height:0,symbolic:true};
  return {description:'Ideal projectile: illustrative path, no air resistance.',steps:[
   step('projectile','flight','Follow the path','Gravity changes vertical velocity, not horizontal velocity.','vₓ = v₀ cos θ','Constant horizontal velocity',d),
   step('projectile','apex','At the highest point','Vertical velocity is zero; gravity still points down.','vᵧ = 0; aᵧ = −g','Acceleration is not zero',d),
   step('projectile','landing','On the way down','Horizontal velocity is unchanged; vertical velocity becomes negative.','aₓ = 0; aᵧ = −g','Gravity acts throughout',d)
  ]};
 }
 return null;
}
