import { app, session, webContents } from "electron"
import os from "os"
import v8 from "v8"
import vm from "vm"

export interface ProcessMetricSummary {
    pid: number
    type: string
    cpuPercent: number
    memoryMB: number
}

export interface SystemResourceMetrics {
    timestamp: number
    totalCpuPercent: number
    totalMemoryMB: number
    systemTotalMemMB: number
    systemFreeMemMB: number
    systemMemUsedPercent: number
    cpuCores: number
    gpuCompositing: string
    gpuVideoDecode: string
    gpuRasterization: string
    processCount: number
    processes: ProcessMetricSummary[]
    status: "optimal" | "elevated" | "high"
}

// Static hardware constants cached once at module load (avoid repeated os.cpus() allocations)
const CPU_CORES = Math.max(1, os.cpus()?.length || 4)
const SYSTEM_TOTAL_MEM_MB = Math.round(os.totalmem() / (1024 * 1024))

// Cache Chromium GPU feature status for 30s to avoid frequent GPU process IPC queries on 2s polls
const GPU_STATUS_TTL_MS = 30_000
let cachedGpuStatus = { compositing: "unknown", videoDecode: "unknown", rasterization: "unknown", fetchedAt: 0 }

function getCachedGpuStatus() {
    const now = Date.now()
    if (now - cachedGpuStatus.fetchedAt < GPU_STATUS_TTL_MS && cachedGpuStatus.compositing !== "unknown") {
        return cachedGpuStatus
    }
    try {
        const gpu = app.getGPUFeatureStatus() as unknown as Record<string, string>
        cachedGpuStatus = {
            compositing: gpu.gpu_compositing || "unknown",
            videoDecode: gpu.video_decode || "unknown",
            rasterization: gpu.rasterization || gpu.gpu_rasterization || "unknown",
            fetchedAt: now
        }
    } catch {
        // ignore if GPU status unavailable
    }
    return cachedGpuStatus
}

let mainGcFn: (() => void) | null | undefined = undefined
function triggerMainV8Gc(): boolean {
    if (mainGcFn === undefined) {
        try {
            if (typeof (global as any).gc === "function") {
                mainGcFn = (global as any).gc
            } else {
                v8.setFlagsFromString("--expose_gc")
                const fn = vm.runInNewContext("gc")
                mainGcFn = typeof fn === "function" ? fn : null
            }
        } catch {
            mainGcFn = null
        }
    }
    if (!mainGcFn) return false
    try {
        mainGcFn()
        return true
    } catch {
        return false
    }
}

export function collectSystemResourceMetrics(): SystemResourceMetrics {
    const appMetrics = app.getAppMetrics()
    const processes: ProcessMetricSummary[] = appMetrics.map((m) => ({
        pid: m.pid,
        type: m.type,
        cpuPercent: Number((m.cpu?.percentCPUUsage || 0).toFixed(1)),
        memoryMB: Math.round((m.memory?.workingSetSize || 0) / 1024)
    }))

    const totalCpuPercent = Number(processes.reduce((sum, p) => sum + p.cpuPercent, 0).toFixed(1))
    const totalMemoryMB = processes.reduce((sum, p) => sum + p.memoryMB, 0)

    const systemFreeMemMB = Math.round(os.freemem() / (1024 * 1024))
    const systemMemUsedPercent = SYSTEM_TOTAL_MEM_MB > 0 ? Math.round(((SYSTEM_TOTAL_MEM_MB - systemFreeMemMB) / SYSTEM_TOTAL_MEM_MB) * 100) : 0

    const gpu = getCachedGpuStatus()
    const normalizedCpu = totalCpuPercent / CPU_CORES
    const status: "optimal" | "elevated" | "high" = normalizedCpu > 60 || totalMemoryMB > 2400 || systemMemUsedPercent > 90 ? "high" : normalizedCpu > 30 || totalMemoryMB > 1400 || systemMemUsedPercent > 80 ? "elevated" : "optimal"

    return {
        timestamp: Date.now(),
        totalCpuPercent,
        totalMemoryMB,
        systemTotalMemMB: SYSTEM_TOTAL_MEM_MB,
        systemFreeMemMB,
        systemMemUsedPercent,
        cpuCores: CPU_CORES,
        gpuCompositing: gpu.compositing,
        gpuVideoDecode: gpu.videoDecode,
        gpuRasterization: gpu.rasterization,
        processCount: processes.length,
        processes: processes.sort((a, b) => b.memoryMB - a.memoryMB),
        status
    }
}

export async function trimElectronMemory(clearHttpCache = false): Promise<{ trimmed: boolean; memoryBeforeMB: number; memoryAfterMB: number }> {
    const before = collectSystemResourceMetrics().totalMemoryMB
    try {
        if (clearHttpCache && session?.defaultSession) {
            await session.defaultSession.clearCache()
            if (typeof session.defaultSession.clearCodeCaches === "function") {
                await session.defaultSession.clearCodeCaches({})
            }
        }
        // Real V8 GC in main process (works even without --expose-gc CLI flag)
        triggerMainV8Gc()

        // Trigger V8 GC in live renderer windows when --expose-gc is active
        const gcTasks: Promise<any>[] = []
        for (const wc of webContents.getAllWebContents()) {
            if (!wc.isDestroyed() && !wc.isCrashed()) {
                gcTasks.push(wc.executeJavaScript("if (typeof window.gc === 'function') window.gc()", true).catch(() => {}))
            }
        }
        if (gcTasks.length) {
            await Promise.race([Promise.all(gcTasks), new Promise((r) => setTimeout(r, 400))])
        }
    } catch {
        // ignore
    }
    const after = collectSystemResourceMetrics().totalMemoryMB
    return {
        trimmed: true,
        memoryBeforeMB: before,
        memoryAfterMB: after
    }
}
