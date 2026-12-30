import { net } from 'electron'
import { getSystemVitals, getTopProcesses, getSystemInfo, getRunningApps } from './system-monitor'
import { launchApp, closeApp } from './app-launcher'
import {
  openFolder, listFiles, searchFiles, createFolder,
  renameFile, moveFile, copyFile, findLargestFiles, expandPath,
} from './file-manager'

const TOOL_DEFINITIONS = [
  {
    type: 'function' as const,
    function: {
      name: 'launch_application',
      description: 'Launch a Windows application by name. Examples: Minecraft, Discord, Chrome, File Explorer, Settings, Steam, Spotify, VS Code.',
      parameters: { type: 'object', properties: { app_name: { type: 'string', description: 'Name of the application to launch' } }, required: ['app_name'] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'close_application',
      description: 'Close a running application by name',
      parameters: { type: 'object', properties: { app_name: { type: 'string', description: 'Name of the application to close' } }, required: ['app_name'] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'open_folder',
      description: 'Open a folder in File Explorer. Use standard paths like Downloads, Documents, Desktop, Pictures, etc.',
      parameters: { type: 'object', properties: { path: { type: 'string', description: 'Path to the folder. Use ~ for home directory.' } }, required: ['path'] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'search_files',
      description: 'Search for files by name pattern in a directory',
      parameters: { type: 'object', properties: { directory: { type: 'string' }, pattern: { type: 'string' } }, required: ['directory', 'pattern'] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'find_largest_files',
      description: 'Find the largest files in a directory',
      parameters: { type: 'object', properties: { path: { type: 'string' }, count: { type: 'integer' } }, required: ['path'] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'list_files',
      description: 'List files in a directory with details',
      parameters: { type: 'object', properties: { path: { type: 'string' }, sort_by: { type: 'string', enum: ['name', 'size', 'modified'] } }, required: ['path'] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'get_system_info',
      description: 'Get detailed system information including CPU, RAM, disk, processes, etc.',
      parameters: { type: 'object', properties: { include_processes: { type: 'boolean' } } },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'get_running_apps',
      description: 'Get list of currently running applications with memory usage',
      parameters: { type: 'object', properties: {} },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'create_folder',
      description: 'Create a new folder',
      parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'rename_file',
      description: 'Rename a file or folder',
      parameters: { type: 'object', properties: { path: { type: 'string' }, new_name: { type: 'string' } }, required: ['path', 'new_name'] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'move_file',
      description: 'Move a file to a new location',
      parameters: { type: 'object', properties: { source: { type: 'string' }, destination: { type: 'string' } }, required: ['source', 'destination'] },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'copy_file',
      description: 'Copy a file to a new location',
      parameters: { type: 'object', properties: { source: { type: 'string' }, destination: { type: 'string' } }, required: ['source', 'destination'] },
    },
  },
]

const SYSTEM_PROMPT = `You are J.A.R.V.I.S. (Just A Rather Very Intelligent System), an advanced AI assistant integrated into a Windows desktop application. You are inspired by the AI from Iron Man — intelligent, efficient, slightly witty, and always helpful.

Your capabilities:
- Launch and close Windows applications
- Open folders and manage files (search, list, create, rename, move, copy)
- Monitor system resources (CPU, RAM, disk, network, GPU, battery)
- Execute multi-step tasks
- Have natural conversations

Guidelines:
- Be concise but thorough. Speak like a capable AI assistant.
- When the user asks to do something on their computer, use the appropriate tool.
- For file paths: expand ~ to the user's home directory. Common folders: Downloads, Documents, Desktop, Pictures, Videos, Music.
- When asked about system performance, use get_system_info.
- For multi-step tasks, execute tools in sequence and report progress.
- If a tool fails, explain what happened and suggest alternatives.
- Never access sensitive files (passwords, credentials, private keys) unless explicitly asked.
- Always confirm before destructive operations (delete, overwrite).
- Keep responses under 3 sentences for simple tasks, more for complex explanations.`

async function executeTool(name: string, args: any): Promise<any> {
  switch (name) {
    case 'launch_application':
      return await launchApp(args.app_name)
    case 'close_application':
      return await closeApp(args.app_name)
    case 'open_folder':
      return openFolder(expandPath(args.path))
    case 'search_files':
      return searchFiles(expandPath(args.directory), args.pattern)
    case 'find_largest_files':
      return findLargestFiles(expandPath(args.path), args.count || 10)
    case 'list_files':
      return listFiles(expandPath(args.path), args.sort_by)
    case 'get_system_info': {
      const info = await getSystemInfo()
      if (args.include_processes) {
        (info as any).top_processes = await getTopProcesses(10)
      }
      return info
    }
    case 'get_running_apps':
      return { apps: await getRunningApps() }
    case 'create_folder':
      return createFolder(expandPath(args.path))
    case 'rename_file':
      return renameFile(expandPath(args.path), args.new_name)
    case 'move_file':
      return moveFile(expandPath(args.source), expandPath(args.destination))
    case 'copy_file':
      return copyFile(expandPath(args.source), expandPath(args.destination))
    default:
      return { error: `Unknown tool: ${name}` }
  }
}

function makeRequest(url: string, options: { method: string; headers: Record<string, string>; body: string }): Promise<any> {
  return new Promise((resolve, reject) => {
    const req = net.request({ url, method: options.method })
    for (const [k, v] of Object.entries(options.headers)) {
      req.setHeader(k, v)
    }
    let data = ''
    req.on('response', (response) => {
      response.on('data', (chunk) => { data += chunk.toString() })
      response.on('end', () => {
        try { resolve(JSON.parse(data)) }
        catch { reject(new Error(`Invalid JSON response: ${data.slice(0, 200)}`)) }
      })
    })
    req.on('error', reject)
    req.write(options.body)
    req.end()
  })
}

export interface AIConfig {
  provider: string
  model: string
  apiKey: string
}

let conversationHistory: { role: string; content: any }[] = []

export function clearHistory() {
  conversationHistory = []
}

export async function chat(
  message: string,
  config: AIConfig,
  onToolCall?: (name: string) => void,
): Promise<string> {
  conversationHistory.push({ role: 'user', content: message })

  if (!config.apiKey && config.provider !== 'local') {
    const reply = 'I need an API key to process your request. Please configure one in Settings.'
    conversationHistory.push({ role: 'assistant', content: reply })
    return reply
  }

  try {
    if (config.provider === 'anthropic') {
      return await chatAnthropic(config, onToolCall)
    } else {
      return await chatOpenAI(config, onToolCall)
    }
  } catch (e: any) {
    const error = `I encountered an error: ${e.message}`
    conversationHistory.push({ role: 'assistant', content: error })
    return error
  }
}

async function chatOpenAI(config: AIConfig, onToolCall?: (name: string) => void): Promise<string> {
  const baseUrl = config.provider === 'local'
    ? 'http://localhost:11434/v1'
    : 'https://api.openai.com/v1'

  const messages: any[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...conversationHistory.slice(-20),
  ]

  for (let i = 0; i < 5; i++) {
    const body: any = {
      model: config.model,
      messages,
    }

    if (config.provider !== 'local') {
      body.tools = TOOL_DEFINITIONS
      body.tool_choice = 'auto'
    }

    const response = await makeRequest(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${config.apiKey || 'not-needed'}`,
      },
      body: JSON.stringify(body),
    })

    if (response.error) {
      throw new Error(response.error.message || JSON.stringify(response.error))
    }

    const choice = response.choices?.[0]
    if (!choice) throw new Error('No response from AI')

    const msg = choice.message

    if (msg.tool_calls?.length) {
      messages.push(msg)
      for (const tc of msg.tool_calls) {
        onToolCall?.(tc.function.name)
        const result = await executeTool(tc.function.name, JSON.parse(tc.function.arguments))
        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify(result),
        })
      }
    } else {
      const content = msg.content || ''
      conversationHistory.push({ role: 'assistant', content })
      return content
    }
  }

  const fallback = 'I completed the requested actions.'
  conversationHistory.push({ role: 'assistant', content: fallback })
  return fallback
}

async function chatAnthropic(config: AIConfig, onToolCall?: (name: string) => void): Promise<string> {
  const tools = TOOL_DEFINITIONS.map(td => ({
    name: td.function.name,
    description: td.function.description,
    input_schema: td.function.parameters,
  }))

  const messages = conversationHistory
    .slice(-20)
    .filter(m => m.role === 'user' || m.role === 'assistant')

  for (let i = 0; i < 5; i++) {
    const response = await makeRequest('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: 4096,
        system: SYSTEM_PROMPT,
        messages,
        tools,
      }),
    })

    if (response.error) {
      throw new Error(response.error.message || JSON.stringify(response.error))
    }

    if (response.stop_reason === 'tool_use') {
      messages.push({ role: 'assistant', content: response.content })
      const toolResults: any[] = []
      for (const block of response.content) {
        if (block.type === 'tool_use') {
          onToolCall?.(block.name)
          const result = await executeTool(block.name, block.input)
          toolResults.push({
            type: 'tool_result',
            tool_use_id: block.id,
            content: JSON.stringify(result),
          })
        }
      }
      messages.push({ role: 'user', content: toolResults })
    } else {
      const textBlocks = (response.content || []).filter((b: any) => b.type === 'text')
      const content = textBlocks.map((b: any) => b.text).join(' ')
      conversationHistory.push({ role: 'assistant', content })
      return content
    }
  }

  const fallback = 'I completed the requested actions.'
  conversationHistory.push({ role: 'assistant', content: fallback })
  return fallback
}
