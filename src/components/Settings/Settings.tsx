import { useState, useEffect } from 'react'
import { useStore, Theme } from '../../store/useStore'
import { getVoices } from '../../services/voice'
import { saveSettingsToBackend } from '../../services/backend'
import './Settings.css'

type Tab = 'ai' | 'voice' | 'appearance' | 'system'

export default function Settings() {
  const { settings, updateSettings, setSettingsOpen } = useStore()
  const [tab, setTab] = useState<Tab>('ai')
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])

  useEffect(() => {
    const loadVoices = () => setVoices(getVoices())
    loadVoices()
    speechSynthesis.addEventListener('voiceschanged', loadVoices)
    return () => speechSynthesis.removeEventListener('voiceschanged', loadVoices)
  }, [])

  const handleSave = () => {
    saveSettingsToBackend()
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'ai', label: 'AI' },
    { id: 'voice', label: 'VOICE' },
    { id: 'appearance', label: 'APPEARANCE' },
    { id: 'system', label: 'SYSTEM' },
  ]

  return (
    <div className="settings-overlay" onClick={(e) => {
      if (e.target === e.currentTarget) setSettingsOpen(false)
    }}>
      <div className="settings-modal glass-panel">
        <div className="settings-header">
          <span className="section-title" style={{ marginBottom: 0 }}>Configuration</span>
          <button className="settings-close" onClick={() => setSettingsOpen(false)}>✕</button>
        </div>

        <div className="settings-tabs">
          {tabs.map((t) => (
            <button
              key={t.id}
              className={`settings-tab ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="settings-content">
          {tab === 'ai' && (
            <div className="settings-section">
              <SettingGroup label="AI Provider">
                <select
                  value={settings.aiProvider}
                  onChange={(e) => updateSettings({ aiProvider: e.target.value })}
                  className="setting-select"
                >
                  <option value="openai">OpenAI</option>
                  <option value="anthropic">Anthropic</option>
                  <option value="local">Local (Ollama)</option>
                  <option value="custom">Custom Endpoint</option>
                </select>
              </SettingGroup>

              <SettingGroup label="Model">
                <input
                  type="text"
                  value={settings.aiModel}
                  onChange={(e) => updateSettings({ aiModel: e.target.value })}
                  className="setting-input"
                  placeholder="e.g., gpt-4, claude-sonnet-4-20250514"
                />
              </SettingGroup>

              <SettingGroup label="API Key">
                <input
                  type="password"
                  value={settings.apiKey}
                  onChange={(e) => updateSettings({ apiKey: e.target.value })}
                  className="setting-input"
                  placeholder="Enter your API key"
                />
              </SettingGroup>

              <SettingGroup label="Conversation Memory">
                <ToggleSwitch
                  value={settings.conversationMemory}
                  onChange={(v) => updateSettings({ conversationMemory: v })}
                />
              </SettingGroup>
            </div>
          )}

          {tab === 'voice' && (
            <div className="settings-section">
              <SettingGroup label="Voice">
                <select
                  value={settings.voiceId}
                  onChange={(e) => updateSettings({ voiceId: e.target.value })}
                  className="setting-select"
                >
                  <option value="">System Default</option>
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>{v.name}</option>
                  ))}
                </select>
              </SettingGroup>

              <SettingGroup label="Speech Speed">
                <div className="setting-slider-row">
                  <input
                    type="range"
                    min="0.5"
                    max="2"
                    step="0.1"
                    value={settings.speechSpeed}
                    onChange={(e) => updateSettings({ speechSpeed: parseFloat(e.target.value) })}
                    className="setting-slider"
                  />
                  <span className="setting-slider-value">{settings.speechSpeed.toFixed(1)}x</span>
                </div>
              </SettingGroup>

              <SettingGroup label="Wake Word ('Hey Jarvis')">
                <ToggleSwitch
                  value={settings.wakeWord}
                  onChange={(v) => updateSettings({ wakeWord: v })}
                />
              </SettingGroup>

              <SettingGroup label="Voice Activation">
                <ToggleSwitch
                  value={settings.voiceActivation}
                  onChange={(v) => updateSettings({ voiceActivation: v })}
                />
              </SettingGroup>
            </div>
          )}

          {tab === 'appearance' && (
            <div className="settings-section">
              <SettingGroup label="Color Theme">
                <div className="theme-grid">
                  {(['cyan', 'blue', 'purple', 'red'] as Theme[]).map((t) => (
                    <button
                      key={t}
                      className={`theme-btn theme-${t} ${settings.theme === t ? 'active' : ''}`}
                      onClick={() => updateSettings({ theme: t })}
                    >
                      <span className="theme-swatch" />
                      <span>{t.toUpperCase()}</span>
                    </button>
                  ))}
                </div>
              </SettingGroup>

              <SettingGroup label="Animation Quality">
                <select
                  value={settings.animationQuality}
                  onChange={(e) => updateSettings({ animationQuality: e.target.value as any })}
                  className="setting-select"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </SettingGroup>

              <SettingGroup label="Particle Density">
                <div className="setting-slider-row">
                  <input
                    type="range"
                    min="20"
                    max="200"
                    step="10"
                    value={settings.particleDensity}
                    onChange={(e) => updateSettings({ particleDensity: parseInt(e.target.value) })}
                    className="setting-slider"
                  />
                  <span className="setting-slider-value">{settings.particleDensity}%</span>
                </div>
              </SettingGroup>
            </div>
          )}

          {tab === 'system' && (
            <div className="settings-section">
              <SettingGroup label="Permissions">
                <div className="permissions-grid">
                  {Object.entries(settings.permissions).map(([key, value]) => (
                    <div key={key} className="permission-row">
                      <span className="permission-label">
                        {key.replace(/([A-Z])/g, ' $1').toUpperCase()}
                      </span>
                      <ToggleSwitch
                        value={value}
                        onChange={(v) =>
                          updateSettings({
                            permissions: { ...settings.permissions, [key]: v },
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              </SettingGroup>

              <SettingGroup label="Start with Windows">
                <ToggleSwitch
                  value={settings.startWithWindows}
                  onChange={(v) => updateSettings({ startWithWindows: v })}
                />
              </SettingGroup>
            </div>
          )}
        </div>

        <div className="settings-footer">
          <button className="settings-save-btn" onClick={() => { handleSave(); setSettingsOpen(false) }}>
            SAVE & CLOSE
          </button>
        </div>
      </div>
    </div>
  )
}

function SettingGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="setting-group">
      <label className="setting-label">{label}</label>
      {children}
    </div>
  )
}

function ToggleSwitch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      className={`toggle-switch ${value ? 'toggle-on' : ''}`}
      onClick={() => onChange(!value)}
    >
      <span className="toggle-knob" />
    </button>
  )
}
