<script lang="ts">
    import type { Styles } from "../../../../types/Settings"
    import type { OutSlide, Slide, SlideData, Transition } from "../../../../types/Show"
    import { showsCache } from "../../../stores"
    import { clone } from "../../helpers/array"
    import { _show } from "../../helpers/shows"
    import SlideContent from "./SlideContent.svelte"

    export let outputId: string
    export let announcement: OutSlide | null = null
    export let currentStyle: Styles = { name: "" }
    export let ratio = 1
    export let mirror = false
    export let preview = false
    export let transition: Transition = { type: "fade", duration: 400, easing: "sine" }
    export let styleIdOverride = ""

    let currentSlide: Slide | null = null
    let slideData: SlideData | null = null

    $: if (announcement && $showsCache) {
        if (announcement.id === "temp" || announcement.id === "tempText") {
            currentSlide = { items: announcement.tempItems || [] } as Slide
            slideData = null
        } else {
            const layoutRef = _show(announcement.id).layouts([announcement.layout]).ref()[0] || []
            const entry = layoutRef[announcement.index ?? 0]
            slideData = entry?.data ? clone(entry.data) : null
            const slideId = entry?.id || ""
            currentSlide = slideId ? clone(_show(announcement.id).slides([slideId]).get()[0] || null) : null
        }
    } else {
        currentSlide = null
        slideData = null
    }
</script>

{#if announcement && currentSlide}
    <div class="announcement-layer">
        <SlideContent
            {outputId}
            outSlide={announcement}
            isClearing={false}
            {slideData}
            {currentSlide}
            {currentStyle}
            animationData={{}}
            currentLineId={announcement.id}
            lines={{}}
            {ratio}
            {mirror}
            {preview}
            {transition}
            transitionEnabled={!mirror || preview}
            {styleIdOverride}
        />
    </div>
{/if}

<style>
    .announcement-layer {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
    }
</style>
