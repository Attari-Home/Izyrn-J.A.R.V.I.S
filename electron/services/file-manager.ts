import { readdirSync, statSync, mkdirSync, renameSync, copyFileSync, existsSync } from 'fs'
import { join, resolve, basename, dirname } from 'path'
import { homedir } from 'os'
import { shell } from 'electron'
import { cpSync, rmSync } from 'fs'

const SAFE_ROOTS = [
  join(homedir(), 'Documents'),
  join(homedir(), 'Downloads'),
  join(homedir(), 'Desktop'),
  join(homedir(), 'Pictures'),
  join(homedir(), 'Videos'),
  join(homedir(), 'Music'),
]

export function isSafePath(path: string): boolean {
  const resolved = resolve(path)
  return SAFE_ROOTS.some(root => resolved === root || resolved.startsWith(root + '\\') || resolved.startsWith(root + '/'))
}

export function expandPath(p: string): string {
  if (p.startsWith('~')) {
    p = homedir() + p.slice(1)
  }

  const known: Record<string, string> = {
    downloads: join(homedir(), 'Downloads'),
    documents: join(homedir(), 'Documents'),
    desktop: join(homedir(), 'Desktop'),
    pictures: join(homedir(), 'Pictures'),
    videos: join(homedir(), 'Videos'),
    music: join(homedir(), 'Music'),
    home: homedir(),
  }

  const lower = p.toLowerCase().trim()
  if (known[lower]) return known[lower]

  return p
}

export function openFolder(path: string): { success: boolean; path?: string; error?: string } {
  const resolved = resolve(expandPath(path))
  if (!existsSync(resolved)) {
    return { success: false, error: `Path does not exist: ${path}` }
  }
  const target = statSync(resolved).isDirectory() ? resolved : dirname(resolved)
  shell.openPath(target)
  return { success: true, path: target }
}

export function listFiles(path: string, sortBy = 'name', reverse = false) {
  const resolved = resolve(expandPath(path))
  if (!existsSync(resolved)) {
    return { success: false, error: `Directory not found: ${path}` }
  }

  try {
    const entries = readdirSync(resolved)
    const files = entries.map(name => {
      try {
        const full = join(resolved, name)
        const stat = statSync(full)
        return {
          name,
          path: full,
          is_dir: stat.isDirectory(),
          size: stat.isDirectory() ? 0 : stat.size,
          modified: stat.mtime.toISOString(),
        }
      } catch {
        return null
      }
    }).filter(Boolean) as any[]

    if (sortBy === 'size') files.sort((a, b) => reverse ? a.size - b.size : b.size - a.size)
    else if (sortBy === 'modified') files.sort((a, b) => reverse ? a.modified.localeCompare(b.modified) : b.modified.localeCompare(a.modified))
    else files.sort((a, b) => {
      if (a.is_dir !== b.is_dir) return a.is_dir ? -1 : 1
      return a.name.toLowerCase().localeCompare(b.name.toLowerCase())
    })

    return { success: true, path: resolved, files, count: files.length }
  } catch (e: any) {
    return { success: false, error: e.message }
  }
}

export function searchFiles(root: string, pattern: string, maxResults = 50) {
  const resolved = resolve(expandPath(root))
  if (!existsSync(resolved)) {
    return { success: false, error: `Path not found: ${root}` }
  }

  const results: any[] = []
  const patternLower = pattern.toLowerCase()

  function walk(dir: string) {
    if (results.length >= maxResults) return
    try {
      for (const name of readdirSync(dir)) {
        if (results.length >= maxResults) return
        const full = join(dir, name)
        try {
          const stat = statSync(full)
          if (patternLower === '' || name.toLowerCase().includes(patternLower)) {
            results.push({
              name,
              path: full,
              is_dir: stat.isDirectory(),
              size: stat.size,
              modified: stat.mtime.toISOString(),
            })
          }
          if (stat.isDirectory()) walk(full)
        } catch {}
      }
    } catch {}
  }

  walk(resolved)
  return { success: true, results, count: results.length }
}

export function createFolder(path: string) {
  const resolved = resolve(expandPath(path))
  if (!isSafePath(resolved)) {
    return { success: false, error: 'Path is outside allowed directories' }
  }
  try {
    mkdirSync(resolved, { recursive: true })
    return { success: true, path: resolved }
  } catch (e: any) {
    return { success: false, error: e.message }
  }
}

export function renameFile(oldPath: string, newName: string) {
  const resolved = resolve(expandPath(oldPath))
  if (!isSafePath(resolved)) {
    return { success: false, error: 'Path is outside allowed directories' }
  }
  if (!existsSync(resolved)) {
    return { success: false, error: `File not found: ${oldPath}` }
  }
  const newPath = join(dirname(resolved), newName)
  try {
    renameSync(resolved, newPath)
    return { success: true, old_path: resolved, new_path: newPath }
  } catch (e: any) {
    return { success: false, error: e.message }
  }
}

export function moveFile(src: string, dst: string) {
  const srcResolved = resolve(expandPath(src))
  const dstResolved = resolve(expandPath(dst))
  if (!isSafePath(srcResolved) || !isSafePath(dstResolved)) {
    return { success: false, error: 'Path is outside allowed directories' }
  }
  try {
    renameSync(srcResolved, dstResolved)
    return { success: true, src: srcResolved, dst: dstResolved }
  } catch (e: any) {
    return { success: false, error: e.message }
  }
}

export function copyFile(src: string, dst: string) {
  const dstResolved = resolve(expandPath(dst))
  if (!isSafePath(dstResolved)) {
    return { success: false, error: 'Destination is outside allowed directories' }
  }
  const srcResolved = resolve(expandPath(src))
  try {
    if (statSync(srcResolved).isDirectory()) {
      cpSync(srcResolved, dstResolved, { recursive: true })
    } else {
      copyFileSync(srcResolved, dstResolved)
    }
    return { success: true, src: srcResolved, dst: dstResolved }
  } catch (e: any) {
    return { success: false, error: e.message }
  }
}

export function findLargestFiles(path: string, n = 20) {
  const resolved = resolve(expandPath(path))
  if (!existsSync(resolved)) {
    return { success: false, error: `Path not found: ${path}` }
  }

  const files: { name: string; path: string; size: number; size_mb: number }[] = []

  function walk(dir: string) {
    try {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        try {
          const stat = statSync(full)
          if (stat.isFile()) {
            files.push({ name, path: full, size: stat.size, size_mb: Math.round(stat.size / (1024 * 1024) * 100) / 100 })
          } else if (stat.isDirectory()) {
            walk(full)
          }
        } catch {}
      }
    } catch {}
  }

  walk(resolved)
  files.sort((a, b) => b.size - a.size)
  return { success: true, files: files.slice(0, n) }
}
