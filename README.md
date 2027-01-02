# J.A.R.V.I.S.

**Just A Rather Very Intelligent System**

A fully functional AI desktop assistant for Windows with a futuristic Iron Man-inspired interface. JARVIS can listen to your voice, understand natural language, control your computer, launch applications, manage files, and monitor your system — all through a stunning holographic UI.

## Download

[**Download J.A.R.V.I.S. for Windows**](https://github.com/Attari-Home/Izyrn-J.A.R.V.I.S/releases/latest/download/JARVIS-Setup.exe)

It also needs the free [Ollama](https://ollama.com/download) app, which runs the AI on your PC. J.A.R.V.I.S. downloads its AI and speech models the first time it starts.

Updates download by themselves and install when the app closes, so the next launch is the new version. Every push to `main` publishes one.

## Features

- **Futuristic HUD Interface** — Animated AI core with particle systems, energy rings, proximity radar, and holographic panels
- **Voice Interaction** — Speech-to-text and text-to-speech with wake word support ("Hey Jarvis")
- **AI Brain** — Configurable AI provider (OpenAI, Anthropic, local via Ollama) with tool calling for real computer control
- **System Monitoring** — Real-time CPU, RAM, disk, GPU, network, and battery stats
- **Application Control** — Launch and close Windows applications by name
- **Web Browsing** — Opens websites and searches in Firefox, or your default browser if Firefox isn't installed
- **File Management** — Search, list, create, rename, move, and copy files through natural language
- **Multi-step Automation** — Execute complex commands like "find the largest files in my Downloads"
- **Permission System** — Granular control over what JARVIS can access
- **Themes** — Cyan, Blue, Purple, and Red color schemes
- **Emergency Stop** — Instant kill switch for all AI activity

## Fix typos

Select text in any app and say "fix my typos". J.A.R.V.I.S. corrects the spelling and punctuation in place. Press Ctrl+Z to undo it.

## Homework helper

Say "help me with my homework". J.A.R.V.I.S. reads the question on your screen (or you read it out), gives one hint at a time and checks your sums, but never tells you the answer. It also runs quizzes: "quiz me on the 7 times table", "my spelling words are ..." and "test my spelling".

## Prerequisites

- **Windows 10/11**
- **Node.js 18+** — [nodejs.org](https://nodejs.org)

That's it. No Python needed — everything runs in Electron/Node.js.

## Quick Start

### 1. Install Dependencies

```bash
scripts\install.bat
```

Or manually:

```bash
npm install
```

### 2. Start JARVIS

```bash
scripts\start-dev.bat
```

Or manually:

```bash
npm start
```

### 3. Configure AI

1. Open Settings (gear icon)
2. Go to the **AI** tab
3. Select your provider (OpenAI, Anthropic, Local, or Custom)
4. Enter your API key
5. Choose a model (e.g., `gpt-4`, `claude-sonnet-4-20250514`)
6. Click **Save & Close**

### Local AI (No API Key)

You can use JARVIS with a local AI model via [Ollama](https://ollama.ai):

1. Install Ollama
2. Run `ollama pull llama3.2`
3. In Settings, set provider to **Local (Ollama)** and model to `llama3.2`

## Usage Examples

**Voice or text:**
- "Hey Jarvis, open Minecraft"
- "What's using the most RAM?"
- "Open my Downloads folder"
- "Find the largest files in Downloads"
- "Open Discord and Chrome"
- "Search for screenshots in my Pictures"
- "What's my CPU usage?"
- "Create a new folder called Projects on my Desktop"

## Architecture

```
├── electron/              # Electron main process + Node.js services
│   ├── main.ts            # IPC handlers, window management
│   ├── preload.ts         # Context bridge API
│   └── services/
│       ├── system-monitor.ts   # CPU, RAM, disk, GPU, battery
│       ├── app-launcher.ts     # Launch/close Windows apps
│       ├── file-manager.ts     # File operations
│       └── ai-service.ts       # AI provider integration + tool calling
├── src/                   # React + TypeScript frontend
│   ├── components/        # UI (AICore, Sidebars, Header, Settings)
│   ├── services/          # Backend IPC, voice services
│   └── store/             # Zustand state management
└── scripts/               # Startup and build scripts
```

## Building for Production

```bash
scripts\build.bat
```

This creates a Windows installer in the `release/` folder.

## Security

- API keys are stored locally in `%APPDATA%/JARVIS/settings.json`
- File operations are restricted to safe directories (Documents, Downloads, Desktop, Pictures, Videos, Music)
- Destructive operations require confirmation through the AI
- All actions are logged in the Telemetry panel
- Emergency STOP button instantly halts all AI activity
- Granular permission toggles for each capability

## License

MIT
