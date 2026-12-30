import { useEffect, useState } from 'react'
import { useStore } from './store/useStore'
import { initBackendListeners } from './services/backend'
import Header from './components/Header/Header'
import LeftSidebar from './components/LeftSidebar/LeftSidebar'
import AICore from './components/AICore/AICore'
import RightSidebar from './components/RightSidebar/RightSidebar'
import VoiceControl from './components/VoiceControl/VoiceControl'
import Settings from './components/Settings/Settings'
import './App.css'

// Matches the longest animation in App.css
const STARTUP_MS = 2600

export default function App() {
  const [starting, setStarting] = useState(true)
  const { settings, settingsOpen } = useStore()

  useEffect(() => {
    initBackendListeners()
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => setStarting(false), STARTUP_MS)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    const theme = settings.theme === 'cyan' ? '' : settings.theme
    if (theme) {
      document.documentElement.setAttribute('data-theme', theme)
    } else {
      document.documentElement.removeAttribute('data-theme')
    }
  }, [settings.theme])

  return (
    <div className={`jarvis-app ${starting ? 'starting' : ''}`}>
      <div className="grid-bg" />
      <Header />
      <main className="main-content">
        <LeftSidebar />
        <AICore />
        <RightSidebar />
      </main>
      <VoiceControl />
      {starting && <div className="startup-text">INITIALISING J.A.R.V.I.S.</div>}
      {settingsOpen && <Settings />}
    </div>
  )
}
