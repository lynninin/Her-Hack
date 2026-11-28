import mockData from '../shared/mockData.json'
import VisualRenderer from './VisualRenderer.jsx'

export default function AnimationPage() {
  return (
    <>
      <h1>Learning animations</h1>
      <VisualRenderer spec={mockData.visualSpec} />
    </>
  )
}
