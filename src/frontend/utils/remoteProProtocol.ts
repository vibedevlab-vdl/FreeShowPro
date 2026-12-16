export type RemoteProMessagePosition = "top" | "bottom" | "center"

export interface RemoteProLookSummary {
    id: string
    name: string
    color?: string
    description?: string
}

export interface RemoteProDmxSceneSummary {
    id: string
    name: string
    universe: number
    color?: string
}

export interface RemoteProLiveMessage {
    text: string
    position: RemoteProMessagePosition
    ticker: boolean
}

export interface RemoteProState {
    broadcastMode: {
        enabled: boolean
        hasStaged: boolean
        transitionType: string
        transitionDuration: number
    }
    audienceLooks: RemoteProLookSummary[]
    activeAudienceLook: string
    liveMessage: RemoteProLiveMessage | null
    activePropsCount: number
    hasActiveMask: boolean
    hasActiveAnnouncement: boolean
    dmxScenes: RemoteProDmxSceneSummary[]
}

export const DEFAULT_REMOTE_PRO_STATE: RemoteProState = {
    broadcastMode: {
        enabled: false,
        hasStaged: false,
        transitionType: "fade",
        transitionDuration: 500
    },
    audienceLooks: [],
    activeAudienceLook: "",
    liveMessage: null,
    activePropsCount: 0,
    hasActiveMask: false,
    hasActiveAnnouncement: false,
    dmxScenes: []
}

export type RemoteProActionName =
    | "toggle_broadcast_mode"
    | "broadcast_take_cut"
    | "broadcast_take_auto"
    | "apply_audience_look"
    | "set_live_message"
    | "clear_live_message"
    | "clear_props"
    | "clear_output_mask"
    | "clear_announcement"
    | "clear_all"
    | "send_dmx_scene"

export type ParsedRemoteProAction =
    | { action: "toggle_broadcast_mode"; enabled?: boolean }
    | { action: "broadcast_take_cut" }
    | { action: "broadcast_take_auto" }
    | { action: "apply_audience_look"; id: string }
    | { action: "set_live_message"; text: string; position: RemoteProMessagePosition; ticker: boolean }
    | { action: "clear_live_message" }
    | { action: "clear_props" }
    | { action: "clear_output_mask" }
    | { action: "clear_announcement" }
    | { action: "clear_all" }
    | { action: "send_dmx_scene"; id: string }

/**
 * Guard used by desktop store subscribers so zero serialization or IPC occurs
 * while no RemoteShowPro client is connected.
 */
export function shouldPushProStateToRemote(remoteConnections: Record<string, unknown> | null | undefined): boolean {
    if (!remoteConnections || typeof remoteConnections !== "object") return false
    return Object.keys(remoteConnections).length > 0
}

export function normalizeMessagePosition(position: unknown): RemoteProMessagePosition {
    if (position === "top" || position === "center" || position === "bottom") return position
    return "bottom"
}

export interface RemoteProStateInput {
    broadcastMode?: {
        enabled?: boolean
        stagedSlide?: unknown
        stagedBackground?: unknown
        transitionType?: string
        transitionDuration?: number
    } | null
    audienceLooks?: Record<string, { id?: string; name?: string; color?: string; description?: string }> | null
    activeAudienceLook?: string | null
    outputs?: Record<string, any> | null
    dmxScenes?: Record<string, { id?: string; name?: string; universe?: number; color?: string }> | null
}

/**
 * Builds a compact, mobile-safe snapshot of FreeShowPro broadcast & layer state
 * for RemoteShowPro clients.
 */
export function buildRemoteProState(input: RemoteProStateInput): RemoteProState {
    const bm = input.broadcastMode || {}
    const audienceLooks: RemoteProLookSummary[] = Object.entries(input.audienceLooks || {})
        .filter(([, look]) => !!look && typeof look === "object")
        .map(([id, look]) => ({
            id: look.id || id,
            name: look.name || id,
            color: look.color,
            description: look.description
        }))
        .sort((a, b) => a.name.localeCompare(b.name))

    const dmxScenes: RemoteProDmxSceneSummary[] = Object.entries(input.dmxScenes || {})
        .filter(([, scene]) => !!scene && typeof scene === "object")
        .map(([id, scene]) => ({
            id: scene.id || id,
            name: scene.name || id,
            universe: typeof scene.universe === "number" ? scene.universe : 0,
            color: scene.color
        }))
        .sort((a, b) => a.name.localeCompare(b.name))

    const outputValues = Object.values(input.outputs || {}).filter((o) => o && typeof o === "object" && !o.stageOutput)
    const activeOutputs = outputValues.filter((o) => o.enabled && o.active)
    const targetOutputs = activeOutputs.length ? activeOutputs : outputValues.filter((o) => o.enabled)
    const primaryOut = targetOutputs[0]?.out || outputValues[0]?.out || {}

    const rawMessage = primaryOut?.message
    const liveMessage: RemoteProLiveMessage | null =
        rawMessage && typeof rawMessage.text === "string" && rawMessage.text.trim().length > 0
            ? {
                  text: rawMessage.text,
                  position: normalizeMessagePosition(rawMessage.position),
                  ticker: !!rawMessage.ticker
              }
            : null

    const activePropsCount = Array.isArray(primaryOut?.props) ? primaryOut.props.filter(Boolean).length : 0
    const hasActiveMask = !!(primaryOut?.mask && primaryOut.mask.shape && primaryOut.mask.shape !== "none")
    const hasActiveAnnouncement = !!primaryOut?.announcement

    return {
        broadcastMode: {
            enabled: !!bm.enabled,
            hasStaged: !!(bm.stagedSlide || bm.stagedBackground),
            transitionType: typeof bm.transitionType === "string" && bm.transitionType ? bm.transitionType : "fade",
            transitionDuration: typeof bm.transitionDuration === "number" && Number.isFinite(bm.transitionDuration) ? bm.transitionDuration : 500
        },
        audienceLooks,
        activeAudienceLook: typeof input.activeAudienceLook === "string" ? input.activeAudienceLook : "",
        liveMessage,
        activePropsCount,
        hasActiveMask,
        hasActiveAnnouncement,
        dmxScenes
    }
}

/**
 * Validates and normalizes a RemoteShowPro `PRO_ACTION` request payload.
 * Returns null if the action or payload is malformed.
 */
export function parseRemoteProAction(action: unknown, payload?: any): ParsedRemoteProAction | null {
    if (typeof action !== "string") return null

    switch (action) {
        case "toggle_broadcast_mode":
            return typeof payload?.enabled === "boolean" ? { action, enabled: payload.enabled } : { action }
        case "broadcast_take_cut":
            return { action }
        case "broadcast_take_auto":
            return { action }
        case "apply_audience_look": {
            const id = typeof payload?.id === "string" ? payload.id.trim() : ""
            return id ? { action, id } : null
        }
        case "set_live_message": {
            const rawText = typeof payload?.text === "string" ? payload.text.trim() : ""
            if (!rawText) return null
            return {
                action,
                text: rawText.slice(0, 500),
                position: normalizeMessagePosition(payload?.position),
                ticker: !!payload?.ticker
            }
        }
        case "clear_live_message":
            return { action }
        case "clear_props":
            return { action }
        case "clear_output_mask":
            return { action }
        case "clear_announcement":
            return { action }
        case "clear_all":
            return { action }
        case "send_dmx_scene": {
            const id = typeof payload?.id === "string" ? payload.id.trim() : ""
            return id ? { action, id } : null
        }
        default:
            return null
    }
}
