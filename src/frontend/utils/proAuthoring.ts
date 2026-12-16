import { uid } from "uid"
import type { CustomFont, Item, Show, Slide } from "../../types/Show"
import type { TextAnimationConfig, TextAnimationMode } from "../../types/ProFeatures"

export interface ReflowSlideBlock {
    group: string
    lines: string[]
    notes?: string
}

export interface MissingFontReport {
    font: string
    slideCount: number
}

const KNOWN_SYSTEM_FONTS = new Set([
    "cmgsans",
    "arial",
    "helvetica",
    "verdana",
    "georgia",
    "times new roman",
    "trebuchet ms",
    "tahoma",
    "courier new",
    "sans-serif",
    "serif",
    "monospace",
    "system-ui",
    "inter",
    "roboto",
    "open sans"
])

/**
 * Convert a FreeShow Show into a clean ProPresenter-style Reflow text document.
 * Slides are delimited by `---` and optional `[Group Name]` headers.
 */
export function showToReflowDocument(show: Show | null | undefined): string {
    if (!show) return ""
    const activeLayoutId = show.settings?.activeLayout || Object.keys(show.layouts || {})[0] || ""
    const layoutSlides = show.layouts?.[activeLayoutId]?.slides || []
    const blocks: string[] = []
    let lastGroup = ""

    const slideIds: string[] = layoutSlides.length ? layoutSlides.map((s) => s.id) : Object.keys(show.slides || {})

    slideIds.forEach((slideId) => {
        const slide = show.slides?.[slideId]
        if (!slide) return

        const group = (slide.group || "").trim()
        const lines: string[] = []
        ;(slide.items || []).forEach((item) => {
            ;(item.lines || []).forEach((line) => {
                const text = (line.text || []).map((t) => t.value || "").join("")
                if (text.trim().length > 0) lines.push(text)
            })
        })

        const chunk: string[] = []
        if (group && group !== lastGroup) {
            chunk.push(`[${group}]`)
            lastGroup = group
        }
        if (lines.length) chunk.push(...lines)
        blocks.push(chunk.join("\n"))
    })

    return blocks.join("\n---\n")
}

/**
 * Parse a Reflow text document back into ordered slide blocks.
 * Supports:
 * - `[Group Name]` headers (sets group for this & following slides until next header)
 * - `---` explicit slide breaks
 * - Double blank lines as implicit slide breaks
 */
export function parseReflowDocument(rawText: string): ReflowSlideBlock[] {
    const normalized = (rawText || "").replace(/\r\n/g, "\n").trim()
    if (!normalized) return []

    const rawBlocks = normalized
        .split(/\n\s*---\s*\n|\n{2,}/)
        .map((b) => b.trim())
        .filter(Boolean)

    const blocks: ReflowSlideBlock[] = []
    let currentGroup = "Verse"

    rawBlocks.forEach((raw) => {
        const lines = raw.split("\n")
        const contentLines: string[] = []

        lines.forEach((line) => {
            const groupMatch = /^\[([^\]]+)\]$/.exec(line.trim())
            if (groupMatch?.[1]) {
                currentGroup = groupMatch[1].trim()
            } else if (line.trim().length > 0) {
                contentLines.push(line)
            }
        })

        if (contentLines.length > 0) {
            blocks.push({
                group: currentGroup,
                lines: contentLines
            })
        }
    })

    return blocks
}

/**
 * Apply parsed Reflow blocks onto a Show object (returns a new updated Show).
 * Preserves existing first-slide textbox styling so typography stays consistent.
 */
export function applyReflowToShow(show: Show, rawText: string): Show {
    const blocks = parseReflowDocument(rawText)
    const cloned: Show = JSON.parse(JSON.stringify(show))
    const activeLayoutId = cloned.settings?.activeLayout || Object.keys(cloned.layouts || {})[0] || "default"

    // Harvest reference textbox style from first existing slide
    const existingSlides = Object.values(cloned.slides || {})
    const sampleItem: Item | undefined = existingSlides.find((s) => s.items?.length)?.items?.[0]
    const baseItemStyle = sampleItem?.style || "top:120px;left:50px;height:840px;width:1820px;"
    const baseTextStyle = sampleItem?.lines?.[0]?.text?.[0]?.style || "font-size: 80px;"
    const baseAlign = sampleItem?.lines?.[0]?.align || ""

    const newSlides: { [id: string]: Slide } = {}
    const newLayoutRefs: { id: string }[] = []

    blocks.forEach((block) => {
        const slideId = uid(10)
        newSlides[slideId] = {
            group: block.group,
            color: null,
            settings: {},
            notes: block.notes || "",
            items: [
                {
                    type: "text",
                    style: baseItemStyle,
                    lines: block.lines.map((lineText) => ({
                        align: baseAlign,
                        text: [{ value: lineText, style: baseTextStyle }]
                    }))
                }
            ]
        }
        newLayoutRefs.push({ id: slideId })
    })

    cloned.slides = newSlides
    if (!cloned.layouts) cloned.layouts = {}
    if (!cloned.layouts[activeLayoutId]) {
        cloned.layouts[activeLayoutId] = { name: "Default", notes: "", slides: [] }
    }
    cloned.layouts[activeLayoutId].slides = newLayoutRefs
    cloned.settings = { ...(cloned.settings || {}), activeLayout: activeLayoutId }
    cloned.timestamps = { ...(cloned.timestamps || { created: Date.now(), used: null }), modified: Date.now() }

    return cloned
}

// ----- MISSING FONT SCANNER & BULK REPLACER -----

export function scanMissingFontsInShow(show: Show | null | undefined, loadedCustomFonts: CustomFont[] = []): MissingFontReport[] {
    if (!show) return []
    const loadedNames = new Set(loadedCustomFonts.map((f) => (f.name || "").toLowerCase()))
    const fontSlideMap = new Map<string, Set<string>>()

    Object.entries(show.slides || {}).forEach(([slideId, slide]) => {
        ;(slide.items || []).forEach((item) => {
            ;(item.lines || []).forEach((line) => {
                ;(line.text || []).forEach((chunk) => {
                    const match = /font-family\s*:\s*([^;]+)/i.exec(chunk.style || "")
                    if (!match?.[1]) return
                    const fontName = match[1].replace(/['"]/g, "").split(",")[0].trim()
                    if (!fontName) return
                    const lower = fontName.toLowerCase()
                    if (KNOWN_SYSTEM_FONTS.has(lower) || loadedNames.has(lower)) return

                    if (!fontSlideMap.has(fontName)) fontSlideMap.set(fontName, new Set())
                    fontSlideMap.get(fontName)!.add(slideId)
                })
            })
        })
    })

    return [...fontSlideMap.entries()].map(([font, slidesSet]) => ({
        font,
        slideCount: slidesSet.size
    }))
}

export function replaceFontInShow(show: Show, fromFont: string, toFont: string): { show: Show; replacements: number } {
    const cloned: Show = JSON.parse(JSON.stringify(show))
    const targetLower = fromFont.trim().toLowerCase()
    const replacement = toFont.trim() || "CMGSans"
    let replacements = 0

    Object.values(cloned.slides || {}).forEach((slide) => {
        ;(slide.items || []).forEach((item) => {
            ;(item.lines || []).forEach((line) => {
                ;(line.text || []).forEach((chunk) => {
                    if (!chunk.style) return
                    const regex = /(font-family\s*:\s*)([^;]+)/gi
                    chunk.style = chunk.style.replace(regex, (full, prefix, value) => {
                        const primary = value.replace(/['"]/g, "").split(",")[0].trim().toLowerCase()
                        if (primary === targetLower) {
                            replacements++
                            return `${prefix}${replacement}`
                        }
                        return full
                    })
                })
            })
        })
    })

    if (replacements > 0) {
        cloned.timestamps = { ...(cloned.timestamps || { created: Date.now(), used: null }), modified: Date.now() }
    }

    return { show: cloned, replacements }
}

// ----- PROPRESENTER V22-GRADE TEXT ANIMATIONS (CHARACTER / WORD / LINE) -----

export const DEFAULT_TEXT_ANIMATION: TextAnimationConfig = {
    mode: "none",
    effect: "fade_up",
    staggerMs: 45,
    durationMs: 420
}

export function splitAnimatedTokens(text: string, mode: TextAnimationMode): string[] {
    if (!text) return []
    if (mode === "character") return Array.from(text)
    if (mode === "word") return text.split(/(\s+)/).filter((t) => t.length > 0)
    if (mode === "line") return text.split("\n")
    return [text]
}

export function getTextAnimationClass(config?: TextAnimationConfig | null): string {
    if (!config || config.mode === "none") return ""
    return `pro-text-anim pro-anim-${config.effect || "fade_up"} pro-mode-${config.mode}`
}

function escapeHtmlBasic(str: string): string {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")
}

/**
 * Wrap rendered slide text into per-character, per-word, or per-line animated spans.
 * Passes HTML through untouched when mode === "none" or when input contains custom HTML tags beyond <br>.
 */
export function formatAnimatedTextHtml(htmlValue: string, config?: TextAnimationConfig | null, lineIndex = 0): string {
    if (!config || config.mode === "none" || !htmlValue || htmlValue === "<br>") return htmlValue
    // Preserve complex dynamic HTML markup safely without corrupting tags
    const withoutBr = htmlValue.replace(/<br\s*\/?>/gi, "\n")
    if (/<[a-z][\s\S]*>/i.test(withoutBr)) return htmlValue

    const effect = config.effect || "fade_up"
    const stagger = Math.max(10, Math.min(300, config.staggerMs ?? 45))
    const dur = Math.max(100, Math.min(2000, config.durationMs ?? 420))

    if (config.mode === "line") {
        const delay = lineIndex * stagger * 2
        return `<span class="pro-anim-tok pro-eff-${effect}" style="--pro-delay:${delay}ms;--pro-dur:${dur}ms;">${htmlValue}</span>`
    }

    const tokens = splitAnimatedTokens(withoutBr, config.mode)
    let visibleIdx = 0
    return tokens
        .map((tok) => {
            if (tok === "\n") return "<br>"
            if (/^\s+$/.test(tok)) return tok.replace(/ /g, "&nbsp;")
            const delay = lineIndex * 90 + visibleIdx * stagger
            visibleIdx++
            return `<span class="pro-anim-tok pro-eff-${effect}" style="--pro-delay:${delay}ms;--pro-dur:${dur}ms;">${escapeHtmlBasic(tok)}</span>`
        })
        .join("")
}
