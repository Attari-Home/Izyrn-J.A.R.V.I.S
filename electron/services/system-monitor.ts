import si from 'systeminformation'
import os from 'os'

let lastNetStats = { tx: 0, rx: 0, time: 0 }

export async function getSystemVitals() {
  const [cpu, mem, disk, net, battery, graphics] = await Promise.all([
    si.currentLoad().catch(() => ({ currentLoad: 0 })),
    si.mem().catch(() => ({ total: 0, used: 0, active: 0 })),
    si.fsSize().catch(() => [{ size: 0, used: 0, use: 0 }]),
    si.networkStats().catch(() => [{ tx_sec: 0, rx_sec: 0 }]),
    si.battery().catch(() => ({ percent: -1, isCharging: false, hasBattery: false })),
    si.graphics().catch(() => ({ controllers: [] })),
  ])

  const mainDisk = disk[0] || { size: 0, used: 0, use: 0 }
  const mainNet = net[0] || { tx_sec: 0, rx_sec: 0 }
  const gpu = graphics.controllers?.[0]

  const uptimeSeconds = os.uptime()
  const hours = Math.floor(uptimeSeconds / 3600)
  const minutes = Math.floor((uptimeSeconds % 3600) / 60)
  const seconds = Math.floor(uptimeSeconds % 60)
  const uptime = `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`

  const memObj = mem as any

  return {
    cpu: Math.round((cpu as any).currentLoad * 10) / 10,
    ram: Math.round(((memObj.active || memObj.used) / memObj.total) * 1000) / 10,
    ramTotal: Math.round(memObj.total / (1024 * 1024)),
    ramUsed: Math.round((memObj.active || memObj.used) / (1024 * 1024)),
    disk: Math.round(mainDisk.use * 10) / 10,
    diskTotal: Math.round(mainDisk.size / (1024 * 1024)),
    diskUsed: Math.round(mainDisk.used / (1024 * 1024)),
    networkSent: Math.round(mainNet.tx_sec || 0),
    networkRecv: Math.round(mainNet.rx_sec || 0),
    gpu: gpu?.model || 'N/A',
    gpuUsage: gpu?.utilizationGpu ?? 0,
    battery: battery.hasBattery ? Math.round(battery.percent) : -1,
    batteryCharging: battery.isCharging,
    uptime,
  }
}

export async function getTopProcesses(n = 10) {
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

export async function getSystemInfo() {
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

export async function getRunningApps() {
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
