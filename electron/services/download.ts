import { existsSync, mkdirSync, renameSync, writeFileSync } from 'fs'
import { dirname } from 'path'

export async function download(url: string, path: string) {
  if (existsSync(path)) return
  mkdirSync(dirname(path), { recursive: true })
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Could not download a speech model (${response.status})`)
  writeFileSync(`${path}.part`, Buffer.from(await response.arrayBuffer()))
  renameSync(`${path}.part`, path)
}
