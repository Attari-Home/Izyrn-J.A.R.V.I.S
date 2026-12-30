import { createWorker } from './worker'

const call = createWorker('system-monitor-worker.js')

export const getSystemVitals = (): Promise<any> => call('getSystemVitals')
export const getTopProcesses = (n?: number): Promise<any[]> => call('getTopProcesses', n)
export const getSystemInfo = (): Promise<any> => call('getSystemInfo')
export const getRunningApps = (): Promise<{ pid: number; name: string; memory_mb: number }[]> => call('getRunningApps')
