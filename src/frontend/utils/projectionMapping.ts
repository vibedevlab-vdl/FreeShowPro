import type { ColorGradePreset, EdgeBlendConfig, OutputColorGrade, QuadCorner, QuadWarpConfig } from "../../types/ProFeatures"

/**
 * Exact 2D Projective Homography Solver for 4-Corner Quad Projection Mapping.
 * Maps unit square (0,0)-(1,0)-(1,1)-(0,1) onto arbitrary 4 destination corners (0..100%)
 * and produces a GPU-accelerated CSS `matrix3d(...)` string!
 */

export const DEFAULT_QUAD_WARP: QuadWarpConfig = {
    enabled: false,
    showGrid: false,
    tl: { x: 0, y: 0 },
    tr: { x: 100, y: 0 },
    br: { x: 100, y: 100 },
    bl: { x: 0, y: 100 }
}

export const DEFAULT_EDGE_BLEND: EdgeBlendConfig = {
    enabled: false,
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    gamma: 2.2,
    blackLevel: 0
}

export type EdgeBlendPresetKey = "left_projector" | "center_projector" | "right_projector" | "reset"

export const EDGE_BLEND_PRESETS: Record<EdgeBlendPresetKey, { name: string; config: EdgeBlendConfig }> = {
    left_projector: {
        name: "Left Projector (Right Blend 15%)",
        config: { enabled: true, left: 0, right: 15, top: 0, bottom: 0, gamma: 2.2, blackLevel: 0 }
    },
    center_projector: {
        name: "Center Projector (L+R 15%)",
        config: { enabled: true, left: 15, right: 15, top: 0, bottom: 0, gamma: 2.2, blackLevel: 0 }
    },
    right_projector: {
        name: "Right Projector (Left Blend 15%)",
        config: { enabled: true, left: 15, right: 0, top: 0, bottom: 0, gamma: 2.2, blackLevel: 0 }
    },
    reset: {
        name: "Reset",
        config: { ...DEFAULT_EDGE_BLEND }
    }
}

export const DEFAULT_COLOR_GRADE: OutputColorGrade = {
    enabled: false,
    preset: "none",
    brightness: 100,
    contrast: 100,
    saturation: 100,
    hueRotate: 0,
    sepia: 0
}

export const COLOR_GRADE_PRESETS: Record<ColorGradePreset, { name: string; brightness: number; contrast: number; saturation: number; hueRotate: number; sepia: number }> = {
    none: { name: "Neutral (Pass-Through)", brightness: 100, contrast: 100, saturation: 100, hueRotate: 0, sepia: 0 },
    warm_worship: { name: "Warm Worship LUT", brightness: 102, contrast: 108, saturation: 112, hueRotate: -4, sepia: 14 },
    broadcast_rec709: { name: "Broadcast Rec.709 Clean", brightness: 100, contrast: 106, saturation: 104, hueRotate: 0, sepia: 0 },
    cinematic_teal_orange: { name: "Cinematic Teal & Amber", brightness: 98, contrast: 118, saturation: 116, hueRotate: -6, sepia: 10 },
    high_contrast_led: { name: "High-Contrast LED Wall", brightness: 105, contrast: 124, saturation: 118, hueRotate: 0, sepia: 0 },
    vivid_hdr: { name: "Vivid HDR Punch", brightness: 106, contrast: 115, saturation: 130, hueRotate: 0, sepia: 0 },
    monochrome: { name: "Studio Monochrome", brightness: 102, contrast: 116, saturation: 0, hueRotate: 0, sepia: 0 }
}

/**
 * Solve an 8x8 linear system Ax = b using Gaussian elimination with partial pivoting.
 */
function solveLinear8(A: number[][], b: number[]): number[] | null {
    const n = 8
    const M = A.map((row, i) => [...row, b[i]])

    for (let col = 0; col < n; col++) {
        // Find pivot
        let maxRow = col
        let maxVal = Math.abs(M[col][col])
        for (let row = col + 1; row < n; row++) {
            const val = Math.abs(M[row][col])
            if (val > maxVal) {
                maxVal = val
                maxRow = row
            }
        }
        if (maxVal < 1e-10) return null

        if (maxRow !== col) {
            const tmp = M[col]
            M[col] = M[maxRow]
            M[maxRow] = tmp
        }

        const pivot = M[col][col]
        for (let j = col; j <= n; j++) M[col][j] /= pivot

        for (let row = 0; row < n; row++) {
            if (row === col) continue
            const factor = M[row][col]
            for (let j = col; j <= n; j++) {
                M[row][j] -= factor * M[col][j]
            }
        }
    }

    return M.map((row) => row[n])
}

/**
 * Compute CSS `matrix3d(...)` for a container of given width & height (px)
 * warped to 4 normalized percentage corners (0..100).
 */
export function computeQuadMatrix3d(warp: QuadWarpConfig | null | undefined, width: number, height: number): string {
    if (!warp || !warp.enabled || width <= 0 || height <= 0) return ""

    const isIdentity =
        Math.abs(warp.tl.x) < 0.01 &&
        Math.abs(warp.tl.y) < 0.01 &&
        Math.abs(warp.tr.x - 100) < 0.01 &&
        Math.abs(warp.tr.y) < 0.01 &&
        Math.abs(warp.br.x - 100) < 0.01 &&
        Math.abs(warp.br.y - 100) < 0.01 &&
        Math.abs(warp.bl.x) < 0.01 &&
        Math.abs(warp.bl.y - 100) < 0.01

    if (isIdentity) return ""

    const src: QuadCorner[] = [
        { x: 0, y: 0 },
        { x: width, y: 0 },
        { x: width, y: height },
        { x: 0, y: height }
    ]
    const dst: QuadCorner[] = [
        { x: (warp.tl.x / 100) * width, y: (warp.tl.y / 100) * height },
        { x: (warp.tr.x / 100) * width, y: (warp.tr.y / 100) * height },
        { x: (warp.br.x / 100) * width, y: (warp.br.y / 100) * height },
        { x: (warp.bl.x / 100) * width, y: (warp.bl.y / 100) * height }
    ]

    const A: number[][] = []
    const b: number[] = []
    for (let i = 0; i < 4; i++) {
        const { x, y } = src[i]
        const { x: u, y: v } = dst[i]
        A.push([x, y, 1, 0, 0, 0, -u * x, -u * y])
        b.push(u)
        A.push([0, 0, 0, x, y, 1, -v * x, -v * y])
        b.push(v)
    }

    const h = solveLinear8(A, b)
    if (!h) return ""

    // 3x3 homography H embedded into column-major 4x4 CSS matrix3d
    // [ h0 h1 0 h2 ]
    // [ h3 h4 0 h5 ]
    // [  0  0 1  0 ]
    // [ h6 h7 0  1 ]
    const m = [
        h[0], h[3], 0, h[6],
        h[1], h[4], 0, h[7],
        0,    0,    1, 0,
        h[2], h[5], 0, 1
    ].map((v) => (Math.abs(v) < 1e-12 ? 0 : Number(v.toFixed(8))))

    return `matrix3d(${m.join(",")})`
}

/**
 * Compile non-destructive Output Color Grade + LUT preset into a GPU CSS filter string.
 */
export function buildColorGradeFilter(grade?: OutputColorGrade | null): string {
    if (!grade || !grade.enabled) return ""

    const parts: string[] = []
    if (grade.brightness !== undefined && grade.brightness !== 100) parts.push(`brightness(${grade.brightness}%)`)
    if (grade.contrast !== undefined && grade.contrast !== 100) parts.push(`contrast(${grade.contrast}%)`)
    if (grade.saturation !== undefined && grade.saturation !== 100) parts.push(`saturate(${grade.saturation}%)`)
    if (grade.hueRotate !== undefined && grade.hueRotate !== 0) parts.push(`hue-rotate(${grade.hueRotate}deg)`)
    if (grade.sepia !== undefined && grade.sepia > 0) parts.push(`sepia(${grade.sepia}%)`)

    return parts.join(" ")
}

const EDGE_BLEND_RAMP_STEPS = 8

function clampEdgeValue(value: number | undefined | null, min: number, max: number, fallback: number): number {
    if (value === undefined || value === null || typeof value !== "number" || !Number.isFinite(value)) return fallback
    return Math.max(min, Math.min(max, value))
}

function fmtPct(value: number): string {
    return `${Number(value.toFixed(2))}%`
}

/**
 * Evaluate a single point on a perceptual gamma-corrected cosine S-curve ramp.
 * Satisfies a(t)^gamma + a(1 - t)^gamma = 1 for seamless multi-projector overlap luminance.
 */
export function evalEdgeBlendAlpha(t: number, gamma: number): number {
    if (t <= 0) return 0
    if (t >= 1) return 1
    const smooth = 0.5 - 0.5 * Math.cos(Math.PI * t)
    return Number(Math.pow(smooth, 1 / gamma).toFixed(4))
}

function buildAxisBlendGradient(direction: "to right" | "to bottom", startPct: number, endPct: number, gamma: number): string {
    const stops: string[] = []

    if (startPct > 0) {
        for (let i = 0; i <= EDGE_BLEND_RAMP_STEPS; i++) {
            const t = i / EDGE_BLEND_RAMP_STEPS
            const pos = t * startPct
            const alpha = evalEdgeBlendAlpha(t, gamma)
            stops.push(`rgba(0,0,0,${alpha}) ${fmtPct(pos)}`)
        }
    } else {
        stops.push("rgba(0,0,0,1) 0%")
    }

    if (endPct > 0) {
        const endStart = 100 - endPct
        const meetsStart = startPct > 0 && Math.abs(startPct - endStart) < 0.001
        for (let i = meetsStart ? 1 : 0; i <= EDGE_BLEND_RAMP_STEPS; i++) {
            const t = 1 - i / EDGE_BLEND_RAMP_STEPS
            const pos = endStart + (i / EDGE_BLEND_RAMP_STEPS) * endPct
            const alpha = evalEdgeBlendAlpha(t, gamma)
            stops.push(`rgba(0,0,0,${alpha}) ${fmtPct(pos)}`)
        }
    } else {
        stops.push("rgba(0,0,0,1) 100%")
    }

    return `linear-gradient(${direction}, ${stops.join(", ")})`
}

/**
 * Compute GPU-composited multi-stop CSS mask declarations for 4-edge multi-projector soft edge blending.
 * Returns "" when disabled or when all edge overlaps are 0 (zero CSS overhead when unused).
 */
export function computeEdgeBlendMaskCss(edgeBlend?: EdgeBlendConfig | null): string {
    if (!edgeBlend || !edgeBlend.enabled) return ""

    const left = clampEdgeValue(edgeBlend.left, 0, 50, 0)
    const right = clampEdgeValue(edgeBlend.right, 0, 50, 0)
    const top = clampEdgeValue(edgeBlend.top, 0, 50, 0)
    const bottom = clampEdgeValue(edgeBlend.bottom, 0, 50, 0)
    const gamma = clampEdgeValue(edgeBlend.gamma, 0.5, 4.0, 2.2)

    const hasHorizontal = left > 0 || right > 0
    const hasVertical = top > 0 || bottom > 0
    if (!hasHorizontal && !hasVertical) return ""

    const gradients: string[] = []
    if (hasHorizontal) gradients.push(buildAxisBlendGradient("to right", left, right, gamma))
    if (hasVertical) gradients.push(buildAxisBlendGradient("to bottom", top, bottom, gamma))

    const maskImage = gradients.join(", ")
    if (gradients.length === 2) {
        return `-webkit-mask-image: ${maskImage}; mask-image: ${maskImage}; -webkit-mask-composite: source-in; mask-composite: intersect; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; -webkit-mask-size: 100% 100%; mask-size: 100% 100%;`
    }

    return `-webkit-mask-image: ${maskImage}; mask-image: ${maskImage}; -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat; -webkit-mask-size: 100% 100%; mask-size: 100% 100%;`
}

/**
 * Compute lightweight CSS overlay style for projector black-level lift in the non-overlap core region.
 * Returns "" when disabled, blackLevel <= 0, or when overlap covers 100% of either axis.
 */
export function computeBlackLevelOverlayStyle(edgeBlend?: EdgeBlendConfig | null): string {
    if (!edgeBlend || !edgeBlend.enabled) return ""

    const blackLevel = clampEdgeValue(edgeBlend.blackLevel, 0, 30, 0)
    if (blackLevel <= 0) return ""

    const left = clampEdgeValue(edgeBlend.left, 0, 50, 0)
    const right = clampEdgeValue(edgeBlend.right, 0, 50, 0)
    const top = clampEdgeValue(edgeBlend.top, 0, 50, 0)
    const bottom = clampEdgeValue(edgeBlend.bottom, 0, 50, 0)

    if (left + right >= 100 || top + bottom >= 100) return ""

    const alpha = Number((blackLevel / 100).toFixed(4))
    return `inset: ${fmtPct(top)} ${fmtPct(right)} ${fmtPct(bottom)} ${fmtPct(left)}; background-color: rgba(255, 255, 255, ${alpha}); mix-blend-mode: screen;`
}
