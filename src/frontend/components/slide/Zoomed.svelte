<script context="module" lang="ts">
    const sharedCallbacks = new WeakMap<Element, (rect: DOMRectReadOnly) => void>()
    let sharedObserver: ResizeObserver | null = null

    function observeResize(node: Element, cb: (rect: DOMRectReadOnly) => void) {
        let prevWidth = 0
        let prevHeight = 0

        if (!sharedObserver && typeof ResizeObserver !== "undefined") {
            sharedObserver = new ResizeObserver((entries) => {
                for (const entry of entries) {
                    sharedCallbacks.get(entry.target)?.(entry.contentRect)
                }
            })
        }

        sharedCallbacks.set(node, (rect) => {
            if (prevWidth !== rect.width || prevHeight !== rect.height) {
                prevWidth = rect.width
                prevHeight = rect.height
                cb(rect)
            }
        })
        sharedObserver?.observe(node)
        return {
            destroy() {
                sharedCallbacks.delete(node)
                sharedObserver?.unobserve(node)
            }
        }
    }
</script>

<script lang="ts">
    import type { Cropping, Resolution } from "../../../types/Settings"
    import { currentWindow, draw, outputs, styles } from "../../stores"
    import { buildColorGradeFilter, computeBlackLevelOverlayStyle, computeEdgeBlendMaskCss, computeQuadMatrix3d } from "../../utils/projectionMapping"
    import { DEFAULT_BOUNDS, getActiveOutputs, getOutputResolution, getResolution } from "../helpers/output"

    export let id = ""
    $: outputId = id || getActiveOutputs($outputs, true, true, true)[0]

    export let background: string = $styles[$outputs[outputId]?.style || ""]?.background || "#000000"
    export let backgroundDuration = 800
    export let center = false
    export let zoom = true
    export let mirror = false
    export let disableStyle = false
    export let isStage = false
    export let checkered = false
    export let border = false
    export let align = ""
    export let drawZoom = 1

    export let outline = ""
    export let disabled = false

    export let relative = false
    export let aspectRatio = true
    export let hideOverflow = true
    export let customZoom = 1
    export let cropping: Cropping | undefined = { top: 0, right: 0, bottom: 0, left: 0 }
    export let styleIdOverride = ""
    export let resolution: Resolution = getResolution(null, { $outputs, $styles }, false, outputId, styleIdOverride)
    $: if (!isStage) resolution = getResolution(resolution, { $outputs, $styles }, false, outputId, styleIdOverride)
    $: outputRes = isStage ? resolution : getOutputResolution(outputId, $outputs)

    $: stylesRatio = isStage ? resolution : getResolution(null, $styles, false, outputId, styleIdOverride)
    $: styleAspectRatio = stylesRatio.width / stylesRatio.height
    const defaultRatio = DEFAULT_BOUNDS.width / DEFAULT_BOUNDS.height

    // cropping affects aspect ratio if "outputResolutionAsRatio"
    $: currentStyleId = styleIdOverride || $outputs[outputId]?.style || ""
    $: styleRatioData = ($styles[currentStyleId]?.aspectRatio || $styles[currentStyleId]?.resolution) as any
    $: outputResolutionAsRatio = !isStage && !!styleRatioData?.outputResolutionAsRatio

    let elemWidth = 0
    let elemHeight = 0
    let slideWidth = 0
    let slideHeight = 0

    export let ratio = 1
    $: shouldUseHeightRatio = outputRes.width < outputRes.height && stylesRatio.width > stylesRatio.height && styleAspectRatio === defaultRatio
    $: ratio = Math.max(0.01, shouldUseHeightRatio ? slideHeight / outputRes.height : slideWidth / outputRes.width) / customZoom

    $: croppedStyle = getCropping(cropping, resolution, outputRes, outputResolutionAsRatio)
    function getCropping(cropping, res, outRes, isOutputResolutionAsRatio = false) {
        if ($currentWindow !== "output") return ""

        let style = ""
        if (!cropping || mirror) return ""

        // values may be stored as strings — parse to numbers to avoid string concatenation
        let top = Number(cropping.top) || 0
        let bottom = Number(cropping.bottom) || 0
        let left = Number(cropping.left) || 0
        let right = Number(cropping.right) || 0

        let minusHeight = top + bottom
        let minusWidth = right + left

        if (isOutputResolutionAsRatio) {
            if (!minusHeight && !minusWidth) return ""

            style += `margin-top: ${top}px;`
            style += `margin-bottom: ${bottom}px;`
            style += `margin-inline-start: ${left}px;`
            style += `margin-inline-end: ${right}px;`
            style += `width: calc(100% - ${minusWidth}px);`
            style += `height: calc(100% - ${minusHeight}px);`
            style += `aspect-ratio: auto;`

            return style
        }

        let paddingSides = 0
        let paddingTops = 0
        let slideAR = res.width / res.height
        let availableWidth = outRes.width - minusWidth
        let availableHeight = outRes.height - minusHeight
        let availableAR = availableWidth / availableHeight

        if (availableAR >= slideAR) {
            // slide is constrained by available height — compute leftover horizontal space on each side
            paddingSides = (availableWidth - availableHeight * slideAR) / 2
        } else {
            // slide is constrained by available width — compute leftover vertical space on each side
            paddingTops = (availableHeight - availableWidth / slideAR) / 2
        }

        // nothing to apply
        if (!minusHeight && !minusWidth && !paddingSides && !paddingTops) return ""

        style += `margin-top: ${top + paddingTops}px;`
        style += `margin-bottom: ${bottom + paddingTops}px;`

        let totalHorizontalMargin = minusWidth + paddingSides * 2
        style += `width: calc(100% - ${totalHorizontalMargin}px);`
        style += `margin-inline-end: ${right + paddingSides}px;`
        style += `margin-inline-start: ${left + paddingSides}px;`
        style += `height: auto;`

        return style
    }

    $: alignStyle = align ? ($$props.style?.includes("width") ? `align-items: ${align};` : `justify-content: ${align};`) : ""

    // DRAW

    $: drawX = $draw ? ($draw.x / outputRes.width - 0.5) * (drawZoom - 1) * -1 * 100 : 0
    $: drawY = $draw ? ($draw.y / outputRes.height - 0.5) * (drawZoom - 1) * -1 * 100 : 0

    // PROJECTION MAPPING (4-Corner Quad Warping), MULTI-PROJECTOR EDGE BLENDING & OUTPUT COLOR GRADING (LUT)
    $: outputQuadWarp = !isStage ? $outputs[outputId]?.quadWarp : undefined
    $: outputColorGrade = !isStage ? $outputs[outputId]?.colorGrade : undefined
    $: outputEdgeBlend = outputQuadWarp?.edgeBlend
    $: quadMatrix = computeQuadMatrix3d(outputQuadWarp, slideWidth, slideHeight)
    $: colorGradeFilter = buildColorGradeFilter(outputColorGrade)
    $: edgeBlendMaskCss = computeEdgeBlendMaskCss(outputEdgeBlend)
    $: blackLevelOverlayStyle = computeBlackLevelOverlayStyle(outputEdgeBlend)
    $: proOutputStyle = `${quadMatrix ? `transform-origin: 0 0;transform: ${quadMatrix};` : ""}${colorGradeFilter ? `filter: ${colorGradeFilter};` : ""}${edgeBlendMaskCss}`
    $: showWarpGrid = (!!outputQuadWarp?.enabled || !!outputEdgeBlend?.enabled) && !!outputQuadWarp?.showGrid
    $: showEdgeBlendGuides = !!outputQuadWarp?.showGrid && !!outputEdgeBlend?.enabled
    $: blendLeft = showEdgeBlendGuides ? Math.max(0, Math.min(50, Number(outputEdgeBlend?.left) || 0)) : 0
    $: blendRight = showEdgeBlendGuides ? Math.max(0, Math.min(50, Number(outputEdgeBlend?.right) || 0)) : 0
    $: blendTop = showEdgeBlendGuides ? Math.max(0, Math.min(50, Number(outputEdgeBlend?.top) || 0)) : 0
    $: blendBottom = showEdgeBlendGuides ? Math.max(0, Math.min(50, Number(outputEdgeBlend?.bottom) || 0)) : 0

    $: canOverflow = false // $special.textCanOverflow !== false
</script>

<div
    id={outputId}
    class:center
    class:disabled
    class="zoomed"
    style="width: 100%;height: 100%;{outline ? `border: 2px solid ${outline};` : ''}{alignStyle}{center ? 'display: flex;justify-content: safe center;align-items: safe center;overflow: visible;' : ''}"
    use:observeResize={(r) => {
        elemWidth = r.width
        elemHeight = r.height
    }}
>
    <div
        use:observeResize={(r) => {
            slideWidth = r.width
            slideHeight = r.height
        }}
        class="slide"
        class:landscape={resolution.width / resolution.height > elemWidth / elemHeight}
        class:hideOverflow
        class:canOverflow
        class:disableStyle
        class:relative
        class:checkered
        class:border
        style="{$$props.style || ''}{typeof background === 'string' && background.includes('-gradient') ? `background-image: ${background};` : `background-color: ${background};`}transition: {backgroundDuration}ms background-color;{aspectRatio ? `aspect-ratio: ${resolution.width}/${resolution.height};${croppedStyle}` : ''};{proOutputStyle}"
    >
        {#if zoom}
            <span class="zoom" style="zoom: {ratio};{drawZoom === 1 ? '' : `transform: scale(${drawZoom});position: absolute;width: 100%;height: 100%;` + ($draw ? `inset-inline-start: ${drawX}%;top: ${drawY}%;` : '')}">
                <slot {ratio} />
            </span>
        {:else}
            <slot ratio={1} />
        {/if}

        {#if blackLevelOverlayStyle}
            <div class="edge-blend-black-level" style={blackLevelOverlayStyle} />
        {/if}

        {#if showWarpGrid}
            <div class="warp-grid-overlay" />
        {/if}

        {#if showEdgeBlendGuides}
            <div class="edge-blend-guides">
                {#if blendLeft > 0}
                    <div class="blend-zone blend-zone-left" style="width: {blendLeft}%;" />
                    <div class="blend-guide blend-guide-v" style="left: {blendLeft}%;" />
                {/if}
                {#if blendRight > 0}
                    <div class="blend-zone blend-zone-right" style="width: {blendRight}%;" />
                    <div class="blend-guide blend-guide-v" style="right: {blendRight}%;" />
                {/if}
                {#if blendTop > 0}
                    <div class="blend-zone blend-zone-top" style="height: {blendTop}%;" />
                    <div class="blend-guide blend-guide-h" style="top: {blendTop}%;" />
                {/if}
                {#if blendBottom > 0}
                    <div class="blend-zone blend-zone-bottom" style="height: {blendBottom}%;" />
                    <div class="blend-guide blend-guide-h" style="bottom: {blendBottom}%;" />
                {/if}
            </div>
        {/if}
    </div>
</div>

<style>
    .disabled {
        opacity: 0.5;
    }

    .slide {
        position: relative;
        transition: 800ms background-color;
    }
    .slide.border {
        outline: 2px solid var(--primary-lighter);
        outline-offset: 0;
    }

    .slide:not(.relative) :global(.item) {
        position: absolute;
        /* display: inline-flex; */
    }
    .slide:not(.relative) :global(.item .align) {
        overflow: hidden;
    }

    .slide.canOverflow :global(.item),
    .slide.canOverflow :global(.item .align) {
        overflow: visible;
    }

    .slide:not(.disableStyle) :global(.item) {
        font-family: "CMGSans";
        text-shadow: 2px 2px 10px #000000;
    }
    .slide :global(.item) {
        color: white;
        font-size: 100px;
        line-height: 1.1;
        -webkit-text-stroke-color: #000000;
        paint-order: stroke fill;

        border-style: solid;
        border-width: 0px;
        border-color: #ffffff;

        height: 150px;
        width: 400px;
    }

    .hideOverflow {
        overflow: hidden;
    }

    .center .slide {
        margin: auto;
        flex: 0 0 auto;
    }

    .edge-blend-black-level {
        position: absolute;
        pointer-events: none;
        z-index: 998;
    }

    .warp-grid-overlay {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 999;
        border: 3px solid #10b981;
        background-image:
            linear-gradient(to right, rgba(16, 185, 129, 0.35) 1px, transparent 1px),
            linear-gradient(to bottom, rgba(16, 185, 129, 0.35) 1px, transparent 1px);
        background-size: 10% 10%;
    }

    .edge-blend-guides {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 1000;
    }

    .blend-zone {
        position: absolute;
        background: rgba(245, 158, 11, 0.16);
    }
    .blend-zone-left {
        top: 0;
        bottom: 0;
        left: 0;
    }
    .blend-zone-right {
        top: 0;
        bottom: 0;
        right: 0;
    }
    .blend-zone-top {
        top: 0;
        left: 0;
        right: 0;
    }
    .blend-zone-bottom {
        bottom: 0;
        left: 0;
        right: 0;
    }

    .blend-guide {
        position: absolute;
    }
    .blend-guide-v {
        top: 0;
        bottom: 0;
        width: 0;
        border-left: 2px dashed #f59e0b;
    }
    .blend-guide-h {
        left: 0;
        right: 0;
        height: 0;
        border-top: 2px dashed #f59e0b;
    }

    /* .zoom {
        transition:
            0.2s inset-inline-start,
            0.2s top;
    } */
</style>
