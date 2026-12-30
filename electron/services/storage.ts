import { app } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

const folder = () => join(app.getPath('appData'), 'JARVIS')

export function load<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(join(folder(), file), 'utf-8'))
  } catch {
    return fallback
  }
}

export function save(file: string, data: unknown) {
  mkdirSync(folder(), { recursive: true })
  writeFileSync(join(folder(), file), JSON.stringify(data, null, 2))
}
