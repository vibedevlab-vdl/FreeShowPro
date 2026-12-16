import { describe, expect, it } from "vitest"
import type { Show } from "../../types/Show"
import { buildArtNetDmxPacket, parseArtNetDmxPacket } from "../../electron/pro/artnetDmx"
import { decodeFailoverPacket, encodeFailoverPacket } from "../../electron/pro/failoverSync"
import {
    applyReflowToShow,
    parseReflowDocument,
    replaceFontInShow,
    scanMissingFontsInShow,
    showToReflowDocument,
    splitAnimatedTokens
} from "./proAuthoring"
import {
    buildColorGradeFilter,
    COLOR_GRADE_PRESETS,
    computeBlackLevelOverlayStyle,
    computeEdgeBlendMaskCss,
    computeQuadMatrix3d,
    DEFAULT_EDGE_BLEND,
    DEFAULT_QUAD_WARP,
    EDGE_BLEND_PRESETS,
    evalEdgeBlendAlpha
} from "./projectionMapping"

function makeSampleShow(): Show {
    return {
        name: "How Great Is Our God",
        category: "song",
        settings: { activeLayout: "default", template: null },
        timestamps: { created: 1000, modified: null, used: null },
        meta: {},
        slides: {
            s1: {
                group: "Verse 1",
                color: null,
                settings: {},
                notes: "",
                items: [
                    {
                        type: "text",
                        style: "top:100px;left:50px;width:1800px;height:800px;",
                        lines: [
                            { align: "center", text: [{ value: "The splendor of a King", style: "font-family: 'Montserrat ExtraBold'; font-size: 80px;" }] },
                            { align: "center", text: [{ value: "Clothed in majesty", style: "font-family: 'Montserrat ExtraBold'; font-size: 80px;" }] }
                        ]
                    }
                ]
            },
            s2: {
                group: "Chorus",
                color: null,
                settings: {},
                notes: "",
                items: [
                    {
                        type: "text",
                        style: "top:100px;left:50px;width:1800px;height:800px;",
                        lines: [{ align: "center", text: [{ value: "How great is our God", style: "font-family: CMGSans; font-size: 80px;" }] }]
                    }
                ]
            }
        },
        layouts: {
            default: { name: "Default", notes: "", slides: [{ id: "s1" }, { id: "s2" }] }
        },
        media: {}
    }
}

describe("FreeShow Pro Phase 2 & 3 (Reflow, Fonts, Text Anim, Quad Warp, LUT, Art-Net DMX, Failover)", () => {
    describe("Reflow Editor, Missing Font Scanner & Text Animations", () => {
        it("round-trips a Show to Reflow document and rebuilds slides with preserved styling", () => {
            const show = makeSampleShow()
            const doc = showToReflowDocument(show)
            expect(doc).toContain("[Verse 1]")
            expect(doc).toContain("The splendor of a King")
            expect(doc).toContain("[Chorus]")

            const edited = `${doc}\n---\n[Bridge]\nName above all names\nWorthy of all praise`
            const blocks = parseReflowDocument(edited)
            expect(blocks).toHaveLength(3)
            expect(blocks[2].group).toBe("Bridge")
            expect(blocks[2].lines).toEqual(["Name above all names", "Worthy of all praise"])

            const rebuilt = applyReflowToShow(show, edited)
            const layoutSlides = rebuilt.layouts.default.slides
            expect(layoutSlides).toHaveLength(3)
            const bridgeSlide = rebuilt.slides[layoutSlides[2].id]
            expect(bridgeSlide.group).toBe("Bridge")
            expect(bridgeSlide.items[0].lines?.[0].text[0].value).toBe("Name above all names")
        })

        it("detects unverified custom fonts and replaces them across all slides", () => {
            const show = makeSampleShow()
            const missing = scanMissingFontsInShow(show, [])
            expect(missing).toEqual([{ font: "Montserrat ExtraBold", slideCount: 1 }])

            const { show: fixed, replacements } = replaceFontInShow(show, "Montserrat ExtraBold", "CMGSans")
            expect(replacements).toBe(2)
            expect(scanMissingFontsInShow(fixed, [])).toEqual([])
        })

        it("splits animated text tokens by character, word, and line", () => {
            expect(splitAnimatedTokens("Grace", "character")).toEqual(["G", "r", "a", "c", "e"])
            expect(splitAnimatedTokens("Amazing Grace", "word")).toEqual(["Amazing", " ", "Grace"])
            expect(splitAnimatedTokens("Line 1\nLine 2", "line")).toEqual(["Line 1", "Line 2"])
        })
    })

    describe("4-Corner Quad Projection Mapping & LUT Color Grading", () => {
        it("returns empty string for disabled or identity warp and computes valid matrix3d for perspective warp", () => {
            expect(computeQuadMatrix3d(DEFAULT_QUAD_WARP, 1920, 1080)).toBe("")
            expect(computeQuadMatrix3d({ ...DEFAULT_QUAD_WARP, enabled: true }, 1920, 1080)).toBe("")

            const warped = computeQuadMatrix3d(
                {
                    enabled: true,
                    tl: { x: 8, y: 5 },
                    tr: { x: 92, y: 3 },
                    br: { x: 98, y: 97 },
                    bl: { x: 2, y: 95 }
                },
                1920,
                1080
            )
            expect(warped.startsWith("matrix3d(")).toBe(true)
            expect(warped).not.toContain("NaN")
            expect(warped).not.toContain("Infinity")
            const nums = warped.slice(9, -1).split(",").map(Number)
            expect(nums).toHaveLength(16)
        })

        it("compiles non-destructive LUT color grade presets into GPU CSS filter strings", () => {
            expect(buildColorGradeFilter({ enabled: false, preset: "none", brightness: 100, contrast: 100, saturation: 100, hueRotate: 0, sepia: 0 })).toBe("")
            const preset = COLOR_GRADE_PRESETS.cinematic_teal_orange
            const filter = buildColorGradeFilter({ enabled: true, preset: "cinematic_teal_orange", ...preset })
            expect(filter).toContain("contrast(118%)")
            expect(filter).toContain("saturate(116%)")
            expect(filter).toContain("hue-rotate(-6deg)")
        })

        it("returns empty CSS for disabled or zero-overlap edge blending (zero overhead)", () => {
            expect(computeEdgeBlendMaskCss(undefined)).toBe("")
            expect(computeEdgeBlendMaskCss(null)).toBe("")
            expect(computeEdgeBlendMaskCss(DEFAULT_EDGE_BLEND)).toBe("")
            expect(computeEdgeBlendMaskCss({ ...DEFAULT_EDGE_BLEND, enabled: true })).toBe("")
            expect(computeEdgeBlendMaskCss({ ...DEFAULT_EDGE_BLEND, enabled: false, left: 20, right: 20 })).toBe("")
        })

        it("generates monotonic perceptual gamma-corrected stops for single-axis edge blending", () => {
            const css = computeEdgeBlendMaskCss({
                enabled: true,
                left: 20,
                right: 0,
                top: 0,
                bottom: 0,
                gamma: 2.2,
                blackLevel: 0
            })

            expect(css).toContain("-webkit-mask-image: linear-gradient(to right,")
            expect(css).toContain("mask-image: linear-gradient(to right,")
            expect(css).not.toContain("mask-composite: intersect")

            // Parse stops from the standard mask-image linear-gradient(...)
            const gradMatch = css.match(/(?:^|;\s*)mask-image:\s*linear-gradient\(to right,\s*([^;]+)\)\s*;/)
            expect(gradMatch).not.toBeNull()
            const stopMatches = [...gradMatch![1].matchAll(/rgba\(0,0,0,([\d.]+)\)\s+([\d.]+)%/g)]
            expect(stopMatches.length).toBe(10)

            const alphas = stopMatches.map((m) => Number(m[1]))
            const positions = stopMatches.map((m) => Number(m[2]))

            expect(alphas[0]).toBe(0)
            expect(positions[0]).toBe(0)
            expect(alphas[alphas.length - 1]).toBe(1)
            expect(positions[positions.length - 1]).toBe(100)

            // Ramp stops (0..8) are strictly monotonically increasing in both position and alpha
            for (let i = 1; i <= 8; i++) {
                expect(positions[i]).toBeGreaterThan(positions[i - 1])
                expect(alphas[i]).toBeGreaterThan(alphas[i - 1])
            }

            // Right-edge ramp stops are strictly monotonically decreasing in alpha (1 -> 0)
            const rightCss = computeEdgeBlendMaskCss({
                enabled: true,
                left: 0,
                right: 15,
                top: 0,
                bottom: 0,
                gamma: 2.2,
                blackLevel: 0
            })
            const rightMatch = rightCss.match(/(?:^|;\s*)mask-image:\s*linear-gradient\(to right,\s*([^;]+)\)\s*;/)
            expect(rightMatch).not.toBeNull()
            const rightStops = [...rightMatch![1].matchAll(/rgba\(0,0,0,([\d.]+)\)\s+([\d.]+)%/g)]
            expect(rightStops.length).toBe(10)
            expect(Number(rightStops[0][1])).toBe(1)
            expect(Number(rightStops[rightStops.length - 1][1])).toBe(0)
            for (let i = 2; i < rightStops.length; i++) {
                expect(Number(rightStops[i][1])).toBeLessThan(Number(rightStops[i - 1][1]))
            }

            // Perceptual gamma complementarity: a(t)^gamma + a(1-t)^gamma ≈ 1
            const gamma = 2.2
            for (const t of [0.125, 0.25, 0.5, 0.75]) {
                const sum = Math.pow(evalEdgeBlendAlpha(t, gamma), gamma) + Math.pow(evalEdgeBlendAlpha(1 - t, gamma), gamma)
                expect(sum).toBeCloseTo(1, 3)
            }
            // Higher gamma lifts midpoint alpha compared to linear gamma 1.0
            expect(evalEdgeBlendAlpha(0.5, 2.2)).toBeGreaterThan(evalEdgeBlendAlpha(0.5, 1.0))
        })

        it("combines horizontal and vertical edge blending with intersect compositing and clamps out-of-range inputs", () => {
            const css = computeEdgeBlendMaskCss({
                enabled: true,
                left: 80, // clamps to 50
                right: 75, // clamps to 50 (meets left at 50% without duplicate stop)
                top: 15,
                bottom: -10, // clamps to 0
                gamma: 9.5, // clamps to 4.0
                blackLevel: 5
            })

            expect(css).toContain("linear-gradient(to right,")
            expect(css).toContain("linear-gradient(to bottom,")
            expect(css).toContain("mask-composite: intersect")
            expect(css).toContain("-webkit-mask-composite: source-in")
            expect(css).not.toContain("NaN")
            expect(css).not.toContain("Infinity")

            // Verify 50% + 50% clamped horizontal stops are strictly ascending and start/end at 0%..100%
            const horizSection = css.slice(css.indexOf("linear-gradient(to right,"), css.indexOf("linear-gradient(to bottom,"))
            const horizPositions = [...horizSection.matchAll(/([\d.]+)%/g)].map((m) => Number(m[1]))
            expect(horizPositions[0]).toBe(0)
            expect(horizPositions[horizPositions.length - 1]).toBe(100)
            for (let i = 1; i < horizPositions.length; i++) {
                expect(horizPositions[i]).toBeGreaterThan(horizPositions[i - 1])
            }

            // Verify presets generate valid masks (and reset returns empty)
            expect(computeEdgeBlendMaskCss(EDGE_BLEND_PRESETS.left_projector.config)).toContain("mask-image:")
            expect(computeEdgeBlendMaskCss(EDGE_BLEND_PRESETS.center_projector.config)).toContain("mask-image:")
            expect(computeEdgeBlendMaskCss(EDGE_BLEND_PRESETS.right_projector.config)).toContain("mask-image:")
            expect(computeEdgeBlendMaskCss(EDGE_BLEND_PRESETS.reset.config)).toBe("")
        })

        it("computes lightweight non-overlap black-level lift overlay styles and clamps safely", () => {
            expect(computeBlackLevelOverlayStyle(undefined)).toBe("")
            expect(computeBlackLevelOverlayStyle(DEFAULT_EDGE_BLEND)).toBe("")
            expect(computeBlackLevelOverlayStyle({ ...DEFAULT_EDGE_BLEND, enabled: true, blackLevel: 0 })).toBe("")
            expect(computeBlackLevelOverlayStyle({ ...DEFAULT_EDGE_BLEND, enabled: false, blackLevel: 15 })).toBe("")

            // 100% overlap leaves no non-overlap region -> empty
            expect(
                computeBlackLevelOverlayStyle({
                    enabled: true,
                    left: 50,
                    right: 50,
                    top: 0,
                    bottom: 0,
                    gamma: 2.2,
                    blackLevel: 10
                })
            ).toBe("")

            const overlay = computeBlackLevelOverlayStyle({
                enabled: true,
                left: 15,
                right: 10,
                top: 5,
                bottom: 0,
                gamma: 2.2,
                blackLevel: 12
            })
            expect(overlay).toContain("inset: 5% 10% 0% 15%;")
            expect(overlay).toContain("rgba(255, 255, 255, 0.12)")
            expect(overlay).toContain("mix-blend-mode: screen;")

            // Clamps blackLevel > 30 to 30% (0.3)
            const clampedOverlay = computeBlackLevelOverlayStyle({
                enabled: true,
                left: 0,
                right: 15,
                top: 0,
                bottom: 0,
                gamma: 2.2,
                blackLevel: 95
            })
            expect(clampedOverlay).toContain("rgba(255, 255, 255, 0.3)")
        })
    })

    describe("Art-Net 4 DMX Binary Protocol & Hot-Standby Failover Packets", () => {
        it("builds and parses spec-compliant 530-byte Art-Net OpDmx (0x5000) packets", () => {
            const pkt = buildArtNetDmxPacket(3, { 1: 255, 2: 128, 512: 42 }, 7)
            expect(pkt.length).toBe(530) // 18-byte Art-Net header + 512 DMX channels
            expect(pkt.subarray(0, 8).toString("ascii")).toBe("Art-Net\0")
            expect(pkt.readUInt16LE(8)).toBe(0x5000)
            expect(pkt.readUInt16BE(10)).toBe(14)

            const parsed = parseArtNetDmxPacket(pkt)
            expect(parsed).not.toBeNull()
            expect(parsed!.universe).toBe(3)
            expect(parsed!.sequence).toBe(7)
            expect(parsed!.channels[0]).toBe(255)
            expect(parsed!.channels[1]).toBe(128)
            expect(parsed!.channels[511]).toBe(42)
        })

        it("encodes and decodes Hot-Standby Failover heartbeat and snapshot packets safely", () => {
            const hb = encodeFailoverPacket("heartbeat")
            const decodedHb = decodeFailoverPacket(hb)
            expect(decodedHb?.type).toBe("heartbeat")
            expect(decodedHb?.magic).toBe("FREESHOW_FAILOVER_V1")

            const snap = encodeFailoverPacket("snapshot", { activeAudienceLook: "look_main_service" })
            const decodedSnap = decodeFailoverPacket(snap)
            expect(decodedSnap?.type).toBe("snapshot")
            expect(decodedSnap?.payload?.activeAudienceLook).toBe("look_main_service")

            expect(decodeFailoverPacket(Buffer.from("invalid-json"))).toBeNull()
        })
    })
})
