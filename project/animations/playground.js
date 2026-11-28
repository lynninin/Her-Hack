import { validatePlaygroundJson } from './playgroundValidation.js'

const form = document.querySelector('.json-playground-form')
const editor = document.getElementById('playground-json')
const renderButton = document.getElementById('playground-render')
const feedback = document.getElementById('playground-feedback')
const message = document.getElementById('playground-message')
const issues = document.getElementById('playground-errors')
const visibleErrorLimit = 12
let revision = 0
let schemaRequest
let validated

function show(kind, summary, errors = []) {
  feedback.dataset.state = kind
  message.textContent = summary
  issues.replaceChildren(...errors.slice(0, visibleErrorLimit).map((error) => {
    const item = document.createElement('li')
    item.textContent = error
    return item
  }))
  issues.hidden = errors.length === 0
  feedback.hidden = summary === ''
}

function clearFeedback() {
  revision++
  validated = undefined
  renderButton.disabled = true
  show('', '')
}

function loadSchema() {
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

async function validateInput(event) {
  event.preventDefault()
  clearFeedback()
  const requestRevision = revision
  const source = editor.value

  if (!source.trim()) {
    show('error', 'Paste an animation JSON specification before validating.')
    return
  }

  let lesson
  try {
    lesson = JSON.parse(source)
  } catch (error) {
    show('error', 'Invalid JSON syntax.', [error.message])
    return
  }

  show('', 'Checking animation JSON…')
  try {
    const schema = await loadSchema()
    if (requestRevision !== revision || editor.value !== source) return
    const errors = validatePlaygroundJson(lesson, schema)
    if (errors.length === 0) {
      validated = { source, lesson }
      renderButton.disabled = false
      show('success', 'Valid animation JSON.')
      return
    }

    const summary = errors.length === 1 ? '1 validation error.' : errors.length + ' validation errors.'
    const detail = errors.length > visibleErrorLimit ? ' Showing the first ' + visibleErrorLimit + '.' : ''
    show('error', summary + detail, errors)
  } catch {
    if (requestRevision === revision) {
      show('error', 'Could not validate against visualSchema.json. Check that the file is available and try again.')
    }
  }
}

export function connectPlayground(renderLesson) {
  form.addEventListener('input', clearFeedback)
  form.addEventListener('reset', clearFeedback)
  form.addEventListener('submit', validateInput)
  renderButton.addEventListener('click', () => {
    if (!validated || validated.source !== editor.value) {
      clearFeedback()
      return
    }
    renderLesson(validated.lesson)
    show('success', 'Animation loaded.')
  })
}
