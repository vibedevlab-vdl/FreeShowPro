import { get } from "svelte/store"
import { uid } from "uid"
import type { Outputs } from "../../types/Output"
import type { AudienceLook, AudienceLooks, FlightCheckItem, FlightCheckReport, LayerKey, MaskPreset, OutMask, OutMessage, OutputLookConfig, VolunteerModeConfig } from "../../types/ProFeatures"
import type { OutBackground, OutSlide } from "../../types/Show"
import {
    activeAudienceLook,
    activeProject,
    activeShow,
    audienceLooks,
    broadcastMode,
    customFonts,
    maskPresets,
    outLocked,
    outputDisplay,
    outputs,
    overlays,
    projects,
    shows,
    showsCache,
    styles,
    toastMessages,
    transitionData,
    volunteerSafeMode
} from "../stores"

function clone<T>(value: T): T {
    if (value === null || value === undefined || typeof value !== "object") return value
    return JSON.parse(JSON.stringify(value))
}

function notifyToast(msg: string) {
    toastMessages.update((messages) => [...messages, msg])
}

function getTargetOutputIds(specificOutputId = "", currentOutputs: Outputs = get(outputs)): string[] {
    if (specificOutputId && currentOutputs[specificOutputId]) return [specificOutputId]
    const activeAudience = Object.entries(currentOutputs)
        .filter(([, o]) => o && o.enabled && o.active && !o.stageOutput)
        .map(([id]) => id)
    if (activeAudience.length) return activeAudience
    return Object.entries(currentOutputs)
        .filter(([, o]) => o && o.enabled && !o.stageOutput)
        .map(([id]) => id)
}

function updateOutputLayer(type: "announcement" | "props" | "message" | "mask" | "slide" | "background", data: any, toggle = false, outputId = "") {
    const targetIds = getTargetOutputIds(outputId)
    if (!targetIds.length) return

    outputs.update((all) => {
        targetIds.forEach((id) => {
            const out = all[id]
            if (!out) return
            if (!out.out) out.out = {}

            if (type === "props") {
                const incoming: string[] = Array.isArray(data) ? data : data ? [data] : []
                if (!incoming.length) {
                    out.out.props = []
                } else if (toggle) {
                    const current = Array.isArray(out.out.props) ? [...out.out.props] : []
                    incoming.forEach((propId) => {
                        const idx = current.indexOf(propId)
                        if (idx >= 0) current.splice(idx, 1)
                        else current.push(propId)
                    })
                    out.out.props = current
                } else {
                    out.out.props = [...new Set(incoming)]
                }
                return
            }

            out.out[type] = data ? clone(data) : null
        })
        return { ...all }
    })
}

// ----- 8-LAYER ARCHITECTURE METADATA -----

export interface LayerDefinition {
    key: LayerKey
    label: string
    icon: string
    optOutToken?: string
    description: string
}

export const ALL_8_LAYERS: LayerDefinition[] = [
    { key: "mask", label: "Mask", icon: "cropping", optOutToken: "!mask", description: "Top-most output geometric/alpha mask" },
    { key: "message", label: "Messages", icon: "message", optOutToken: "!message", description: "Dynamic alerts, tickers & nursery calls" },
    { key: "effects", label: "Effects", icon: "effects", optOutToken: "!effects", description: "Visual particle/shader effects" },
    { key: "overlays", label: "Overlays", icon: "overlays", description: "Standard graphical overlays" },
    { key: "props", label: "Props", icon: "star", optOutToken: "!props", description: "Persistent pinned logos, bugs & badges" },
    { key: "announcement", label: "Announcements", icon: "info", optOutToken: "!announcement", description: "Independent secondary presentation channel" },
    { key: "slide", label: "Slide", icon: "slide", description: "Primary lyrics, scripture & teaching content" },
    { key: "background", label: "Background", icon: "image", description: "Motion loops, media & live video inputs" }
]

export const ALL_LAYER_KEYS: LayerKey[] = ["background", "slide", "announcement", "props", "overlays", "effects", "message", "mask"]

export function createDefaultLayerState(overrides: Partial<Record<LayerKey, boolean>> = {}): Record<LayerKey, boolean> {
    return {
        background: true,
        slide: true,
        announcement: true,
        props: true,
        overlays: true,
        effects: true,
        message: true,
        mask: true,
        ...overrides
    }
}

/**
 * Convert a boolean 8-layer record to FreeShow's backward-compatible style.layers array.
 * Legacy positive layers: "background", "slide", "overlays".
 * Backward-compatible opt-out tokens: "!announcement", "!props", "!effects", "!message", "!mask".
 */
export function layersRecordToArray(record: Record<LayerKey, boolean>, preserveStandaloneOff = false): string[] {
    const arr: string[] = []
    if (record.background) arr.push("background")
    else if (preserveStandaloneOff) arr.push("!standalone")

    if (record.slide) arr.push("slide")
    if (!record.announcement) arr.push("!announcement")
    if (!record.props) arr.push("!props")
    if (record.overlays) arr.push("overlays")
    if (!record.effects) arr.push("!effects")
    if (!record.message) arr.push("!message")
    if (!record.mask) arr.push("!mask")
    return arr
}

/**
 * Convert FreeShow's style.layers array into a normalized 8-layer boolean record.
 */
export function arrayToLayersRecord(layersArray?: string[]): Record<LayerKey, boolean> {
    if (!Array.isArray(layersArray)) return createDefaultLayerState()
    return {
        background: layersArray.includes("background"),
        slide: layersArray.includes("slide"),
        announcement: !layersArray.includes("!announcement"),
        props: !layersArray.includes("!props"),
        overlays: layersArray.includes("overlays"),
        effects: !layersArray.includes("!effects"),
        message: !layersArray.includes("!message"),
        mask: !layersArray.includes("!mask")
    }
}

// ----- DEFAULT MASK PRESETS -----

export function getDefaultMaskPresets(): Record<string, MaskPreset> {
    return {
        letterbox_cinema: {
            id: "letterbox_cinema",
            name: "Cinema Letterbox (2.39:1)",
            shape: "letterbox",
            insetTop: 12,
            insetBottom: 12,
            insetLeft: 0,
            insetRight: 0,
            opacity: 1,
            feather: 0,
            inverted: false
        },
        rounded_frame: {
            id: "rounded_frame",
            name: "Rounded Stage Frame",
            shape: "rounded",
            insetTop: 4,
            insetRight: 4,
            insetBottom: 4,
            insetLeft: 4,
            borderRadius: 48,
            opacity: 1,
            feather: 2,
            inverted: false
        },
        soft_vignette: {
            id: "soft_vignette",
            name: "Broadcast Soft Vignette",
            shape: "vignette",
            opacity: 0.72,
            feather: 35,
            inverted: false
        },
        ellipse_spotlight: {
            id: "ellipse_spotlight",
            name: "Oval Spotlight",
            shape: "ellipse",
            insetTop: 8,
            insetRight: 10,
            insetBottom: 8,
            insetLeft: 10,
            opacity: 0.92,
            feather: 18,
            inverted: false
        },
        led_arch: {
            id: "led_arch",
            name: "LED Arch Cutout (Custom)",
            shape: "custom",
            clipPath: "polygon(0% 100%, 0% 15%, 10% 0%, 90% 0%, 100% 15%, 100% 100%)",
            opacity: 1,
            feather: 0,
            inverted: false
        }
    }
}

export function ensureMaskPresets(): Record<string, MaskPreset> {
    const existing = get(maskPresets)
    if (existing && Object.keys(existing).length > 0) return existing
    const defaults = getDefaultMaskPresets()
    maskPresets.set(defaults)
    return defaults
}

// ----- AUDIENCE LOOKS -----

export function buildStarterAudienceLooks(currentOutputs: Outputs = get(outputs)): AudienceLooks {
    const outputIds = Object.keys(currentOutputs).filter((id) => !currentOutputs[id]?.stageOutput)
    const fallbackIds = outputIds.length ? outputIds : ["default"]

    const makeOutputsConfig = (layers: Record<LayerKey, boolean>): { [id: string]: OutputLookConfig } => {
        const map: { [id: string]: OutputLookConfig } = {}
        fallbackIds.forEach((id) => {
            map[id] = { layers: { ...layers }, styleId: currentOutputs[id]?.style || "" }
        })
        return map
    }

    const livestreamOutputs: { [id: string]: OutputLookConfig } = {}
    fallbackIds.forEach((id, index) => {
        // First screen = full sanctuary, secondary screens = lower-third/clean text
        const isSecondary = index > 0
        livestreamOutputs[id] = {
            layers: createDefaultLayerState(isSecondary ? { background: false, announcement: false } : {}),
            styleId: currentOutputs[id]?.style || ""
        }
    })

    return {
        look_main_service: {
            id: "look_main_service",
            name: "Main Service (All 8 Layers)",
            color: "#3b82f6",
            description: "Full-screen sanctuary look with all 8 broadcast layers enabled.",
            outputs: makeOutputsConfig(createDefaultLayerState())
        },
        look_livestream_lt: {
            id: "look_livestream_lt",
            name: "Livestream Lower-Third",
            color: "#10b981",
            description: "Primary screen full; secondary outputs strip background for clean broadcast key/fill.",
            outputs: livestreamOutputs
        },
        look_announcements: {
            id: "look_announcements",
            name: "Announcement Loop",
            color: "#f59e0b",
            description: "Displays Announcement Channel + Background + Props while hiding main slide layer.",
            outputs: makeOutputsConfig(createDefaultLayerState({ slide: false, announcement: true }))
        },
        look_clean_camera: {
            id: "look_clean_camera",
            name: "Clean Background / Camera",
            color: "#8b5cf6",
            description: "Shows only Background, Props & Mask (hides slides, announcements & overlays).",
            outputs: makeOutputsConfig(createDefaultLayerState({ slide: false, announcement: false, overlays: false, effects: false }))
        }
    }
}

export function ensureAudienceLooks(): AudienceLooks {
    const existing = get(audienceLooks)
    if (existing && Object.keys(existing).length > 0) return existing
    const starters = buildStarterAudienceLooks()
    audienceLooks.set(starters)
    if (!get(activeAudienceLook)) activeAudienceLook.set("look_main_service")
    return starters
}

/**
 * Atomically apply an Audience Look across all outputs:
 * - Updates or creates per-look style layer overrides cleanly
 * - Applies mask presets if specified in the Look
 * - Tracks activeAudienceLook store
 */
export function applyAudienceLook(lookId: string): boolean {
    const allLooks = get(audienceLooks)
    const look = allLooks[lookId]
    if (!look) return false

    const currentOutputs = clone(get(outputs))
    const currentStyles = clone(get(styles))
    const presets = ensureMaskPresets()

    Object.entries(look.outputs || {}).forEach(([outputId, config]) => {
        const out = currentOutputs[outputId]
        if (!out) return

        const baseStyleId = config.styleId || out.style || "default"
        const lookStyleId = `look_${lookId}_${outputId}`
        const baseStyle = currentStyles[baseStyleId] || currentStyles[out.style || ""] || { name: out.name || "Look Style" }

        const preserveStandaloneOff = Array.isArray(baseStyle.layers) && baseStyle.layers.includes("!standalone")
        currentStyles[lookStyleId] = {
            ...clone(baseStyle),
            name: `${look.name} (${out.name || outputId})`,
            layers: layersRecordToArray(config.layers, preserveStandaloneOff)
        }

        out.style = lookStyleId

        if (!out.out) out.out = {}
        if (config.maskId && presets[config.maskId]) {
            out.out.mask = clone(presets[config.maskId])
        } else if (config.maskId === "") {
            out.out.mask = null
        }
    })

    styles.set(currentStyles)
    outputs.set(currentOutputs)
    activeAudienceLook.set(lookId)
    notifyToast(`Look applied: ${look.name}`)
    return true
}

export function createAudienceLook(name: string, color = "#3b82f6", description = ""): AudienceLook {
    const id = "look_" + uid(6)
    const currentOutputs = get(outputs)
    const currentStyles = get(styles)
    const outputConfigs: { [id: string]: OutputLookConfig } = {}

    Object.entries(currentOutputs).forEach(([outId, out]) => {
        if (out.stageOutput) return
        const style = currentStyles[out.style || ""]
        outputConfigs[outId] = {
            layers: arrayToLayersRecord(style?.layers),
            styleId: out.style || "",
            maskId: out.out?.mask?.id || ""
        }
    })

    const newLook: AudienceLook = {
        id,
        name: name.trim() || "New Look",
        color,
        description,
        outputs: outputConfigs
    }

    audienceLooks.update((all) => ({ ...all, [id]: newLook }))
    return newLook
}

export function deleteAudienceLook(lookId: string) {
    audienceLooks.update((all) => {
        const next = { ...all }
        delete next[lookId]
        return next
    })
    if (get(activeAudienceLook) === lookId) activeAudienceLook.set("")
}

// ----- LAYER 3 (ANNOUNCEMENT), LAYER 4 (PROPS), LAYER 7 (MESSAGES), LAYER 8 (MASKS) -----

let liveMessageExpireTimer: ReturnType<typeof setTimeout> | null = null

export function setLiveMessage(message: OutMessage | null, outputId = "") {
    if (liveMessageExpireTimer) {
        clearTimeout(liveMessageExpireTimer)
        liveMessageExpireTimer = null
    }

    if (!message || !message.text?.trim()) {
        updateOutputLayer("message", null, false, outputId)
        return
    }

    const payload: OutMessage = {
        position: "bottom",
        ticker: false,
        speed: 14,
        color: "#ffffff",
        background: "rgba(15, 23, 42, 0.92)",
        fontSize: 44,
        ...message
    }

    updateOutputLayer("message", payload, false, outputId)

    if (payload.expiresAt && payload.expiresAt > Date.now()) {
        const remaining = payload.expiresAt - Date.now()
        liveMessageExpireTimer = setTimeout(() => {
            updateOutputLayer("message", null, false, outputId)
            liveMessageExpireTimer = null
        }, remaining)
    }
}

export function clearLiveMessage(outputId = "") {
    setLiveMessage(null, outputId)
}

export function toggleProp(overlayId: string, outputId = "") {
    if (!overlayId) return
    updateOutputLayer("props", [overlayId], true, outputId)
}

export function clearProps(outputId = "") {
    updateOutputLayer("props", [], false, outputId)
}

export function setOutputMask(mask: OutMask | null, outputId = "") {
    if (!mask || mask.shape === "none") {
        updateOutputLayer("mask", null, false, outputId)
        return
    }
    updateOutputLayer("mask", clone(mask), false, outputId)
}

export function clearOutputMask(outputId = "") {
    updateOutputLayer("mask", null, false, outputId)
}

export function setAnnouncementSlide(slide: OutSlide | null, outputId = "") {
    updateOutputLayer("announcement", slide ? clone(slide) : null, false, outputId)
}

export function clearAnnouncementSlide(outputId = "") {
    updateOutputLayer("announcement", null, false, outputId)
}

// ----- BROADCAST PREVIEW / PROGRAM (PVW / PGM) SWITCHER -----

export function toggleBroadcastMode(enabled?: boolean) {
    broadcastMode.update((state) => ({
        ...state,
        enabled: typeof enabled === "boolean" ? enabled : !state.enabled
    }))
}

export function stagePreviewSlide(slide: OutSlide | null) {
    broadcastMode.update((state) => ({
        ...state,
        stagedSlide: slide ? clone(slide) : null
    }))
}

export function stagePreviewBackground(bg: OutBackground | null) {
    broadcastMode.update((state) => ({
        ...state,
        stagedBackground: bg ? clone(bg) : null
    }))
}

export function clearStagedPreview() {
    broadcastMode.update((state) => ({
        ...state,
        stagedSlide: null,
        stagedBackground: null,
        tBar: 0
    }))
}

/**
 * Push staged PVW content to live PGM output.
 * Supports "cut" (0ms instant transition) and "auto" (configured dissolve/transition duration).
 */
export function takePreviewToProgram(mode: "cut" | "auto" = "auto"): boolean {
    if (get(outLocked)) {
        notifyToast("Output is locked!")
        return false
    }

    const state = get(broadcastMode)
    if (!state.stagedSlide && !state.stagedBackground) return false

    const prevTransition = clone(get(transitionData))
    const shouldOverrideCut = mode === "cut"

    if (shouldOverrideCut) {
        transitionData.set({
            text: { type: "none", duration: 0, easing: "linear" },
            media: { type: "none", duration: 0, easing: "linear" }
        })
    } else if (state.transitionDuration >= 0) {
        transitionData.update((t) => ({
            text: { ...t.text, type: state.transitionType, duration: state.transitionDuration },
            media: { ...t.media, type: state.transitionType, duration: state.transitionDuration }
        }))
    }

    // Temporarily bypass PVW intercept while pushing to PGM
    broadcastMode.update((s) => ({ ...s, enabled: false }))
    try {
        if (state.stagedBackground) {
            updateOutputLayer("background", clone(state.stagedBackground))
        }
        if (state.stagedSlide) {
            updateOutputLayer("slide", clone(state.stagedSlide))
        }
    } finally {
        broadcastMode.update((s) => ({
            ...s,
            enabled: true,
            stagedSlide: null,
            stagedBackground: null,
            tBar: 0
        }))

        if (shouldOverrideCut) {
            setTimeout(() => transitionData.set(prevTransition), 60)
        }
    }

    return true
}

// ----- VOLUNTEER SAFE MODE -----

export function hashVolunteerPin(pin: string): string {
    // Lightweight deterministic non-empty hash for local UI lock (not cryptographic auth)
    const normalized = pin.trim()
    if (!normalized) return ""
    let h = 2166136261
    for (let i = 0; i < normalized.length; i++) {
        h ^= normalized.charCodeAt(i)
        h = Math.imul(h, 16777619)
    }
    return "pin_" + (h >>> 0).toString(16)
}

export function enableVolunteerSafeMode(options: { pin?: string; allowEdit?: boolean; allowSettings?: boolean; allowDelete?: boolean; allowLooks?: boolean } = {}) {
    const pinHash = options.pin ? hashVolunteerPin(options.pin) : get(volunteerSafeMode).pinHash || ""
    volunteerSafeMode.set({
        enabled: true,
        pinHash,
        allowEdit: !!options.allowEdit,
        allowSettings: !!options.allowSettings,
        allowDelete: !!options.allowDelete,
        allowLooks: options.allowLooks ?? true
    })
    notifyToast("Volunteer Safe Mode enabled")
}

export function disableVolunteerSafeMode(pin = ""): { success: boolean; error?: string } {
    const config = get(volunteerSafeMode)
    if (config.pinHash && hashVolunteerPin(pin) !== config.pinHash) {
        return { success: false, error: "Incorrect PIN" }
    }
    volunteerSafeMode.update((c) => ({ ...c, enabled: false }))
    notifyToast("Volunteer Safe Mode disabled")
    return { success: true }
}

export function isVolunteerRestricted(action: "edit" | "settings" | "delete" | "looks", config: VolunteerModeConfig = get(volunteerSafeMode)): boolean {
    if (!config?.enabled) return false
    if (action === "edit") return !config.allowEdit
    if (action === "settings") return !config.allowSettings
    if (action === "delete") return !config.allowDelete
    if (action === "looks") return !config.allowLooks
    return false
}

// ----- PRE-SHOW FLIGHT CHECK ENGINE -----

export function runPreShowFlightCheck(): FlightCheckReport {
    const items: FlightCheckItem[] = []
    const currentOutputs = get(outputs)
    const currentStyles = get(styles)
    const currentProjects = get(projects)
    const currentActiveProjectId = get(activeProject)
    const currentShows = get(shows)
    const currentShowsCache = get(showsCache)
    const currentCustomFonts = get(customFonts)
    const currentLookId = get(activeAudienceLook)
    const allLooks = get(audienceLooks)

    // 1. OUTPUTS CHECK
    const audienceOutputs = Object.entries(currentOutputs).filter(([, o]) => o && !o.stageOutput)
    const enabledOutputs = audienceOutputs.filter(([, o]) => o.enabled)

    if (enabledOutputs.length === 0) {
        items.push({
            id: "outputs_none",
            category: "outputs",
            title: "No Enabled Audience Outputs",
            detail: "At least one audience output should be enabled before going live.",
            severity: "critical",
            fixAction: "open_outputs",
            fixLabel: "Open Output Settings"
        })
    } else {
        const physicalVisible = enabledOutputs.filter(([, o]) => !o.invisible)
        items.push({
            id: "outputs_ok",
            category: "outputs",
            title: `${enabledOutputs.length} Audience Output(s) Ready`,
            detail: `${physicalVisible.length} visible display output(s) configured.`,
            severity: "pass"
        })

        // Check duplicate bounds overlap on visible outputs
        const seenBounds = new Set<string>()
        let hasOverlap = false
        physicalVisible.forEach(([, o]) => {
            if (!o.bounds) return
            const key = `${o.bounds.x},${o.bounds.y},${o.bounds.width},${o.bounds.height}`
            if (seenBounds.has(key)) hasOverlap = true
            seenBounds.add(key)
        })
        if (hasOverlap) {
            items.push({
                id: "outputs_overlap",
                category: "outputs",
                title: "Overlapping Output Bounds Detected",
                detail: "Two or more visible outputs share identical screen coordinates and dimensions.",
                severity: "warning",
                fixAction: "open_outputs",
                fixLabel: "Review Screen Bounds"
            })
        }
    }

    // 2. AUDIENCE LOOK & LAYER INTEGRITY
    const activeOutputIds = getTargetOutputIds("", currentOutputs)
    const primaryOut = currentOutputs[activeOutputIds[0] || ""]
    const primaryStyle = primaryOut ? currentStyles[primaryOut.style || ""] : null
    const primaryLayers = arrayToLayersRecord(primaryStyle?.layers)

    if (primaryOut && !primaryLayers.slide) {
        items.push({
            id: "look_slide_hidden",
            category: "looks",
            title: "Slide Layer Disabled on Primary Output",
            detail: `Primary output "${primaryOut.name}" currently has its Slide layer turned OFF${currentLookId && allLooks[currentLookId] ? ` (Look: ${allLooks[currentLookId].name})` : ""}.`,
            severity: "warning",
            fixAction: "open_looks",
            fixLabel: "Open Audience Looks"
        })
    } else {
        items.push({
            id: "look_ok",
            category: "looks",
            title: "Layer Routing Verified",
            detail: currentLookId && allLooks[currentLookId] ? `Active Look: "${allLooks[currentLookId].name}"` : "Primary output Slide layer is active.",
            severity: "pass"
        })
    }

    // 3. ACTIVE PROJECT, SLIDES & MEDIA SCAN
    const project = currentActiveProjectId ? currentProjects[currentActiveProjectId] : null
    if (!project || !project.shows?.length) {
        items.push({
            id: "project_empty",
            category: "slides",
            title: "No Active Project Playlist Selected",
            detail: "Select or populate a project playlist to validate shows, media, and fonts.",
            severity: "warning"
        })
    } else {
        let missingShowCount = 0
        let emptySlideShowCount = 0
        let missingMediaCount = 0
        const referencedFonts = new Set<string>()

        project.shows.forEach((item) => {
            if (!item || (item.type && item.type !== "show")) {
                if ((item?.type === "video" || item?.type === "image" || item?.type === "audio") && !item.id?.trim()) {
                    missingMediaCount++
                }
                return
            }

            const showMeta = currentShows[item.id]
            const showData = currentShowsCache[item.id]
            if (!showMeta && !showData) {
                missingShowCount++
                return
            }

            if (showData) {
                const slideValues = Object.values(showData.slides || {})
                if (slideValues.length === 0) {
                    emptySlideShowCount++
                }

                // Scan font-family declarations in slide items
                slideValues.forEach((slide) => {
                    ;(slide.items || []).forEach((el) => {
                        ;(el.lines || []).forEach((line) => {
                            ;(line.text || []).forEach((chunk) => {
                                const match = /font-family\s*:\s*([^;]+)/i.exec(chunk.style || "")
                                if (match?.[1]) {
                                    const fontName = match[1].replace(/['"]/g, "").split(",")[0].trim()
                                    if (fontName) referencedFonts.add(fontName)
                                }
                            })
                        })
                    })
                })

                // Check media references in show media map
                Object.values(showData.media || {}).forEach((m: any) => {
                    if (m && !m.path && !m.id) missingMediaCount++
                })
            }
        })

        if (missingShowCount > 0) {
            items.push({
                id: "shows_missing",
                category: "slides",
                title: `${missingShowCount} Missing Show Reference(s)`,
                detail: `Project "${project.name}" references show(s) that could not be found in the library.`,
                severity: "critical"
            })
        } else if (emptySlideShowCount > 0) {
            items.push({
                id: "shows_empty",
                category: "slides",
                title: `${emptySlideShowCount} Empty Show(s) in Playlist`,
                detail: `Project "${project.name}" contains show(s) with 0 slides.`,
                severity: "warning"
            })
        } else {
            items.push({
                id: "shows_ok",
                category: "slides",
                title: `Playlist "${project.name}" Validated`,
                detail: `${project.shows.length} item(s) checked with valid structure.`,
                severity: "pass"
            })
        }

        if (missingMediaCount > 0) {
            items.push({
                id: "media_missing",
                category: "media",
                title: `${missingMediaCount} Unlinked Media Reference(s)`,
                detail: "One or more media entries in the active playlist have empty or unresolved file paths.",
                severity: "warning"
            })
        } else {
            items.push({
                id: "media_ok",
                category: "media",
                title: "Media Links Healthy",
                detail: "No broken or empty media entries detected in active playlist.",
                severity: "pass"
            })
        }

        // 4. FONTS CHECK
        const knownSafeFonts = new Set(["cmgsans", "arial", "helvetica", "verdana", "georgia", "times new roman", "sans-serif", "serif", "monospace", "system-ui", "inter", "roboto"])
        const loadedCustomFontNames = new Set((currentCustomFonts || []).map((f) => (f.name || "").toLowerCase()))
        const unverifiedFonts = [...referencedFonts].filter((f) => !knownSafeFonts.has(f.toLowerCase()) && !loadedCustomFontNames.has(f.toLowerCase()))

        if (unverifiedFonts.length > 0) {
            items.push({
                id: "fonts_unverified",
                category: "fonts",
                title: `${unverifiedFonts.length} Custom Font(s) To Verify`,
                detail: `Ensure installed on this system: ${unverifiedFonts.slice(0, 4).join(", ")}${unverifiedFonts.length > 4 ? "…" : ""}`,
                severity: "warning"
            })
        } else {
            items.push({
                id: "fonts_ok",
                category: "fonts",
                title: "Typography Verified",
                detail: referencedFonts.size ? `All ${referencedFonts.size} referenced font(s) are standard or loaded custom fonts.` : "Using default system/bundled typography.",
                severity: "pass"
            })
        }
    }

    // 5. LIVE READINESS CHECKS
    if (get(outLocked)) {
        items.push({
            id: "output_locked",
            category: "readiness",
            title: "Output Is Currently Locked",
            detail: "Live slide and clear triggers are blocked until Output Lock is released.",
            severity: "warning",
            fixAction: "unlock_output",
            fixLabel: "Unlock Output"
        })
    } else {
        items.push({
            id: "output_unlocked",
            category: "readiness",
            title: "Output Controls Unlocked",
            detail: get(outputDisplay) ? "Output windows are LIVE." : "Output windows ready to launch.",
            severity: "pass"
        })
    }

    if (!get(volunteerSafeMode).enabled) {
        items.push({
            id: "volunteer_mode_off",
            category: "readiness",
            title: "Volunteer Safe Mode Off",
            detail: "Optional: enable Volunteer Safe Mode to protect settings & layouts during live operation.",
            severity: "pass",
            fixAction: "enable_volunteer",
            fixLabel: "Enable Safe Mode"
        })
    } else {
        items.push({
            id: "volunteer_mode_on",
            category: "readiness",
            title: "Volunteer Safe Mode Active",
            detail: "Settings and destructive edits are safely locked for live operation.",
            severity: "pass"
        })
    }

    const passCount = items.filter((i) => i.severity === "pass").length
    const warningCount = items.filter((i) => i.severity === "warning").length
    const criticalCount = items.filter((i) => i.severity === "critical").length

    const rawScore = 100 - criticalCount * 30 - warningCount * 10
    const score = Math.max(0, Math.min(100, rawScore))

    return {
        timestamp: Date.now(),
        score,
        passCount,
        warningCount,
        criticalCount,
        items
    }
}

export function getActiveShowAsAnnouncementSlide(): OutSlide | null {
    const show = get(activeShow)
    if (!show?.id || (show.type && show.type !== "show")) return null
    const cached = get(showsCache)[show.id]
    if (!cached) return null
    return {
        id: show.id,
        layout: cached.settings?.activeLayout || Object.keys(cached.layouts || {})[0] || "",
        index: 0,
        line: 0
    }
}

export function getAvailablePropsList(): { id: string; name: string; color?: string }[] {
    return Object.entries(get(overlays) || {}).map(([id, ov]) => ({
        id,
        name: ov.name || id,
        color: ov.color
    }))
}
