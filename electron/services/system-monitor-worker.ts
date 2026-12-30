// Runs in its own process: systeminformation blocks its thread for up to a second.
import si from 'systeminformation'
import os from 'os'

let prevCpuTimes: { idle: number; total: number } | null = null
let cachedGpu = { model: 'N/A', usage: 0 }
let cachedDisk = { size: 0, used: 0, use: 0 }
let cachedBattery = { percent: -1, charging: false, has: false }
let slowPollCount = 0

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

async function getSystemVitals() {
  const cpuPercent = getCpuUsage()

  const [mem, net] = await Promise.all([
    si.mem().catch(() => ({ total: 0, used: 0, active: 0 })),
    si.networkStats().catch(() => [{ tx_sec: 0, rx_sec: 0 }]),
  ])

  // heavy queries run every ~8th call (~32 seconds at 4s interval)
  if (slowPollCount % 8 === 0) {
    const [disk, battery, graphics] = await Promise.all([
      si.fsSize().catch(() => [{ size: 0, used: 0, use: 0 }]),
      si.battery().catch(() => ({ percent: -1, isCharging: false, hasBattery: false })),
      si.graphics().catch(() => ({ controllers: [] })),
    ])
    const d = disk[0] || { size: 0, used: 0, use: 0 }
    cachedDisk = { size: d.size, used: d.used, use: d.use }
    cachedBattery = { percent: battery.percent, charging: battery.isCharging, has: battery.hasBattery }
    const gpu = graphics.controllers?.[0]
    cachedGpu = { model: gpu?.model || 'N/A', usage: gpu?.utilizationGpu ?? 0 }
  }
  slowPollCount++

  const mainNet = net[0] || { tx_sec: 0, rx_sec: 0 }

  const uptimeSeconds = os.uptime()
  const hours = Math.floor(uptimeSeconds / 3600)
  const minutes = Math.floor((uptimeSeconds % 3600) / 60)
  const seconds = Math.floor(uptimeSeconds % 60)
  const uptime = `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`

  const memObj = mem as any

  return {
    cpu: cpuPercent,
    ram: Math.round(((memObj.active || memObj.used) / memObj.total) * 1000) / 10,
    ramTotal: Math.round(memObj.total / (1024 * 1024)),
    ramUsed: Math.round((memObj.active || memObj.used) / (1024 * 1024)),
    disk: Math.round(cachedDisk.use * 10) / 10,
    diskTotal: Math.round(cachedDisk.size / (1024 * 1024)),
    diskUsed: Math.round(cachedDisk.used / (1024 * 1024)),
    networkSent: Math.round(mainNet.tx_sec || 0),
    networkRecv: Math.round(mainNet.rx_sec || 0),
    gpu: cachedGpu.model,
    gpuUsage: cachedGpu.usage,
    battery: cachedBattery.has ? Math.round(cachedBattery.percent) : -1,
    batteryCharging: cachedBattery.charging,
    uptime,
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
