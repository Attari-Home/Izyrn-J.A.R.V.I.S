import { useEffect, useState } from 'react'
import { useStore, Theme } from '../../store/useStore'
import { saveSettingsToBackend } from '../../services/backend'
import './Settings.css'

type Tab = 'ai' | 'voice' | 'routines' | 'appearance' | 'system'

const DEFAULT_MODELS: Record<string, string> = {
  local: 'qwen2.5:3b',
  openai: 'gpt-4o',
  anthropic: 'claude-haiku-5-5',
}

export default function Settings() {
  const { settings, updateSettings, setSettingsOpen } = useStore()
  const [tab, setTab] = useState<Tab>('ai')

  const [microphones, setMicrophones] = useState<MediaDeviceInfo[]>([])

  useEffect(() => {
    navigator.mediaDevices?.enumerateDevices().then((devices) => {
      setMicrophones(devices.filter((d) => d.kind === 'audioinput' && !['default', 'communications', ''].includes(d.deviceId)))
    }).catch(() => {})
  }, [])

  const [routines, setRoutines] = useState<{ name: string; actions: string }[] | null>(null)
  useEffect(() => { window.electronAPI?.getRoutines().then(setRoutines) }, [])
  const editRoutine = (index: number, change: { name?: string; actions?: string }) =>
    setRoutines((all) => all!.map((r, i) => i === index ? { ...r, ...change } : r))

  const close = () => {
    if (routines) window.electronAPI?.saveRoutines(routines)
    saveSettingsToBackend()
    setSettingsOpen(false)
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'ai', label: 'AI' },
    { id: 'voice', label: 'VOICE' },
    { id: 'routines', label: 'ROUTINES' },
    { id: 'appearance', label: 'APPEARANCE' },
    { id: 'system', label: 'SYSTEM' },
  ]

  return (
    <div className="settings-overlay" onClick={(e) => {
      if (e.target === e.currentTarget) close()
    }}>
      <div className="settings-modal glass-panel">
        <div className="settings-header">
          <span className="section-title" style={{ marginBottom: 0 }}>Configuration</span>
          <button className="settings-close" onClick={close}>✕</button>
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
                  onChange={(e) => updateSettings({ aiProvider: e.target.value, aiModel: DEFAULT_MODELS[e.target.value] })}
                  className="setting-select"
                >
                  <option value="openai">OpenAI</option>
                  <option value="anthropic">Anthropic</option>
                  <option value="local">On this PC (free)</option>
                </select>
              </SettingGroup>

              <SettingGroup label="Model">
                <input
                  type="text"
                  value={settings.aiModel}
                  onChange={(e) => updateSettings({ aiModel: e.target.value })}
                  className="setting-input"
                  placeholder="qwen2.5:3b"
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

              <SettingGroup label="Remember things about me">
                <ToggleSwitch
                  value={settings.conversationMemory}
                  onChange={(v) => updateSettings({ conversationMemory: v })}
                />
              </SettingGroup>

              <div className="setting-info">
                The AI on this PC is free and private. OpenAI or Anthropic are smarter but need a paid API key.
              </div>
            </div>
          )}

          {tab === 'voice' && (
            <div className="settings-section">
              <SettingGroup label="Microphone">
                <select
                  value={settings.microphoneId}
                  onChange={(e) => updateSettings({ microphoneId: e.target.value })}
                  className="setting-select"
                >
                  <option value="default">Windows default</option>
                  {microphones.map((m) => <option key={m.deviceId} value={m.deviceId}>{m.label}</option>)}
                </select>
              </SettingGroup>

              <SettingGroup label="Always Speak Responses">
                <ToggleSwitch
                  value={settings.alwaysSpeak}
                  onChange={(v) => updateSettings({ alwaysSpeak: v })}
                />
              </SettingGroup>

              <SettingGroup label="ElevenLabs API Key">
                <input
                  type="password"
                  value={settings.elevenlabsApiKey}
                  onChange={(e) => updateSettings({ elevenlabsApiKey: e.target.value })}
                  className="setting-input"
                  placeholder="Paste your ElevenLabs key for AI voice"
                />
              </SettingGroup>

              <SettingGroup label="ElevenLabs Voice ID">
                <select
                  value={settings.elevenlabsVoiceId}
                  onChange={(e) => updateSettings({ elevenlabsVoiceId: e.target.value })}
                  className="setting-select"
                >
                  <option value="">Daniel, British (Default)</option>
                  <option value="21m00Tcm4TlvDq8ikWAM">Rachel</option>
                  <option value="29vD33N1CtxCmqQRPOHJ">Drew</option>
                  <option value="2EiwWnXFnvU5JabPnv8n">Clyde</option>
                  <option value="5Q0t7uMcjvnagumLfvZi">Paul</option>
                  <option value="AZnzlk1XvdvUeBnXmlld">Domi</option>
                  <option value="EXAVITQu4vr4xnSDxMaL">Bella</option>
                  <option value="ErXwobaYiN019PkySvjV">Antoni</option>
                  <option value="MF3mGyEYCl7XYWbV9V6O">Elli</option>
                  <option value="TxGEqnHWrfWFTfGW9XjX">Josh</option>
                  <option value="VR6AewLTigWG4xSOukaG">Arnold</option>
                  <option value="pNInz6obpgDQGcFmaJgB">Adam</option>
                  <option value="yoZ06aMxZJJ28mfd3POQ">Sam</option>
                </select>
              </SettingGroup>

              <SettingGroup label="Built-in Voice">
                <select
                  value={settings.localVoice}
                  onChange={(e) => updateSettings({ localVoice: e.target.value })}
                  className="setting-select"
                >
                  <option value="alan">Alan, British (Default, fastest)</option>
                  <option value="bm_george">George, British (slower)</option>
                  <option value="bm_lewis">Lewis, British (slower)</option>
                  <option value="bm_daniel">Daniel, British (slower)</option>
                  <option value="bm_fable">Fable, British (slower)</option>
                </select>
              </SettingGroup>

              <SettingGroup label="Speech Speed">
                <div className="setting-slider-row">
                  <input
                    type="range"
                    min="0.5"
                    max="2"
                    step="0.05"
                    value={settings.speechSpeed}
                    onChange={(e) => updateSettings({ speechSpeed: parseFloat(e.target.value) })}
                    className="setting-slider"
                  />
                  <span className="setting-slider-value">{settings.speechSpeed.toFixed(2)}x</span>
                </div>
              </SettingGroup>

              <SettingGroup label="Start with 'Hey Jarvis'">
                <ToggleSwitch
                  value={settings.wakeWord}
                  onChange={(v) => updateSettings({ wakeWord: v })}
                />
              </SettingGroup>

              <div className="setting-info">
                JARVIS is always listening and replies when you pause. Say "stop" to interrupt. The built-in voice is free and works offline. An ElevenLabs key (starts with sk_) is optional.
              </div>
            </div>
          )}

          {tab === 'routines' && (
            <div className="settings-section">
              <div className="setting-info">
                Say the name and JARVIS does everything next to it, in order. You can also add one by voice: "When I say movie time, close Chrome and set the volume to 80".
              </div>
              {(routines || []).map((routine, i) => (
                <div key={i} className="routine">
                  <input
                    value={routine.name}
                    onChange={(e) => editRoutine(i, { name: e.target.value })}
                    className="setting-input routine-name"
                    placeholder="What you say"
                  />
                  <input
                    value={routine.actions}
                    onChange={(e) => editRoutine(i, { actions: e.target.value })}
                    className="setting-input"
                    placeholder="open Spotify, set the volume to 40"
                  />
                  <button className="settings-close" title="Delete" onClick={() => setRoutines(routines!.filter((_, n) => n !== i))}>✕</button>
                </div>
              ))}
              <button className="settings-save-btn" onClick={() => setRoutines([...(routines || []), { name: '', actions: '' }])}>ADD ROUTINE</button>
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
              <SettingGroup label="Allowed without asking (when off, JARVIS asks first)">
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

              <SettingGroup label="Keep listening when I close the window">
                <ToggleSwitch
                  value={settings.runInBackground}
                  onChange={(v) => updateSettings({ runInBackground: v })}
                />
              </SettingGroup>

              <SettingGroup label="Floating window over other apps">
                <ToggleSwitch
                  value={settings.miniWindow}
                  onChange={(v) => updateSettings({ miniWindow: v })}
                />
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
          <button className="settings-save-btn" onClick={close}>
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
