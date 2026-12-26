// Shared deterministic lesson: works for quiz review even if the AI is offline.
// The race is an explicitly labelled example with equal radii, starting at rest.
export function rollingPlan(input){
 const title=input.question.match(/^Explain (.+?) in a short visual lesson/i)?.[1]||input.question;
 const source=(input.context||'').split('\n').filter(l=>/^Question:|^Correct:/.test(l)).join(' ');
 const topic=title+' '+source;
 if(!/roll(?:ing|s)?\b|rotational inertia|rotational kinetic energy|moment of inertia/i.test(topic)||!/\b(?:incline|ramp|slope|bottom|downhill|race|reach(?:es)?|rolling objects)\b/i.test(topic))return null;
 if(!/\b(?:disk|disc|cylinder|hoop|ring|sphere|ball)\b/i.test(topic))return null;
 const disk=/\b(?:solid disk|solid disc|solid cylinder|disk|disc)\b/i.test(topic);
 const hoop=/\b(?:hoop|ring|thin.walled cylinder|hollow cylinder)\b/i.test(topic);
 const sphere=/\b(?:solid sphere|solid ball)\b/i.test(topic);
 const shapes=disk&&sphere&&!hoop?['disk','sphere']:disk?['disk','hoop']:hoop&&sphere?['sphere','hoop']:null;
 if(!shapes)return null;
 // Don't assume a hollow cylinder's thickness or a sphere's density profile.
 const inferred=disk&&!hoop&&!sphere;
 const names={disk:'Solid disk',hoop:'Thin hoop',sphere:'Solid sphere'};
 const k={disk:'½',hoop:'1',sphere:'⅖'};
 const [first,second]=shapes;
 const data={first,second,angle:25,length:4,radius:.25};
 const label=(shape)=>names[shape];
 const winner=({disk:.5,hoop:1,sphere:.4}[first]<{disk:.5,hoop:1,sphere:.4}[second])?first:second;
 return {description:(inferred?'Illustrative example: ':'Rolling race example: ')+label(first)+' and '+label(second)+' start from rest, roll without slipping on the same incline, with equal radii. The diagram uses a 4 m, 25° ramp.',steps:[
  {description:'The mass distribution sets the rotational inertia. More mass near the rim means a larger I/(mR²).',formula:'I = kmR²',panel:{kind:'rolling',heading:'Same ramp, different mass distribution',items:[{label:label(first),value:'k = '+k[first]},{label:label(second),value:'k = '+k[second]}],data:{...data,phase:'start'}}},
  {description:'Gravity supplies both translation and rotation. The smaller inertia ratio produces greater linear acceleration.',formula:'a = g sin(θ) / (1 + k)',panel:{kind:'rolling',heading:'Watch the rolling race',items:[{label:'Motion',value:'Rolling without slipping'}],data:{...data,phase:'race'}}},
  {description:label(winner)+' reaches the bottom first because its smaller inertia ratio gives it greater acceleration. Mass and radius cancel, but k does not.',formula:'t = √(2L/a)',panel:{kind:'rolling',heading:label(winner)+' arrives first',items:[{label:'Winner',value:label(winner)}],data:{...data,phase:'finish'}}}
 ]};
}
