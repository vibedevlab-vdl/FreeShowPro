<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import type { SystemResourceMetrics } from "../../../../electron/pro/resourceOptimizer"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain } from "../../../IPC/main"
    import { isOptimizedMode, showsCache, undoHistory } from "../../../stores"
    import { newToast } from "../../../utils/common"
    import {
        activePerformanceProfile,
        applyPerformanceProfile,
        PERFORMANCE_PROFILES,
        pruneFrontendCaches,
        type PerformanceProfileId
    } from "../../../utils/performanceGuard"
    import Icon from "../../helpers/Icon.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    const profileList = Object.values(PERFORMANCE_PROFILES)

    let metrics: SystemResourceMetrics | null = null
    let pollTimer: ReturnType<typeof setInterval> | null = null
    let trimming = false
    let lastTrimSummary = ""

    async function fetchMetrics() {
        try {
            const res = await requestMain(Main.PRO_SYSTEM_METRICS)
            if (res) metrics = res
        } catch {
            // fallback in non-electron mode
        }
    }

    onMount(() => {
        fetchMetrics()
        pollTimer = setInterval(fetchMetrics, 2000)
    })

    onDestroy(() => {
        if (pollTimer) clearInterval(pollTimer)
    })

    function selectProfile(id: PerformanceProfileId) {
        const { profile, pruneStats } = applyPerformanceProfile(id)
        newToast(`Performance Mode: ${profile.name}`)
        if (pruneStats.evictedShows || pruneStats.trimmedHistory) {
            lastTrimSummary = `Pruned ${pruneStats.evictedShows} idle show(s), ${pruneStats.trimmedHistory} history entries`
        }
        fetchMetrics()
    }

    async function handleTrimMemory(clearHttpCache = false) {
        trimming = true
        try {
            const frontendStats = pruneFrontendCaches(20, 30)
            const electronRes = await requestMain(Main.PRO_TRIM_MEMORY, { clearHttpCache })
            const savedMB = electronRes ? Math.max(0, electronRes.memoryBeforeMB - electronRes.memoryAfterMB) : 0
            lastTrimSummary = `Freed ${savedMB} MB Electron RAM · Evicted ${frontendStats.evictedShows} idle shows · Trimmed ${frontendStats.trimmedHistory} history items`
            newToast("Memory & caches optimized")
            await fetchMetrics()
        } finally {
            trimming = false
        }
    }

    $: statusColor = !metrics ? "#64748b" : metrics.status === "optimal" ? "#10b981" : metrics.status === "elevated" ? "#f59e0b" : "#ef4444"
    $: cachedShowCount = Object.keys($showsCache || {}).length
    $: historyCount = ($undoHistory || []).length
</script>

<div class="perf-root">
    <div class="top-cards">
        <div class="stat-card">
            <div class="stat-label">App CPU Load</div>
            <div class="stat-value" style="color: {statusColor};">
                {metrics ? `${metrics.totalCpuPercent}%` : "—"}
            </div>
            <div class="stat-sub">{metrics ? `${metrics.cpuCores} CPU threads · ${metrics.processCount} procs` : "Sampling..."}</div>
        </div>

        <div class="stat-card">
            <div class="stat-label">App RAM Usage</div>
            <div class="stat-value">{metrics ? `${metrics.totalMemoryMB} MB` : "—"}</div>
            <div class="stat-sub">
                {metrics ? `System: ${metrics.systemMemUsedPercent}% used (${metrics.systemFreeMemMB} MB free)` : "Sampling..."}
            </div>
        </div>

        <div class="stat-card">
            <div class="stat-label">GPU Hardware Engine</div>
            <div class="stat-value small">{metrics ? metrics.gpuCompositing.replace(/_/g, " ") : "—"}</div>
            <div class="stat-sub">
                {metrics ? `Decode: ${metrics.gpuVideoDecode} · Raster: ${metrics.gpuRasterization}` : "Checking GPU..."}
            </div>
        </div>

        <div class="stat-card">
            <div class="stat-label">Frontend Memory</div>
            <div class="stat-value small">{cachedShowCount} Cached Shows</div>
            <div class="stat-sub">Undo Stack: {historyCount} · Eco UI: {$isOptimizedMode ? "ON" : "OFF"}</div>
        </div>
    </div>

    <div class="section">
        <div class="sec-head">
            <h4>Performance Profile</h4>
            <div class="trim-actions">
                <MaterialButton variant="outlined" icon="reset" disabled={trimming} on:click={() => handleTrimMemory(false)}>
                    Trim RAM & Idle Caches
                </MaterialButton>
                <MaterialButton variant="outlined" icon="delete" disabled={trimming} on:click={() => handleTrimMemory(true)}>
                    Deep Clean (+HTTP Cache)
                </MaterialButton>
            </div>
        </div>

        <div class="profile-grid">
            {#each profileList as prof}
                <button
                    class="prof-card"
                    class:active={$activePerformanceProfile === prof.id}
                    on:click={() => selectProfile(prof.id)}
                >
                    <div class="prof-top">
                        <strong>{prof.name}</strong>
                        <span class="fps-tag">NDI {prof.recommendedNdiFps}fps</span>
                    </div>
                    <p>{prof.description}</p>
                </button>
            {/each}
        </div>

        {#if lastTrimSummary}
            <div class="trim-banner">
                <Icon id="check" size={0.95} white />
                <span>{lastTrimSummary}</span>
            </div>
        {/if}
    </div>

    {#if metrics?.processes?.length}
        <div class="section">
            <h4>Live Process Breakdown (CPU & RAM)</h4>
            <div class="proc-table-wrap">
                <table class="proc-table">
                    <thead>
                        <tr>
                            <th>Process Type</th>
                            <th>PID</th>
                            <th>CPU</th>
                            <th>Memory (Working Set)</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each metrics.processes as proc}
                            <tr>
                                <td><strong>{proc.type}</strong></td>
                                <td><code>{proc.pid}</code></td>
                                <td>{proc.cpuPercent}%</td>
                                <td>{proc.memoryMB} MB</td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        </div>
    {/if}
</div>

<style>
    .perf-root {
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-width: 740px;
        max-width: 92vw;
    }

    .top-cards {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 10px;
    }

    .stat-card {
        padding: 12px;
        border-radius: 8px;
        background: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .stat-label {
        font-size: 0.72em;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        opacity: 0.68;
        font-weight: 700;
    }

    .stat-value {
        font-size: 1.45em;
        font-weight: 800;
        line-height: 1.15;
    }

    .stat-value.small {
        font-size: 1.02em;
        text-transform: capitalize;
    }

    .stat-sub {
        font-size: 0.72em;
        opacity: 0.66;
    }

    .section {
        padding: 12px 14px;
        border-radius: 8px;
        background: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .sec-head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
    }

    h4 {
        margin: 0;
        font-size: 0.82em;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        opacity: 0.75;
    }

    .trim-actions {
        display: flex;
        gap: 8px;
    }

    .profile-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
    }

    .prof-card {
        padding: 11px;
        border-radius: 8px;
        background: var(--primary);
        border: 1px solid var(--primary-lighter);
        color: var(--text);
        text-align: left;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .prof-card.active {
        border-color: var(--secondary);
        background: rgba(59, 130, 246, 0.16);
    }

    .prof-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 6px;
        font-size: 0.86em;
    }

    .fps-tag {
        font-size: 0.72em;
        padding: 2px 6px;
        border-radius: 999px;
        background: rgba(16, 185, 129, 0.18);
        color: #6ee7b7;
        font-weight: 700;
    }

    .prof-card p {
        margin: 0;
        font-size: 0.76em;
        opacity: 0.75;
        line-height: 1.35;
    }

    .trim-banner {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 10px;
        border-radius: 6px;
        background: rgba(16, 185, 129, 0.15);
        border: 1px solid rgba(16, 185, 129, 0.4);
        font-size: 0.8em;
    }

    .proc-table-wrap {
        max-height: 200px;
        overflow-y: auto;
    }

    .proc-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.8em;
    }

    .proc-table th,
    .proc-table td {
        text-align: left;
        padding: 6px 8px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    }

    .proc-table th {
        opacity: 0.65;
        font-weight: 600;
    }
</style>
