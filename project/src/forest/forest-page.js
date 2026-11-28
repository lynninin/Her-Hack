import { loadStudyProgress } from './progress.js'

export function renderForestPage(main) {
  const progress = loadStudyProgress()
  const title = document.createElement('h1')
  title.textContent = 'Knowledge forest'
  const time = document.createElement('p')
  time.textContent = `Total study time: ${progress.totalStudySeconds} seconds`
  const list = document.createElement('ul')

  for (const conceptId of progress.learnedConceptIds) {
    const tree = document.createElement('li')
    tree.textContent = conceptId
    list.append(tree)
  }
  main.append(title, time, list)
}
