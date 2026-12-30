import { app, utilityProcess, UtilityProcess } from 'electron'
import { join } from 'path'

/** Starts a helper process on first use and returns a function that calls its methods. */
export function createWorker(file: string) {
  let worker: UtilityProcess | null = null
  let nextId = 0
  const pending = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>()

  const start = (): UtilityProcess => {
    const started = utilityProcess.fork(join(__dirname, file), [join(app.getPath('appData'), 'JARVIS', 'models')])
    started.on('message', ({ id, result, error }) => {
      const request = pending.get(id)
      pending.delete(id)
      if (error) request?.reject(new Error(error))
      else request?.resolve(result)
    })
    started.on('exit', () => {
      worker = null
      pending.forEach(({ reject }) => reject(new Error(`${file} stopped`)))
      pending.clear()
    })
    return started
  }

  return (method: string, ...args: any[]): Promise<any> => new Promise((resolve, reject) => {
    const id = nextId++
    pending.set(id, { resolve, reject })
    worker ??= start()
    worker.postMessage({ id, method, args })
  })
}
