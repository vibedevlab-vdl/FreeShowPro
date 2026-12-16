import type { OutBackground, OutSlide } from "./Show"

/**
 * FreeShow Pro (ProPresenter+ Parity & Next-Gen Extensions)
 * Phase 1 Core Types: 8-Layer Architecture, Audience Looks, Broadcast PVW/PGM,
 * Volunteer Safe Mode, and Pre-Show Flight Check.
 */

export type LayerKey = "background" | "slide" | "announcement" | "props" | "overlays" | "effects" | "message" | "mask"

export interface OutMessage {
    text: string
    position?: "top" | "bottom" | "center"
    ticker?: boolean
    speed?: number // seconds per scroll loop
    color?: string
    background?: string
    fontSize?: number
    expiresAt?: number // unix ms
}

export type MaskShape = "none" | "letterbox" | "rounded" | "ellipse" | "vignette" | "custom"

export interface OutMask {
    id?: string
    name?: string
    shape: MaskShape
    insetTop?: number // percentage 0..45
    insetRight?: number // percentage 0..45
    insetBottom?: number // percentage 0..45
    insetLeft?: number // percentage 0..45
    borderRadius?: number // px
    feather?: number // px blur
    opacity?: number // 0..1
    inverted?: boolean
    clipPath?: string // custom CSS clip-path polygon/path
}

export interface MaskPreset extends OutMask {
    id: string
    name: string
}

export interface OutputLookConfig {
    layers: Record<LayerKey, boolean>
    styleId?: string
    maskId?: string
}

export interface AudienceLook {
    id: string
    name: string
    color?: string
    description?: string
    outputs: { [outputId: string]: OutputLookConfig }
}

export interface AudienceLooks {
    [id: string]: AudienceLook
}

export interface BroadcastPreviewState {
    enabled: boolean
    stagedSlide: OutSlide | null
    stagedBackground: OutBackground | null
    transitionType: "fade" | "none"
    transitionDuration: number
    tBar: number // 0..100
}

export interface VolunteerModeConfig {
    enabled: boolean
    pinHash?: string
    allowEdit?: boolean
    allowSettings?: boolean
    allowDelete?: boolean
    allowLooks?: boolean
}

export type FlightCheckSeverity = "pass" | "warning" | "critical"

export interface FlightCheckItem {
    id: string
    category: "outputs" | "looks" | "media" | "fonts" | "slides" | "readiness"
    title: string
    detail: string
    severity: FlightCheckSeverity
    fixAction?: "open_outputs" | "unlock_output" | "open_looks" | "enable_volunteer" | "clear_all"
    fixLabel?: string
}

export interface FlightCheckReport {
    timestamp: number
    score: number // 0..100
    passCount: number
    warningCount: number
    criticalCount: number
    items: FlightCheckItem[]
}

// ----- PHASE 2 & 3: AUTHORING PRO, PROJECTION MAPPING, COLOR GRADING, ART-NET DMX, FAILOVER -----

export type TextAnimationMode = "none" | "character" | "word" | "line"
export type TextAnimationEffect = "fade_up" | "fade_in" | "scale_pop" | "slide_left" | "blur_reveal" | "typewriter"

export interface TextAnimationConfig {
    mode: TextAnimationMode
    effect: TextAnimationEffect
    staggerMs: number
    durationMs: number
}

export interface QuadCorner {
    x: number // 0..100 (%)
    y: number // 0..100 (%)
}

export interface EdgeBlendConfig {
    enabled: boolean
    left: number // 0..50 (%) overlap width
    right: number // 0..50 (%)
    top: number // 0..50 (%)
    bottom: number // 0..50 (%)
    gamma: number // 0.5..4.0 (default 2.2) perceptual power-curve ramp
    blackLevel: number // 0..30 (%) black-level lift in non-overlap region for projector dark matching
}

export interface QuadWarpConfig {
    enabled: boolean
    showGrid?: boolean
    tl: QuadCorner
    tr: QuadCorner
    br: QuadCorner
    bl: QuadCorner
    edgeBlend?: EdgeBlendConfig
}

export type OutputWarpConfig = QuadWarpConfig

export type ColorGradePreset = "none" | "warm_worship" | "broadcast_rec709" | "cinematic_teal_orange" | "high_contrast_led" | "vivid_hdr" | "monochrome"

export interface OutputColorGrade {
    enabled: boolean
    preset: ColorGradePreset
    brightness: number // 0..200 (%)
    contrast: number // 0..200 (%)
    saturation: number // 0..200 (%)
    hueRotate: number // -180..180 (deg)
    sepia: number // 0..100 (%)
}

export interface DmxScene {
    id: string
    name: string
    universe: number // 0..32767
    channels: { [channel: number]: number } // 1..512 -> 0..255
    color?: string
}

export interface ArtNetConfig {
    targetIp: string // e.g. "255.255.255.255" or console IP
    port: number // default 6454
    universe: number // default 0
    listenEnabled?: boolean
}

export type FailoverRole = "off" | "primary" | "backup"

export interface FailoverConfig {
    role: FailoverRole
    port: number // default 5525
    targetHost: string // broadcast or backup IP
    heartbeatMs: number // default 500ms
    timeoutMs: number // default 2000ms
    autoTakeover: boolean
}

export interface FailoverStatus {
    role: FailoverRole
    active: boolean
    peerAlive: boolean
    lastHeartbeatAt: number
    packetsSent: number
    packetsReceived: number
    failoverTriggered: boolean
    lastSnapshot?: any
}
