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
        !Array.isArray(step.objects) || step.objects.length > 60) {
      throw new Error('Invalid step ' + (index + 1) + '.')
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
      if (object.type === 'polyline' && (!Array.isArray(object.dimensions.points) || object.dimensions.points.length < 2 || object.dimensions.points.length > 128 || object.dimensions.points.some(p => !bounded(p?.x,-1600,1600) || !bounded(p?.y,-1600,1600)))) {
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
  group.append(...elements)
  labelGroup.append(label)
  return { group, labelGroup, elements, label }
}

function paintDrawable(drawable, from, to, progress, opacity) {
  const { group, labelGroup, elements, label } = drawable
  const { type } = to
  const dim = (key) => mix(from.dimensions[key], to.dimensions[key], progress)
  const color = mixColor(from.color, to.color, progress)
  const rotation = mix(from.rotation ?? 0, to.rotation ?? 0, progress)
  const x = mix(from.position.x, to.position.x, progress)
  const y = mix(from.position.y, to.position.y, progress)
  setAttributes(group, { transform: 'translate(' + x + ' ' + y + ') rotate(' + rotation + ')', opacity })
  setAttributes(labelGroup, { transform: 'translate(' + x + ' ' + y + ') rotate(' + rotation + ')', opacity })
  group.classList.toggle('is-highlighted', Boolean(progress < 0.5 ? from.highlight : to.highlight))

  let labelX = 0
  let labelY = 0
  if (type === 'circle') {
    setAttributes(elements[0], { r: dim('radius'), fill: color, stroke: '#253b2b', 'stroke-width': 3 })
  } else if (type === 'rectangle') {
    const width = dim('width')
    const height = dim('height')
    setAttributes(elements[0], { x: -width / 2, y: -height / 2, width, height, fill: color, 'fill-opacity': width * height > 45000 && !to.label ? 0.18 : 1, stroke: '#253b2b', 'stroke-width': width * height > 45000 && !to.label ? 1 : 3 })
  } else if (type === 'polyline') {
    const fromPoints = from.dimensions.points, toPoints = to.dimensions.points
    const points = fromPoints.length === toPoints.length ? toPoints.map((p,i)=>[mix(fromPoints[i].x,p.x,progress),mix(fromPoints[i].y,p.y,progress)]) : (progress < .5 ? fromPoints : toPoints).map(p=>[p.x,p.y])
    setAttributes(elements[0], { points: points.map(p=>p.join(',')).join(' '), fill:'none', stroke:color, 'stroke-width':dim('strokeWidth'), 'stroke-linecap':'round', 'stroke-linejoin':'round' })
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
    setAttributes(elements[0], { x2: baseX, y2: baseY, stroke: color, 'stroke-width': width })
    if (type === 'arrow') {
      const half = head * 0.48
      const points = [[dx, dy], [baseX - half * uy, baseY + half * ux], [baseX + half * uy, baseY - half * ux]]
      setAttributes(elements[1], { points: points.map((point) => point.join(',')).join(' '), fill: color })
    }
    labelX = dx / 2
    labelY = dy / 2 - 18
  }

  const changingLabel = from.label !== to.label
  label.textContent = (progress < 0.5 ? from.label : to.label) ?? ''
  setAttributes(label, {
    x: labelX,
    y: labelY,
    fill: type === 'text' ? color : '#243c2a',
    'font-size': type === 'text' ? Math.min(28, dim('fontSize')) : 19,
    opacity: changingLabel ? Math.abs(2 * progress - 1) : 1,
    transform: type === 'rectangle' || type === 'circle' ? 'rotate(' + (-rotation) + ')' : '',
  })
  // Constrain standalone labels horizontally; preserve a readable size and keep
  // labels in front of geometry irrespective of model-supplied object order.
  if (type === 'text') {
    const size=Math.min(28,dim('fontSize'))
    const maxWidth=Math.min(730, Math.max(80, 2*Math.min(x-20,780-x)))
    label.removeAttribute('textLength')
    const length=label.getComputedTextLength?.() || 0
    if (length>maxWidth) label.setAttribute('font-size',Math.max(11,size*maxWidth/length))
    const actual=label.getComputedTextLength?.() || 0
    if(actual>maxWidth){label.setAttribute('textLength',maxWidth);label.setAttribute('lengthAdjust','spacingAndGlyphs')}
    else label.removeAttribute('textLength')
  }
}

export function createVisualRenderer(svg) {
  const layer = svgElement('g')
  const labelLayer = svgElement('g', {'data-layer':'labels'})
  svg.append(layer,labelLayer)
  const drawables = new Map()

  return {
    reset() { layer.replaceChildren(); labelLayer.replaceChildren(); drawables.clear() },
    draw(previous, next, fraction = 1) {
      const blend = fraction * fraction * (3 - 2 * fraction)
      const before = new Map(previous.map((object) => [object.id, object]))
      const after = new Map(next.map((object) => [object.id, object]))
      const visibleIds = new Set([...after.keys(), ...(fraction < 1 ? before.keys() : [])])

      for (const [id, drawable] of drawables) {
        if (visibleIds.has(id)) continue
        drawable.group.remove()
        drawable.labelGroup.remove()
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
        }
        const drawable = drawables.get(id)
        if (fraction === 0 || fraction === 1) { layer.append(drawable.group); labelLayer.append(drawable.labelGroup) }
        const opacity = !from ? blend : !to ? 1 - blend : 1
        paintDrawable(drawable, from ?? to, to ?? from, blend, opacity)
      }
    },
  }
}
