import {forestColor} from './forestPalette.js'
import { formatVisualLabel, readableTextColor, contrastRatio } from './labelTypography.js'
import { isExplanationLabel, layoutLabels, worldAnchor, leaderSegment } from './labelLayout.js'
const SVG = 'http://www.w3.org/2000/svg'
const drawableTypes = new Set(['circle', 'rectangle', 'line', 'arrow', 'text', 'polyline'])
const dimensionsByType = {
  circle: ['radius'],
  rectangle: ['width', 'height'],
  line: ['dx', 'dy', 'strokeWidth'],
  arrow: ['dx', 'dy', 'strokeWidth'],
  text: ['fontSize'],
  polyline: ['strokeWidth'],
}
const isText = (value, length) => typeof value === 'string' && value.length > 0 && value.length <= length
const bounded = (value, min, max) => Number.isFinite(value) && value >= min && value <= max

export function validateVisual(spec) {
  if (!spec || !isText(spec.conceptId, 80) || !isText(spec.title, 100) ||
      !isText(spec.description, 500) || spec.renderer !== 'svg' ||
      !Array.isArray(spec.steps) || spec.steps.length < 1 || spec.steps.length > 30) {
    throw new Error('Expected an SVG lesson with a title, description, concept ID, and 1–30 steps.')
  }

  const typesById = new Map()
  for (const [index, step] of spec.steps.entries()) {
    if (!step || !isText(step.description, 500) || !bounded(step.duration, 300, 30000) ||
        !Array.isArray(step.objects) || step.objects.length > 60 || (step.formula !== undefined && !isText(step.formula,160))) {
      throw new Error('Invalid step ' + (index + 1) + '.')
    }

    if(step.computedFrames!==undefined){
      if(!Array.isArray(step.computedFrames)||step.computedFrames.length!==17)throw new Error('Invalid computed frames');
      for(const objects of step.computedFrames){
        if(!Array.isArray(objects)||objects.length!==step.objects.length||objects.some((o,i)=>o.id!==step.objects[i].id||o.type!==step.objects[i].type))throw new Error('Inconsistent computed object IDs');
        validateVisual({...spec,steps:[{description:step.description,duration:step.duration,objects}]});
      }
    }
    const ids = new Set()
    for (const object of step.objects) {
      if (!object || typeof object.id !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(object.id) ||
          ids.has(object.id) || !drawableTypes.has(object.type) ||
          (typesById.has(object.id) && typesById.get(object.id) !== object.type) ||
          !bounded(object.position?.x, -800, 1600) || !bounded(object.position?.y, -450, 900) ||
          typeof object.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(object.color) ||
          (object.label !== undefined && !isText(object.label, 160)) ||
          (object.rotation !== undefined && !bounded(object.rotation, -360, 360)) ||
          (object.highlight !== undefined && typeof object.highlight !== 'boolean')) {
        throw new Error('Invalid object in step ' + (index + 1) + '.')
      }

      for (const dimension of dimensionsByType[object.type]) {
        const isVector = dimension === 'dx' || dimension === 'dy'
        if (!bounded(object.dimensions?.[dimension], isVector ? -1600 : 1, 1600)) {
          throw new Error('Invalid ' + dimension + ' on ' + object.id + '.')
        }
      }
      if (object.type === 'polyline' && ((object.dimensions?.fillOpacity !== undefined && !bounded(object.dimensions.fillOpacity,0,1)) || !Array.isArray(object.dimensions.points) || object.dimensions.points.length < 2 || object.dimensions.points.length > 128 || object.dimensions.points.some(p => !bounded(p?.x,-1600,1600) || !bounded(p?.y,-1600,1600)))) {
        throw new Error('Invalid curve points on ' + object.id + '.')
      }
      if (object.type === 'text' && object.label === undefined) {
        throw new Error('Text object ' + object.id + ' needs a label.')
      }
      ids.add(object.id)
      typesById.set(object.id, object.type)
    }
  }
  return spec
}

function svgElement(tag, attributes = {}) {
  const node = document.createElementNS(SVG, tag)
  setAttributes(node, attributes)
  return node
}

function setAttributes(node, attributes) {
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
}

const mix = (a, b, progress) => a + (b - a) * progress

function mixColor(a, b, progress) {
  const components = [1, 3, 5].map((index) =>
    Math.round(mix(parseInt(a.slice(index, index + 2), 16), parseInt(b.slice(index, index + 2), 16), progress)))
  return 'rgb(' + components.join(',') + ')'
}

function makeDrawable(type) {
  const group = svgElement('g', { 'data-object-type': type })
  const shapes = type === 'arrow' ? ['line', 'polygon'] :
    type === 'text' ? [] : [type === 'rectangle' ? 'rect' : type]
  const elements = shapes.map((tag) => svgElement(tag))
  const label = svgElement('text', { 'text-anchor': 'middle', 'dominant-baseline': 'central' })
  const labelGroup = svgElement('g', { 'data-object-type': type })
  const leader = svgElement('line', { class: 'label-leader', visibility: 'hidden', 'aria-hidden': 'true' })
  group.append(...elements)
  const plate = svgElement('rect', { class: 'label-backplate', rx: 5, visibility: 'hidden', 'aria-hidden': 'true' })
  labelGroup.append(plate, label)
  return { group, labelGroup, elements, label, plate, leader }
}

function paintDrawable(drawable, from, to, progress, opacity, subject) {
  const { group, labelGroup, elements, label, plate } = drawable
  const { type } = to
  const dim = (key) => mix(from.dimensions[key], to.dimensions[key], progress)
  const color = mixColor(forestColor(from.color), forestColor(to.color), progress)
  const strokeColor=contrastRatio(color,'#eee7cd')>=3?color:'#497957'
  const rotation = mix(from.rotation ?? 0, to.rotation ?? 0, progress)
  const x = mix(from.position.x, to.position.x, progress)
  const y = mix(from.position.y, to.position.y, progress)
  setAttributes(group, { transform: 'translate(' + x + ' ' + y + ') rotate(' + rotation + ')', opacity })
  setAttributes(labelGroup, { opacity, display: 'none' })
  drawable.leader.setAttribute('visibility','hidden')
  group.classList.toggle('is-highlighted', Boolean(progress < 0.5 ? from.highlight : to.highlight))

  drawable.obstacles=[]
  const obstacle=(o)=>{if(opacity>.015)drawable.obstacles.push(o)}
  const world=(px,py)=>worldAnchor(x,y,px,py,rotation)
  let labelX = 0
  let labelY = 0
  if (type === 'circle') {
    setAttributes(elements[0], { r: dim('radius'), fill: color, stroke: '#253b2b', 'stroke-width': 3 })
    obstacle({kind:'circle',x,y,radius:dim('radius')+1.5})
  } else if (type === 'rectangle') {
    const width = dim('width')
    const height = dim('height')
    const rad=rotation*Math.PI/180,c=Math.abs(Math.cos(rad)),n=Math.abs(Math.sin(rad))
    obstacle({kind:'rect',x,y,width:width*c+height*n+3,height:width*n+height*c+3})
    setAttributes(elements[0], { x: -width / 2, y: -height / 2, width, height, fill: color, 'fill-opacity': width * height > 45000 && !to.label ? 0.18 : 1, stroke: '#253b2b', 'stroke-width': width * height > 45000 && !to.label ? 1 : 3 })
  } else if (type === 'polyline') {
    const fromPoints = from.dimensions.points, toPoints = to.dimensions.points
    const points = fromPoints.length === toPoints.length ? toPoints.map((p,i)=>[mix(fromPoints[i].x,p.x,progress),mix(fromPoints[i].y,p.y,progress)]) : (progress < .5 ? fromPoints : toPoints).map(p=>[p.x,p.y])
    obstacle({kind:'segments',points:points.map(([px,py])=>world(px,py)),stroke:dim('strokeWidth')})
    const fillOpacity=mix(from.dimensions.fillOpacity??0,to.dimensions.fillOpacity??0,progress)
    const closed=points.length>2 && Math.hypot(points[0][0]-points.at(-1)[0],points[0][1]-points.at(-1)[1])<0.01
    setAttributes(elements[0], { points: points.map(p=>p.join(',')).join(' '), fill:closed&&fillOpacity>0?color:'none', 'fill-opacity':fillOpacity, stroke:strokeColor, 'stroke-width':dim('strokeWidth'), 'stroke-linecap':'round', 'stroke-linejoin':'round' })
  } else if (type === 'line' || type === 'arrow') {
    const dx = dim('dx')
    const dy = dim('dy')
    const width = dim('strokeWidth')
    const length = Math.hypot(dx, dy)
    const head = type === 'arrow' ? Math.min(length * 0.35, width * 2.7 + 6) : 0
    const ux = length === 0 ? 0 : dx / length
    const uy = length === 0 ? 0 : dy / length
    const baseX = dx - head * ux
    const baseY = dy - head * uy
    obstacle({kind:'segments',points:[world(0,0),world(baseX,baseY)],stroke:width})
    setAttributes(elements[0], { x2: baseX, y2: baseY, stroke: strokeColor, 'stroke-width': width })
    if (type === 'arrow') {
      const half = head * 0.48
      const points = [[dx, dy], [baseX - half * uy, baseY + half * ux], [baseX + half * uy, baseY - half * ux]]
      obstacle({kind:'segments',points:[world(baseX,baseY),world(dx,dy)],stroke:head*.96})
      setAttributes(elements[1], { points: points.map((point) => point.join(',')).join(' '), fill: strokeColor })
    }
    labelX = dx / 2
    labelY = dy / 2 - 18
  }

  const changingLabel = from.label !== to.label
  const text = formatVisualLabel((progress < 0.5 ? from.label : to.label) ?? '', subject).text
  const labelOpacity = changingLabel ? Math.abs(2 * progress - 1) : 1
  if (!text.trim() || opacity * labelOpacity < .015) return null
  const anchor = worldAnchor(x,y,labelX,labelY,rotation)
  // Long explanatory copy belongs below the diagram, not on top of it.
  if (isExplanationLabel(text)) return { text, caption:true, ...anchor, width:0,height:0,drawable }
  const enclosed = type === 'rectangle' || type === 'circle'
  const innerWidth = enclosed ? (type === 'rectangle' ? dim('width')-14 : dim('radius')*1.65) : 660
  const innerHeight = enclosed ? (type === 'rectangle' ? dim('height')-10 : dim('radius')*1.65) : 400
  const fontSize = 22
  setAttributes(labelGroup, { transform:'translate('+anchor.x+' '+anchor.y+')', display:'inline' })
  setAttributes(label, { x:0, y:0, fill:'#20382b', 'font-size':fontSize, opacity:labelOpacity })
  label.removeAttribute('transform')
  label.removeAttribute('textLength')
  label.textContent=text
  const natural=label.getComputedTextLength?.()||0
  // Fit short symbol labels inside a body rather than putting an opaque
  // card over it. Use a minimum readable size, then place outside if needed.
  const shapeFit=enclosed?Math.min(1,innerWidth/(natural+2),innerHeight/(fontSize*1.35)):0
  let fittedSize=enclosed&&fontSize*shapeFit>=14?fontSize*shapeFit:fontSize
  const fitsShape=enclosed && fontSize*shapeFit>=14
  const maxWidth=fitsShape?Math.max(20,innerWidth):660
  label.setAttribute('font-size',fittedSize)
  let lines=[text]
  // Wrap before shrinking: text remains at the same readable size if possible.
  if(!fitsShape && natural>maxWidth && text.includes(' ')) {
    lines=[]
    let line=''
    for(const word of text.split(/\s+/)) {
      const candidate=line?line+' '+word:word
      label.textContent=candidate
      if(line && label.getComputedTextLength()>maxWidth){lines.push(line);line=word}
      else line=candidate
    }
    if(line)lines.push(line)
  }
  let measured=0
  for(const row of lines){label.textContent=row;measured=Math.max(measured,label.getComputedTextLength?.()||0)}
  if(measured>maxWidth){
    fittedSize=Math.max(10,fontSize*maxWidth/measured)
    label.setAttribute('font-size',fittedSize)
  }
  label.replaceChildren()
  for(const [i,row] of lines.entries()){
    const part=svgElement('tspan',{x:0,y:(i-(lines.length-1)/2)*fittedSize*1.22})
    part.textContent=row;label.append(part)
  }
  // Measure the actual text bounding box, including ascenders/descenders and
  // multiline layout. Reserve padding even for unboxed labels, to prevent an
  // adjacent background card from covering a glyph.
  let box
  try { box=label.getBBox() } catch { box=null }
  const bw=box && box.width>0?2*Math.max(Math.abs(box.x),Math.abs(box.x+box.width)):measured
  const bh=box && box.height>0?2*Math.max(Math.abs(box.y),Math.abs(box.y+box.height)):fittedSize*(1.35+(lines.length-1)*1.22)
  const plateWidth=bw+(fitsShape?2:12),plateHeight=bh+(fitsShape?2:8)
  setAttributes(plate,{x:-plateWidth/2,y:-plateHeight/2,width:plateWidth,height:plateHeight,
    opacity:labelOpacity,visibility:fitsShape?'hidden':'visible'})
  plate.removeAttribute('transform')
  if(fitsShape)label.setAttribute('fill',readableTextColor(color,'#20382b'))
  return {text,...anchor,width:plateWidth,height:plateHeight,priority:fitsShape?3:enclosed?2:type==='text'?0:1,drawable,
    fitsShape,opacity:opacity*labelOpacity}
}

function applyPlacement(p,obstacles,labels) {
  const {drawable,anchorX,anchorY,x,y,width,height}=p
  const moved=Math.hypot(x-anchorX,y-anchorY)>0.5
  setAttributes(drawable.labelGroup,{transform:'translate('+x+' '+y+')',display:'inline'})
  if(moved){
    drawable.plate.setAttribute('visibility','visible')
    drawable.label.setAttribute('fill','#20382b')
    const route=leaderSegment(p,obstacles,labels);
    if(route)setAttributes(drawable.leader,{
      x1:route.start.x,y1:route.start.y,x2:route.end.x,y2:route.end.y,opacity:p.opacity,visibility:'visible'
    })
  }
}

export function createVisualRenderer(svg, { onOverflow = () => {} } = {}) {
  const layer = svgElement('g')
  const leaderLayer = svgElement('g', {'data-layer':'label-leaders'})
  const labelLayer = svgElement('g', {'data-layer':'labels'})
  svg.append(layer,leaderLayer,labelLayer)
  const drawables = new Map()

  return {
    reset() { layer.replaceChildren(); leaderLayer.replaceChildren(); labelLayer.replaceChildren(); drawables.clear(); onOverflow([]) },
    draw(previous, next, fraction = 1, subject = '', linear = false) {
      const blend = linear ? fraction : fraction * fraction * (3 - 2 * fraction)
      const labels=[],obstacles=[]
      const before = new Map(previous.map((object) => [object.id, object]))
      const after = new Map(next.map((object) => [object.id, object]))
      const visibleIds = new Set([...after.keys(), ...(fraction < 1 ? before.keys() : [])])

      for (const [id, drawable] of drawables) {
        if (visibleIds.has(id)) continue
        drawable.group.remove()
        drawable.labelGroup.remove()
        drawable.leader.remove()
        drawables.delete(id)
      }

      for (const id of visibleIds) {
        const from = before.get(id)
        const to = after.get(id)
        if (!drawables.has(id)) {
          const drawable = makeDrawable((to ?? from).type)
          drawable.group.setAttribute('data-object-id', id)
          drawables.set(id, drawable)
          layer.append(drawable.group)
          labelLayer.append(drawable.labelGroup)
          leaderLayer.append(drawable.leader)
        }
        const drawable = drawables.get(id)
        if (fraction === 0 || fraction === 1) { layer.append(drawable.group); labelLayer.append(drawable.labelGroup) }
        const opacity = !from ? blend : !to ? 1 - blend : 1
        const info=paintDrawable(drawable, from ?? to, to ?? from, blend, opacity, subject)
        if(info)labels.push({...info,id})
        obstacles.push(...drawable.obstacles.map(o=>({...o,id})))
      }
      const result=layoutLabels(labels,{obstacles})
      for(const p of result.placed)applyPlacement(p,obstacles,result.placed)
      for(const p of result.overflow)p.drawable.labelGroup.setAttribute('display','none')
      onOverflow([...new Set(result.overflow.map(p=>p.text))])
    },
  }
}
