import Tree from './Tree.jsx'
import { loadStudyProgress } from './progress.js'

export default function ForestPage() {
  const progress = loadStudyProgress()

  return (
    <>
      <h1>Knowledge forest</h1>
      <p>Total study time: {progress.totalStudySeconds} seconds</p>
      <ul>
        {progress.learnedConceptIds.map((conceptId) => (
          <Tree key={conceptId} conceptId={conceptId} />
        ))}
      </ul>
    </>
  )
}
