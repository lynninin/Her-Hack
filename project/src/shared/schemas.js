const text = { type: 'string', minLength: 1 }
const idList = { type: 'array', items: text, uniqueItems: true }

function object(properties) {
  return {
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  }
}

export const Concept = object({
  id: text,
  title: text,
  summary: text,
  subject: text,
})

export const DiagnosticQuiz = object({
  id: text,
  questions: {
    type: 'array',
    minItems: 1,
    items: object({
      id: text,
      conceptId: text,
      prompt: text,
      options: { type: 'array', items: text, minItems: 2 },
    }),
  },
})

export const QuizAnalysis = object({
  quizId: text,
  score: { type: 'number', minimum: 0, maximum: 1 },
  gapConceptIds: idList,
  focusConceptIds: idList,
})

export const VisualSpec = object({
  conceptId: text,
  title: text,
  description: text,
  renderer: { enum: ['svg', 'canvas', 'css'] },
  steps: { type: 'array', items: text, minItems: 1 },
})

export const GameSpec = object({
  conceptId: text,
  title: text,
  instructions: text,
  type: { enum: ['matching', 'sequence'] },
  items: {
    type: 'array',
    minItems: 1,
    items: object({ id: text, prompt: text, target: text }),
  },
})

export const StudyProgress = object({
  totalStudySeconds: { type: 'integer', minimum: 0 },
  learnedConceptIds: idList,
})
