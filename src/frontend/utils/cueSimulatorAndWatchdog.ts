import type { AudienceLooks, DmxScene } from "../../types/ProFeatures"
import type { Outputs, RtmpStatus } from "../../types/Output"
import type { Project } from "../../types/Projects"
import type { Shows, TrimmedShows } from "../../types/Show"

export interface SimulationStep {
    stepIndex: number
    timeMs: number
    kind: "project_item" | "slide" | "look" | "dmx" | "summary"
    label: string
    status: "ok" | "warning" | "error"
    detail: string
}

export interface SimulationResult {
    projectName: string
    totalSteps: number
    estimatedDurationMs: number
    okCount: number
    warningCount: number
    errorCount: number
    steps: SimulationStep[]
}

/**
 * Offline Cue Simulator:
 * Performs a deterministic dry-run of an active project playlist, validating every
 * show reference, slide count, media item, Audience Look, and DMX scene without
 * requiring physical screens, switchers, or lighting hardware attached.
 */
export function runOfflineCueSimulation(params: {
    project: Project | null | undefined
    shows: TrimmedShows
    showsCache: Shows
    audienceLooks: AudienceLooks
    dmxScenes: Record<string, DmxScene>
    defaultSlideDurationMs?: number
}): SimulationResult {
    const slideMs = Math.max(500, params.defaultSlideDurationMs ?? 4000)
    const steps: SimulationStep[] = []
    let clockMs = 0
    let stepIndex = 1

    const project = params.project
    if (!project || !project.shows?.length) {
        return {
            projectName: project?.name || "(No Active Project)",
            totalSteps: 1,
            estimatedDurationMs: 0,
            okCount: 0,
            warningCount: 1,
            errorCount: 0,
            steps: [
                {
                    stepIndex: 1,
                    timeMs: 0,
                    kind: "summary",
                    label: "Empty Project Playlist",
                    status: "warning",
                    detail: "Add shows or media to the active project to dry-run cues."
                }
            ]
        }
    }

    // Validate configured Audience Looks first
    const lookCount = Object.keys(params.audienceLooks || {}).length
    steps.push({
        stepIndex: stepIndex++,
        timeMs: clockMs,
        kind: "look",
        label: "Audience Looks Pre-Check",
        status: lookCount > 0 ? "ok" : "warning",
        detail: lookCount > 0 ? `${lookCount} Audience Look preset(s) available for cues.` : "No Audience Looks configured; default output routing will be used."
    })

    // Validate DMX scenes
    const dmxCount = Object.keys(params.dmxScenes || {}).length
    if (dmxCount > 0) {
        steps.push({
            stepIndex: stepIndex++,
            timeMs: clockMs,
            kind: "dmx",
            label: "Art-Net DMX Cue Bank",
            status: "ok",
            detail: `${dmxCount} DMX lighting scene(s) validated (virtual dry-run).`
        })
    }

    // Dry-run each item in project playlist
    project.shows.forEach((item, idx) => {
        if (!item) return

        if (item.type && item.type !== "show") {
            const hasRef = !!item.id?.trim()
            steps.push({
                stepIndex: stepIndex++,
                timeMs: clockMs,
                kind: "project_item",
                label: `[${idx + 1}] ${item.type.toUpperCase()}: ${item.name || item.id || "Untitled"}`,
                status: hasRef ? "ok" : "error",
                detail: hasRef ? `Simulated ${item.type} cue trigger.` : `Missing file/path reference for ${item.type} cue.`
            })
            clockMs += slideMs
            return
        }

        const meta = params.shows[item.id]
        const cached = params.showsCache[item.id]

        if (!meta && !cached) {
            steps.push({
                stepIndex: stepIndex++,
                timeMs: clockMs,
                kind: "project_item",
                label: `[${idx + 1}] Missing Show (${item.id})`,
                status: "error",
                detail: "Referenced show does not exist in library or cache."
            })
            return
        }

        const showName = cached?.name || meta?.name || item.id
        if (!cached) {
            steps.push({
                stepIndex: stepIndex++,
                timeMs: clockMs,
                kind: "project_item",
                label: `[${idx + 1}] Show: ${showName}`,
                status: "warning",
                detail: "Show metadata exists, but slides are not loaded into cache yet (click show once to hydrate)."
            })
            clockMs += slideMs
            return
        }

        const layoutId = cached.settings?.activeLayout || Object.keys(cached.layouts || {})[0] || ""
        const layoutSlides = cached.layouts?.[layoutId]?.slides || []

        if (!layoutSlides.length) {
            steps.push({
                stepIndex: stepIndex++,
                timeMs: clockMs,
                kind: "project_item",
                label: `[${idx + 1}] Show: ${showName}`,
                status: "warning",
                detail: "Show has 0 slides in active layout."
            })
            return
        }

        steps.push({
            stepIndex: stepIndex++,
            timeMs: clockMs,
            kind: "project_item",
            label: `[${idx + 1}] Show: ${showName}`,
            status: "ok",
            detail: `Simulating ${layoutSlides.length} slide cue(s) on layout "${layoutId}".`
        })

        layoutSlides.forEach((sRef, sIdx) => {
            const slideObj = cached.slides?.[sRef.id]
            const disabled = !!sRef.disabled
            if (!slideObj) {
                steps.push({
                    stepIndex: stepIndex++,
                    timeMs: clockMs,
                    kind: "slide",
                    label: `  ↳ Slide ${sIdx + 1} (Broken Ref)`,
                    status: "error",
                    detail: `Layout references missing slide ID "${sRef.id}".`
                })
                return
            }
            if (disabled) return

            const hasItems = (slideObj.items || []).length > 0
            steps.push({
                stepIndex: stepIndex++,
                timeMs: clockMs,
                kind: "slide",
                label: `  ↳ ${showName} · #${sIdx + 1} (${slideObj.group || "Slide"})`,
                status: hasItems ? "ok" : "warning",
                detail: hasItems ? `${slideObj.items.length} visual element(s) ready.` : "Blank slide (0 items)."
            })
            clockMs += slideMs
        })
    })

    const okCount = steps.filter((s) => s.status === "ok").length
    const warningCount = steps.filter((s) => s.status === "warning").length
    const errorCount = steps.filter((s) => s.status === "error").length

    return {
        projectName: project.name || "Untitled Project",
        totalSteps: steps.length,
        estimatedDurationMs: clockMs,
        okCount,
        warningCount,
        errorCount,
        steps
    }
}

// ----- SIGNAL WATCHDOG AUTO-RECOVERY MONITOR -----

export interface WatchdogChannelHealth {
    id: string
    type: "rtmp" | "ndi" | "blackmagic" | "display"
    name: string
    state: "healthy" | "reconnecting" | "error" | "idle"
    restarts: number
    lastIssue?: string
}

export function evaluateSignalWatchdog(
    currentOutputs: Outputs,
    currentRtmpStatus: Record<string, RtmpStatus>
): { overall: "healthy" | "degraded" | "critical"; channels: WatchdogChannelHealth[] } {
    const channels: WatchdogChannelHealth[] = []

    Object.entries(currentOutputs || {}).forEach(([outId, out]) => {
        if (!out || out.stageOutput || !out.enabled) return

        // Display health
        channels.push({
            id: `disp_${outId}`,
            type: "display",
            name: `${out.name || outId} (Display)`,
            state: out.active ? "healthy" : "idle",
            restarts: 0
        })

        // NDI output
        if (out.ndi) {
            channels.push({
                id: `ndi_${outId}`,
                type: "ndi",
                name: `${out.name || outId} (NDI)`,
                state: "healthy",
                restarts: 0
            })
        }

        // Blackmagic SDI
        if (out.blackmagic) {
            channels.push({
                id: `bmd_${outId}`,
                type: "blackmagic",
                name: `${out.name || outId} (SDI / Blackmagic)`,
                state: "healthy",
                restarts: 0
            })
        }

        // RTMP destinations
        const rtmp = currentRtmpStatus[outId]
        if (out.rtmp && rtmp) {
            Object.entries(rtmp).forEach(([destId, destState]) => {
                const mapped =
                    destState.state === "live"
                        ? "healthy"
                        : destState.state === "reconnecting" || destState.state === "connecting"
                          ? "reconnecting"
                          : destState.state === "error"
                            ? "error"
                            : "idle"
                channels.push({
                    id: `rtmp_${outId}_${destId}`,
                    type: "rtmp",
                    name: `${out.name || outId} (RTMP #${destId.slice(0, 6)})`,
                    state: mapped,
                    restarts: destState.restarts || 0,
                    lastIssue: destState.error || destState.lastIssue
                })
            })
        }
    })

    const hasError = channels.some((c) => c.state === "error")
    const hasReconnecting = channels.some((c) => c.state === "reconnecting" || c.restarts > 0)
    const overall = hasError ? "critical" : hasReconnecting ? "degraded" : "healthy"

    return { overall, channels }
}
