import {renderScientificDiagram} from './scientificRenderer.js';
import {formatAcademicText} from '../shared/academicNotation.js';
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
// All layout comes from CSS grid. Model content is text only; no innerHTML.
export function renderTemplateFrame(root,panel,{subject,previous,animate=false,fallback=false}={}){
  root.hidden=false;
  root.dataset.kind=panel.kind;
  root.replaceChildren();
  const content=el('div','template-content');
  const heading=el('h3','template-heading',fallback?'Illustration unavailable':panel.heading);
  content.append(heading);
  if(fallback){content.append(el('p','template-value','Retry for a visual explanation. Quiz feedback is below the screen.'));root.append(content);return;}
  if(['plot','vector','motion','rolling'].includes(panel.kind)){
    const animator=renderScientificDiagram(content,panel);
    root.append(content);
    if(animator)animator(0);
    return animator;
  }
  if(panel.kind==='force'){
    const diagram=el('div','force-diagram');
    const magnitudes=panel.items.map(i=>Number(i.value.match(/\d+(?:\.\d+)?/)?.[0]||0));
    const max=Math.max(1,...magnitudes);
    panel.items.forEach((item,i)=>{
      const side=el('div','force-side '+(i===0?'force-left':'force-right'));
      const arrow=el('div','force-arrow');
      arrow.style.width=(Math.max(8,magnitudes[i]/max*95))+'%';
      side.append(el('span','force-label',item.value),arrow);
      if(i===0)diagram.append(side,el('div','force-block','Block'));else diagram.append(side);
    });
    content.append(diagram);root.append(content);return;
  }
  const grid=el('div','template-grid');
  grid.dataset.count=String(panel.items.length);
  panel.items.forEach((item,index)=>{
    const card=el('div','template-card');
    if(animate&&previous?.items?.find(i=>i.label===item.label)?.value!==item.value)card.classList.add('template-changed');
    const label=el('span','template-label',formatAcademicText(item.label,subject));
    const value=el('div','template-value');
    const array=item.value.match(/^\[\s*(-?\d+(?:\.\d+)?(?:\s*,\s*-?\d+(?:\.\d+)?){1,5})\s*\]$/);
    if(panel.kind==='state'&&array){
      value.classList.add('template-array');
      for(const n of array[1].split(','))value.append(el('span','template-cell',n.trim()));
    }else value.textContent=formatAcademicText(item.value,subject);
    if(panel.kind==='timeline'||panel.kind==='sequence'){
      const number=el('span','template-index',String(index+1));number.setAttribute('aria-hidden','true');card.append(number);
    }
    card.append(label,value);grid.append(card);
  });
  content.append(grid);root.append(content);
}
