import { useEffect } from 'react'
import { useStore } from './store/useStore'
import { initBackendListeners } from './services/backend'
import Header from './components/Header/Header'
import LeftSidebar from './components/LeftSidebar/LeftSidebar'
import AICore from './components/AICore/AICore'
import RightSidebar from './components/RightSidebar/RightSidebar'
import CommandInput from './components/CommandInput/CommandInput'
import Settings from './components/Settings/Settings'
import './App.css'

export default function App() {
  const { settings, settingsOpen } = useStore()

  useEffect(() => {
    initBackendListeners()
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
    <div className="jarvis-app">
      <div className="grid-bg" />
      <Header />
      <main className="main-content">
        <LeftSidebar />
        <AICore />
        <RightSidebar />
      </main>
      <CommandInput />
      {settingsOpen && <Settings />}
    </div>
  )
}
