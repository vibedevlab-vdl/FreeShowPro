<script lang="ts">
    import { fade } from "svelte/transition"
    import type { OutMessage } from "../../../../types/ProFeatures"

    export let message: OutMessage | null = null
    export let mirror = false

    $: pos = message?.position || "bottom"
    $: bg = message?.background || "rgba(15, 23, 42, 0.92)"
    $: fg = message?.color || "#ffffff"
    $: fontSize = message?.fontSize || 44
    $: speed = Math.max(4, Math.min(45, message?.speed || 14))
</script>

{#if message && message.text?.trim()}
    <div
        class="message-layer pos-{pos}"
        style="background: {bg}; color: {fg}; font-size: {fontSize}px;"
        transition:fade={{ duration: mirror ? 0 : 250 }}
    >
        {#if message.ticker}
            <div class="ticker-track">
                <div class="ticker-text" style="animation-duration: {speed}s;">
                    {message.text}
                </div>
            </div>
        {:else}
            <div class="static-text">{message.text}</div>
        {/if}
    </div>
{/if}

<style>
    .message-layer {
        position: absolute;
        left: 0;
        right: 0;
        z-index: 45;
        padding: 18px 36px;
        font-weight: 700;
        letter-spacing: 0.01em;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.45);
        overflow: hidden;
        pointer-events: none;
        display: flex;
        align-items: center;
        justify-content: center;
    }

    .pos-top {
        top: 0;
        border-bottom: 3px solid rgba(255, 255, 255, 0.2);
    }

    .pos-bottom {
        bottom: 0;
        border-top: 3px solid rgba(255, 255, 255, 0.2);
    }

    .pos-center {
        top: 50%;
        transform: translateY(-50%);
        margin: 0 6%;
        border-radius: 16px;
        border: 2px solid rgba(255, 255, 255, 0.22);
    }

    .static-text {
        text-align: center;
        line-height: 1.25;
        text-shadow: 0 2px 6px rgba(0, 0, 0, 0.5);
    }

    .ticker-track {
        width: 100%;
        overflow: hidden;
        white-space: nowrap;
    }

    .ticker-text {
        display: inline-block;
        padding-left: 100%;
        animation-name: freeshow-marquee;
        animation-timing-function: linear;
        animation-iteration-count: infinite;
        text-shadow: 0 2px 6px rgba(0, 0, 0, 0.5);
    }

    @keyframes freeshow-marquee {
        0% {
            transform: translateX(0%);
        }
        100% {
            transform: translateX(-100%);
        }
    }
</style>
