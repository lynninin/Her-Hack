const valueTypes = {
  array: Array.isArray,
  boolean: (value) => typeof value === 'boolean',
  number: Number.isFinite,
  object: (value) => value !== null && typeof value === 'object' && !Array.isArray(value),
  string: (value) => typeof value === 'string',
}

let schemaRequest

export function loadVisualSchema() {
  schemaRequest ??= fetch(new URL('./visualSchema.json', import.meta.url))
    .then((response) => {
      if (!response.ok) throw new Error('Could not load visualSchema.json (' + response.status + ').')
      return response.json()
    })
    .catch((error) => {
      schemaRequest = undefined
      throw error
    })
  return schemaRequest
}

// Evaluate the JSON Schema keywords used by visualSchema.json.
function check(value, rule, schema, path, errors) {
  if (rule.$ref) {
    check(value, schema.$defs[rule.$ref.slice('#/$defs/'.length)], schema, path, errors)
  }
  if (rule.type && !valueTypes[rule.type](value)) {
    errors.push(path + ': expected ' + (rule.type === 'array' || rule.type === 'object' ? 'an ' : 'a ') + rule.type + '.')
    return
  }
  if (Object.hasOwn(rule, 'const') && value !== rule.const) {
    errors.push(path + ': expected ' + JSON.stringify(rule.const) + '.')
  }
  if (rule.enum && !rule.enum.includes(value)) {
    errors.push(path + ': expected one of ' + rule.enum.map((choice) => JSON.stringify(choice)).join(', ') + '.')
  }

  if (typeof value === 'string') {
    const size = [...value].length
    if (size < rule.minLength) errors.push(path + ': must contain at least ' + rule.minLength + ' character(s).')
    if (size > rule.maxLength) errors.push(path + ': must contain at most ' + rule.maxLength + ' characters.')
    if (rule.pattern && !new RegExp(rule.pattern, 'u').test(value)) {
      const hint = path.endsWith('.color') ? 'use a six-digit hex color such as #F5EBD6' :
        path.endsWith('.id') ? 'start with a letter and use only letters, digits, underscores, or hyphens' :
          'must match ' + rule.pattern
      errors.push(path + ': ' + hint + '.')
    }
  }
  if (typeof value === 'number') {
    if (value < rule.minimum) errors.push(path + ': must be at least ' + rule.minimum + '.')
    if (value > rule.maximum) errors.push(path + ': must be at most ' + rule.maximum + '.')
  }
  if (Array.isArray(value)) {
    if (value.length < rule.minItems) errors.push(path + ': must contain at least ' + rule.minItems + ' item(s).')
    if (value.length > rule.maxItems) {
      errors.push(path + ': must contain at most ' + rule.maxItems + ' items.')
      return
    }
    if (rule.items) value.forEach((item, index) => check(item, rule.items, schema, path + '[' + index + ']', errors))
  }
  if (valueTypes.object(value)) {
    for (const name of rule.required ?? []) {
      if (!Object.hasOwn(value, name)) errors.push(path + '.' + name + ': required field is missing.')
    }
    for (const [name, property] of Object.entries(rule.properties ?? {})) {
      if (Object.hasOwn(value, name)) check(value[name], property, schema, path + '.' + name, errors)
    }
  }

  for (const clause of rule.allOf ?? []) {
    const conditionErrors = []
    check(value, clause.if, schema, path, conditionErrors)
    if (conditionErrors.length === 0) check(value, clause.then, schema, path, errors)
  }
}

export function validatePlaygroundJson(lesson, schema) {
  const errors = []
  check(lesson, schema, schema, '$', errors)
  if (errors.length > 0) return errors

  // JSON Schema checks individual IDs. Animation IDs also have rules across objects and steps.
  const seen = new Map()
  for (const [stepIndex, step] of lesson.steps.entries()) {
    const stepIds = new Map()
    for (const [index, { id, type }] of step.objects.entries()) {
      const path = '$.steps[' + stepIndex + '].objects[' + index + ']'
      if (stepIds.has(id)) {
        errors.push(path + '.id: duplicate ID ' + JSON.stringify(id) + ' (first used at ' + stepIds.get(id) + '.id).')
      } else {
        stepIds.set(id, path)
      }
      const first = seen.get(id)
      if (first && first.type !== type) {
        errors.push(path + '.type: ID ' + JSON.stringify(id) + ' must keep type ' + JSON.stringify(first.type) + ' (first used at ' + first.path + ').')
      } else if (!first) {
        seen.set(id, { type, path })
      }
    }
  }
  return errors
}
