import { Route, Routes } from 'react-router'
import AnimationPage from './animations/AnimationPage.jsx'
import Navbar from './components/Navbar.jsx'
import ForestPage from './forest/ForestPage.jsx'
import GamePage from './games/GamePage.jsx'
import ConceptSelection from './pages/ConceptSelection.jsx'
import DiagnosticQuiz from './pages/DiagnosticQuiz.jsx'
import Home from './pages/Home.jsx'
import Upload from './pages/Upload.jsx'

export default function App() {
  return (
    <>
      <Navbar />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/upload" element={<Upload />} />
          <Route path="/quiz" element={<DiagnosticQuiz />} />
          <Route path="/concepts" element={<ConceptSelection />} />
          <Route path="/animations" element={<AnimationPage />} />
          <Route path="/games" element={<GamePage />} />
          <Route path="/forest" element={<ForestPage />} />
          <Route path="*" element={<h1>Page not found</h1>} />
        </Routes>
      </main>
    </>
  )
}
