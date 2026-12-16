<script lang="ts">
    import type { OutMask } from "../../../../types/ProFeatures"

    export let mask: OutMask | null = null

    $: top = Math.max(0, Math.min(45, mask?.insetTop ?? 0))
    $: right = Math.max(0, Math.min(45, mask?.insetRight ?? 0))
    $: bottom = Math.max(0, Math.min(45, mask?.insetBottom ?? 0))
    $: left = Math.max(0, Math.min(45, mask?.insetLeft ?? 0))
    $: radius = Math.max(0, mask?.borderRadius ?? 32)
    $: opacity = Math.max(0, Math.min(1, mask?.opacity ?? 1))
    $: feather = Math.max(0, mask?.feather ?? 0)
    $: inverted = !!mask?.inverted
</script>

{#if mask && mask.shape !== "none"}
    <div class="mask-layer" style="opacity: {opacity};">
        {#if mask.shape === "letterbox"}
            {#if !inverted}
                <div class="bar top" style="height: {top}%; filter: blur({feather}px);" />
                <div class="bar bottom" style="height: {bottom}%; filter: blur({feather}px);" />
                <div class="bar left" style="width: {left}%; filter: blur({feather}px);" />
                <div class="bar right" style="width: {right}%; filter: blur({feather}px);" />
            {:else}
                <div
                    class="inverted-box"
                    style="top: {top}%; right: {right}%; bottom: {bottom}%; left: {left}%; filter: blur({feather}px);"
                />
            {/if}
        {:else if mask.shape === "rounded"}
            {#if !inverted}
                <svg class="mask-svg" viewBox="0 0 1920 1080" preserveAspectRatio="none">
                    <defs>
                        <mask id="freeshow-rounded-mask">
                            <rect x="0" y="0" width="1920" height="1080" fill="white" />
                            <rect
                                x={(left / 100) * 1920}
                                y={(top / 100) * 1080}
                                width={((100 - left - right) / 100) * 1920}
                                height={((100 - top - bottom) / 100) * 1080}
                                rx={radius}
                                ry={radius}
                                fill="black"
                            />
                        </mask>
                    </defs>
                    <rect x="0" y="0" width="1920" height="1080" fill="black" mask="url(#freeshow-rounded-mask)" />
                </svg>
            {:else}
                <div
                    class="inverted-box"
                    style="top: {top}%; right: {right}%; bottom: {bottom}%; left: {left}%; border-radius: {radius}px; filter: blur({feather}px);"
                />
            {/if}
        {:else if mask.shape === "ellipse"}
            <svg class="mask-svg" viewBox="0 0 1920 1080" preserveAspectRatio="none">
                <defs>
                    {#if feather > 0}
                        <filter id="freeshow-ellipse-blur">
                            <feGaussianBlur stdDeviation={feather} />
                        </filter>
                    {/if}
                    <mask id="freeshow-ellipse-mask">
                        <rect x="0" y="0" width="1920" height="1080" fill={inverted ? "black" : "white"} />
                        <ellipse
                            cx={960 + ((left - right) / 200) * 1920}
                            cy={540 + ((top - bottom) / 200) * 1080}
                            rx={((100 - left - right) / 200) * 1920}
                            ry={((100 - top - bottom) / 200) * 1080}
                            fill={inverted ? "white" : "black"}
                            filter={feather > 0 ? "url(#freeshow-ellipse-blur)" : undefined}
                        />
                    </mask>
                </defs>
                <rect x="0" y="0" width="1920" height="1080" fill="black" mask="url(#freeshow-ellipse-mask)" />
            </svg>
        {:else if mask.shape === "vignette"}
            <div
                class="vignette"
                style="background: radial-gradient(ellipse at center, transparent {Math.max(20, 75 - feather)}%, rgba(0,0,0,{opacity}) 100%);"
            />
        {:else if mask.shape === "custom" && mask.clipPath}
            {#if inverted}
                <div class="custom-mask" style="clip-path: {mask.clipPath}; background: #000;" />
            {:else}
                {@const rawPoly = mask.clipPath.replace(/^polygon\(/i, "").replace(/\)$/, "").trim()}
                <div
                    class="custom-mask"
                    style="background: #000; clip-path: polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, {rawPoly});"
                />
            {/if}
        {/if}
    </div>
{/if}

<style>
    .mask-layer {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        z-index: 60;
        pointer-events: none;
        overflow: hidden;
    }

    .bar {
        position: absolute;
        background: #000;
    }
    .bar.top {
        top: 0;
        left: 0;
        right: 0;
    }
    .bar.bottom {
        bottom: 0;
        left: 0;
        right: 0;
    }
    .bar.left {
        top: 0;
        bottom: 0;
        left: 0;
    }
    .bar.right {
        top: 0;
        bottom: 0;
        right: 0;
    }

    .inverted-box {
        position: absolute;
        background: #000;
    }

    .mask-svg,
    .vignette,
    .custom-mask {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
    }
</style>
