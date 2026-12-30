// Runs in its own process: systeminformation blocks its thread for up to a second.
import si from 'systeminformation'
import os from 'os'

let prevCpuTimes: { idle: number; total: number } | null = null
let cachedGpu = { model: 'N/A', usage: 0 }
let cachedDisk = { size: 0, used: 0, use: 0 }
let cachedBattery = { percent: -1, charging: false, has: false }
let cachedNetwork = { sent: 0, received: 0 }
let pollCount = 0
const HARDWARE_EVERY_POLLS = 8

function getCpuUsage(): number {
  const cpus = os.cpus()
  let idle = 0, total = 0
  for (const c of cpus) {
    idle += c.times.idle
    total += c.times.user + c.times.nice + c.times.sys + c.times.irq + c.times.idle
  }
  if (!prevCpuTimes) {
    prevCpuTimes = { idle, total }
    return 0
  }
  const dIdle = idle - prevCpuTimes.idle
  const dTotal = total - prevCpuTimes.total
  prevCpuTimes = { idle, total }
  return dTotal > 0 ? Math.round((1 - dIdle / dTotal) * 1000) / 10 : 0
}

// These take Windows seconds to answer, so they are fetched in the background and the last known values are used
let fetchingNetwork = false
function refreshNetwork() {
  if (fetchingNetwork) return
  fetchingNetwork = true
  si.networkStats()
    .then(([main]) => { cachedNetwork = { sent: main?.tx_sec || 0, received: main?.rx_sec || 0 } })
    .catch(() => {})
    .finally(() => { fetchingNetwork = false })
}

function refreshHardware() {
  si.fsSize().then(([disk]) => { if (disk) cachedDisk = { size: disk.size, used: disk.used, use: disk.use } }).catch(() => {})
  si.battery().then((b) => { cachedBattery = { percent: b.percent, charging: b.isCharging, has: b.hasBattery } }).catch(() => {})
  si.graphics().then(({ controllers: [gpu] }) => {
    if (gpu) cachedGpu = { model: gpu.model || 'N/A', usage: gpu.utilizationGpu ?? 0 }
  }).catch(() => {})
}

async function getSystemVitals() {
  refreshNetwork()
  if (pollCount++ % HARDWARE_EVERY_POLLS === 0) refreshHardware()

  const total = os.totalmem()
  const used = total - os.freemem()
  const seconds = Math.floor(os.uptime())
  const twoDigits = (n: number) => String(n).padStart(2, '0')
  const MB = 1024 * 1024

  return {
    cpu: getCpuUsage(),
    ram: Math.round((used / total) * 1000) / 10,
    ramTotal: Math.round(total / MB),
    ramUsed: Math.round(used / MB),
    disk: Math.round(cachedDisk.use * 10) / 10,
    diskTotal: Math.round(cachedDisk.size / MB),
    diskUsed: Math.round(cachedDisk.used / MB),
    networkSent: Math.round(cachedNetwork.sent),
    networkRecv: Math.round(cachedNetwork.received),
    gpu: cachedGpu.model,
    gpuUsage: cachedGpu.usage,
    battery: cachedBattery.has ? Math.round(cachedBattery.percent) : -1,
    batteryCharging: cachedBattery.charging,
    uptime: `${Math.floor(seconds / 3600)}:${twoDigits(Math.floor(seconds / 60) % 60)}:${twoDigits(seconds % 60)}`,
  }
}

async function getTopProcesses(n = 10) {
  const procs = await si.processes()
  const sorted = procs.list
    .filter((p: any) => p.memRss > 0)
    .sort((a: any, b: any) => b.memRss - a.memRss)
    .slice(0, n)
    .map((p: any) => ({
      pid: p.pid,
      name: p.name,
      memory_mb: Math.round(p.memRss / 1024 / 10.24) / 100,
      cpu_percent: Math.round(p.cpu * 10) / 10,
    }))
  return sorted
}

async function getSystemInfo() {
  const [osInfo, cpuInfo, memInfo] = await Promise.all([
    si.osInfo(),
    si.cpu(),
    si.mem(),
  ])
  return {
    system: osInfo.platform,
    distro: osInfo.distro,
    release: osInfo.release,
    hostname: os.hostname(),
    arch: osInfo.arch,
    cpu_model: `${cpuInfo.manufacturer} ${cpuInfo.brand}`,
    cpu_cores: cpuInfo.cores,
    cpu_speed: `${cpuInfo.speed} GHz`,
    ram_total_gb: Math.round(memInfo.total / (1024 * 1024 * 1024) * 10) / 10,
  }
}

async function getRunningApps() {
  const procs = await si.processes()
  const seen = new Set<string>()
  const apps: { pid: number; name: string; memory_mb: number }[] = []

  for (const p of procs.list) {
    if (!seen.has(p.name) && p.memRss > 1024 * 10) {
      seen.add(p.name)
      apps.push({
        pid: p.pid,
        name: p.name,
        memory_mb: Math.round(p.memRss / 1024 / 10.24) / 100,
      })
    }
  }

  apps.sort((a, b) => b.memory_mb - a.memory_mb)
  return apps.slice(0, 30)
}

const handlers: Record<string, (...args: any[]) => Promise<any>> = { getSystemVitals, getTopProcesses, getSystemInfo, getRunningApps }

process.parentPort.on('message', async ({ data: { id, method, args } }) => {
  try {
    process.parentPort.postMessage({ id, result: await handlers[method](...args) })
  } catch (e: any) {
    process.parentPort.postMessage({ id, error: e.message })
  }
})
