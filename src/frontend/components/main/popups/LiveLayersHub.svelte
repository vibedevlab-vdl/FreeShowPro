<script lang="ts">
    import { onMount } from "svelte"
    import type { MaskPreset, MaskShape } from "../../../../types/ProFeatures"
    import { activeShow, maskPresets, outputs, overlays, showsCache } from "../../../stores"
    import {
        clearAnnouncementSlide,
        clearLiveMessage,
        clearOutputMask,
        clearProps,
        ensureMaskPresets,
        setAnnouncementSlide,
        setLiveMessage,
        setOutputMask,
        toggleProp
    } from "../../../utils/proFeatures"
    import { getActiveOutputs } from "../../helpers/output"
    import { _show } from "../../helpers/shows"
    import Icon from "../../helpers/Icon.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    type TabId = "message" | "props" | "mask" | "announcement"
    let activeTab: TabId = "message"

    // Messages Layer state
    let messageText = ""
    let messagePosition: "top" | "bottom" | "center" = "bottom"
    let messageTicker = false
    let messageSpeed = 14
    let messageFontSize = 44
    let messageBg = "#0f172a"
    let messageColor = "#ffffff"
    let messageAutoClearSec = 0

    // Custom Mask state
    let customShape: MaskShape = "letterbox"
    let insetTop = 12
    let insetBottom = 12
    let insetLeft = 0
    let insetRight = 0
    let borderRadius = 40
    let feather = 0
    let opacity = 1
    let inverted = false
    let customClipPath = "polygon(0% 100%, 0% 15%, 10% 0%, 90% 0%, 100% 15%, 100% 100%)"

    onMount(() => {
        ensureMaskPresets()
        const existingMsg = primaryOutput?.out?.message
        if (existingMsg?.text) {
            messageText = existingMsg.text
            messagePosition = existingMsg.position || "bottom"
            messageTicker = !!existingMsg.ticker
            messageSpeed = existingMsg.speed || 14
            messageFontSize = existingMsg.fontSize || 44
        }
    })

    $: activeOutIds = getActiveOutputs($outputs, true, true, true)
    $: primaryOutput = $outputs[activeOutIds[0] || ""] || null
    $: liveMessage = primaryOutput?.out?.message || null
    $: liveProps = primaryOutput?.out?.props || []
    $: liveMask = primaryOutput?.out?.mask || null
    $: liveAnnouncement = primaryOutput?.out?.announcement || null

    $: overlayEntries = Object.entries($overlays || {})
    $: presetsList = Object.values($maskPresets || {})

    // Announcement slides for currently active show
    $: currentShowObj = $activeShow?.id && (!$activeShow.type || $activeShow.type === "show") ? $showsCache[$activeShow.id] : null
    $: currentShowLayout = currentShowObj?.settings?.activeLayout || Object.keys(currentShowObj?.layouts || {})[0] || ""
    $: announcementLayoutRef = $activeShow?.id && currentShowLayout ? _show($activeShow.id).layouts([currentShowLayout]).ref()[0] || [] : []

    function triggerMessage() {
        if (!messageText.trim()) return
        setLiveMessage({
            text: messageText.trim(),
            position: messagePosition,
            ticker: messageTicker,
            speed: messageSpeed,
            fontSize: messageFontSize,
            background: messageBg,
            color: messageColor,
            expiresAt: messageAutoClearSec > 0 ? Date.now() + messageAutoClearSec * 1000 : undefined
        })
    }

    function applyMaskPreset(preset: MaskPreset) {
        setOutputMask(preset)
        customShape = preset.shape
        insetTop = preset.insetTop ?? 0
        insetBottom = preset.insetBottom ?? 0
        insetLeft = preset.insetLeft ?? 0
        insetRight = preset.insetRight ?? 0
        borderRadius = preset.borderRadius ?? 32
        feather = preset.feather ?? 0
        opacity = preset.opacity ?? 1
        inverted = !!preset.inverted
        if (preset.clipPath) customClipPath = preset.clipPath
    }

    function applyCustomMask() {
        setOutputMask({
            id: "custom_live",
            name: "Custom Mask",
            shape: customShape,
            insetTop,
            insetBottom,
            insetLeft,
            insetRight,
            borderRadius,
            feather,
            opacity,
            inverted,
            clipPath: customShape === "custom" ? customClipPath : undefined
        })
    }

    function sendAnnouncementIndex(idx: number) {
        if (!$activeShow?.id || !currentShowLayout || !announcementLayoutRef[idx]) return
        setAnnouncementSlide({
            id: $activeShow.id,
            layout: currentShowLayout,
            index: idx,
            line: 0
        })
    }

    function stepAnnouncement(delta: number) {
        if (!liveAnnouncement) {
            sendAnnouncementIndex(0)
            return
        }
        const ref = _show(liveAnnouncement.id).layouts([liveAnnouncement.layout]).ref()[0] || []
        if (!ref.length) return
        const nextIdx = ((liveAnnouncement.index ?? 0) + delta + ref.length) % ref.length
        setAnnouncementSlide({ ...liveAnnouncement, index: nextIdx })
    }
</script>

<div class="hub">
    <div class="tabs">
        <button class:active={activeTab === "message"} on:click={() => (activeTab = "message")}>
            <Icon id="message" size={0.95} white />
            <span>Messages / Ticker</span>
            {#if liveMessage}<span class="dot-live" />{/if}
        </button>
        <button class:active={activeTab === "props"} on:click={() => (activeTab = "props")}>
            <Icon id="star" size={0.95} white />
            <span>Props ({liveProps.length})</span>
            {#if liveProps.length}<span class="dot-live" />{/if}
        </button>
        <button class:active={activeTab === "mask"} on:click={() => (activeTab = "mask")}>
            <Icon id="cropping" size={0.95} white />
            <span>Output Masks</span>
            {#if liveMask}<span class="dot-live" />{/if}
        </button>
        <button class:active={activeTab === "announcement"} on:click={() => (activeTab = "announcement")}>
            <Icon id="info" size={0.95} white />
            <span>Announcement Layer</span>
            {#if liveAnnouncement}<span class="dot-live" />{/if}
        </button>
    </div>

    <div class="panel">
        {#if activeTab === "message"}
            <div class="form-grid">
                <label class="full">
                    <span>Message / Alert Text (Nursery Call, Parking, Ticker)</span>
                    <input type="text" bind:value={messageText} placeholder="e.g. Parent #104 please come to Kids Room A..." on:keydown={(e) => e.key === "Enter" && triggerMessage()} />
                </label>

                <label>
                    <span>Position</span>
                    <select bind:value={messagePosition}>
                        <option value="bottom">Bottom Banner</option>
                        <option value="top">Top Banner</option>
                        <option value="center">Center Alert</option>
                    </select>
                </label>

                <label>
                    <span>Font Size (px)</span>
                    <input type="number" min="18" max="96" bind:value={messageFontSize} />
                </label>

                <label>
                    <span>Auto-Hide (sec, 0 = stay)</span>
                    <input type="number" min="0" max="600" bind:value={messageAutoClearSec} />
                </label>

                <label class="inline-check">
                    <input type="checkbox" bind:checked={messageTicker} />
                    <span>Scrolling Marquee Ticker (Speed: {messageSpeed}s)</span>
                </label>

                {#if messageTicker}
                    <label>
                        <span>Scroll Duration (sec)</span>
                        <input type="range" min="5" max="35" bind:value={messageSpeed} />
                    </label>
                {/if}

                <div class="color-row">
                    <label>
                        <span>Background</span>
                        <input type="color" bind:value={messageBg} />
                    </label>
                    <label>
                        <span>Text Color</span>
                        <input type="color" bind:value={messageColor} />
                    </label>
                </div>
            </div>

            <div class="actions-bar">
                <MaterialButton variant="contained" icon="play" on:click={triggerMessage} disabled={!messageText.trim()}>
                    Show Live Message
                </MaterialButton>
                <MaterialButton variant="outlined" icon="clear" red on:click={() => clearLiveMessage()} disabled={!liveMessage}>
                    Clear Message
                </MaterialButton>
            </div>
        {:else if activeTab === "props"}
            <p class="hint">Props stay pinned on the dedicated Props Layer independently of normal slides and overlays (ideal for logos, broadcast bugs, and persistent badges).</p>
            <div class="props-grid">
                {#each overlayEntries as [id, ov]}
                    {@const active = liveProps.includes(id)}
                    <button class="prop-card" class:active on:click={() => toggleProp(id)}>
                        <span class="prop-dot" style="background: {ov.color || '#f59e0b'};" />
                        <span class="prop-name">{ov.name || id}</span>
                        <span class="prop-status">{active ? "PINNED" : "Pin"}</span>
                    </button>
                {:else}
                    <p class="hint">No Overlays created yet. Create an Overlay in the Drawer to pin it as a persistent Prop.</p>
                {/each}
            </div>
            <div class="actions-bar">
                <MaterialButton variant="outlined" icon="clear" red on:click={() => clearProps()} disabled={!liveProps.length}>
                    Clear All Props
                </MaterialButton>
            </div>
        {:else if activeTab === "mask"}
            <div class="presets-row">
                {#each presetsList as preset}
                    <button class="preset-chip" class:active={liveMask?.id === preset.id} on:click={() => applyMaskPreset(preset)}>
                        {preset.name}
                    </button>
                {/each}
            </div>

            <div class="form-grid">
                <label>
                    <span>Shape</span>
                    <select bind:value={customShape}>
                        <option value="letterbox">Letterbox / Inset</option>
                        <option value="rounded">Rounded Frame</option>
                        <option value="ellipse">Ellipse / Oval</option>
                        <option value="vignette">Soft Vignette</option>
                        <option value="custom">Custom CSS Polygon</option>
                    </select>
                </label>

                <label>
                    <span>Opacity ({Math.round(opacity * 100)}%)</span>
                    <input type="range" min="0.1" max="1" step="0.05" bind:value={opacity} />
                </label>

                <label>
                    <span>Feather / Blur ({feather}px)</span>
                    <input type="range" min="0" max="50" bind:value={feather} />
                </label>

                <label class="inline-check">
                    <input type="checkbox" bind:checked={inverted} />
                    <span>Invert Mask</span>
                </label>

                {#if customShape !== "vignette" && customShape !== "custom"}
                    <label><span>Top Inset ({insetTop}%)</span><input type="range" min="0" max="40" bind:value={insetTop} /></label>
                    <label><span>Bottom Inset ({insetBottom}%)</span><input type="range" min="0" max="40" bind:value={insetBottom} /></label>
                    <label><span>Left Inset ({insetLeft}%)</span><input type="range" min="0" max="40" bind:value={insetLeft} /></label>
                    <label><span>Right Inset ({insetRight}%)</span><input type="range" min="0" max="40" bind:value={insetRight} /></label>
                {/if}

                {#if customShape === "rounded"}
                    <label><span>Corner Radius ({borderRadius}px)</span><input type="range" min="0" max="200" bind:value={borderRadius} /></label>
                {/if}

                {#if customShape === "custom"}
                    <label class="full">
                        <span>CSS Polygon Clip-Path</span>
                        <input type="text" bind:value={customClipPath} />
                    </label>
                {/if}
            </div>

            <div class="actions-bar">
                <MaterialButton variant="contained" icon="check" on:click={applyCustomMask}>
                    Apply Mask Live
                </MaterialButton>
                <MaterialButton variant="outlined" icon="clear" red on:click={() => clearOutputMask()} disabled={!liveMask}>
                    Remove Mask
                </MaterialButton>
            </div>
        {:else if activeTab === "announcement"}
            <p class="hint">
                Run an independent presentation on the <strong>Announcement Layer</strong> (e.g., Lobby/Side Screen via Audience Looks) without interrupting the primary Slide Layer.
            </p>

            {#if currentShowObj && announcementLayoutRef.length}
                <div class="announce-box">
                    <div class="announce-info">
                        <strong>Active Show:</strong> {currentShowObj.name} ({announcementLayoutRef.length} slide{announcementLayoutRef.length > 1 ? "s" : ""})
                    </div>
                    <div class="actions-bar">
                        <MaterialButton variant="contained" icon="play" on:click={() => sendAnnouncementIndex(0)}>
                            Start on Announcement Layer
                        </MaterialButton>
                        <MaterialButton variant="outlined" icon="previous" on:click={() => stepAnnouncement(-1)} disabled={!liveAnnouncement}>
                            Prev
                        </MaterialButton>
                        <MaterialButton variant="outlined" icon="next" on:click={() => stepAnnouncement(1)} disabled={!liveAnnouncement}>
                            Next
                        </MaterialButton>
                        <MaterialButton variant="outlined" icon="clear" red on:click={() => clearAnnouncementSlide()} disabled={!liveAnnouncement}>
                            Clear
                        </MaterialButton>
                    </div>
                </div>
            {:else}
                <p class="hint">Select any Show in the main window first, then send it to the Announcement Layer here.</p>
                {#if liveAnnouncement}
                    <div class="actions-bar">
                        <MaterialButton variant="outlined" icon="previous" on:click={() => stepAnnouncement(-1)}>Prev</MaterialButton>
                        <MaterialButton variant="outlined" icon="next" on:click={() => stepAnnouncement(1)}>Next</MaterialButton>
                        <MaterialButton variant="outlined" icon="clear" red on:click={() => clearAnnouncementSlide()}>Clear Announcement</MaterialButton>
                    </div>
                {/if}
            {/if}
        {/if}
    </div>
</div>

<style>
    .hub {
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-width: 640px;
        max-width: 86vw;
    }

    .tabs {
        display: flex;
        gap: 6px;
        border-bottom: 1px solid var(--primary-lighter);
        padding-bottom: 10px;
    }

    .tabs button {
        display: flex;
        align-items: center;
        gap: 7px;
        padding: 8px 13px;
        border-radius: 7px;
        border: 1px solid transparent;
        background: var(--primary-darker);
        color: var(--text);
        cursor: pointer;
        font-size: 0.85em;
        font-weight: 600;
    }

    .tabs button.active {
        border-color: var(--secondary);
        background: rgba(59, 130, 246, 0.16);
    }

    .dot-live {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #ef4444;
    }

    .panel {
        display: flex;
        flex-direction: column;
        gap: 14px;
    }

    .hint {
        margin: 0;
        font-size: 0.85em;
        opacity: 0.78;
        line-height: 1.4;
    }

    .form-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
    }

    .form-grid label {
        display: flex;
        flex-direction: column;
        gap: 5px;
        font-size: 0.82em;
    }

    .form-grid label.full {
        grid-column: 1 / -1;
    }

    .form-grid input[type="text"],
    .form-grid input[type="number"],
    .form-grid select {
        background: var(--primary-darker);
        color: var(--text);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        padding: 8px 10px;
        font-size: 1em;
    }

    .inline-check {
        flex-direction: row !important;
        align-items: center;
        gap: 8px !important;
        padding-top: 16px;
    }

    .color-row {
        display: flex;
        gap: 16px;
        align-items: center;
    }

    .actions-bar {
        display: flex;
        gap: 10px;
        flex-wrap: wrap;
        padding-top: 6px;
    }

    .props-grid {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
        max-height: 250px;
        overflow-y: auto;
    }

    .prop-card {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 10px;
        border-radius: 7px;
        background: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        color: var(--text);
        cursor: pointer;
        text-align: left;
    }

    .prop-card.active {
        border-color: #10b981;
        background: rgba(16, 185, 129, 0.16);
    }

    .prop-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        flex-shrink: 0;
    }

    .prop-name {
        flex: 1;
        font-size: 0.85em;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .prop-status {
        font-size: 0.72em;
        font-weight: 700;
        opacity: 0.8;
    }

    .presets-row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    .preset-chip {
        padding: 6px 11px;
        border-radius: 999px;
        border: 1px solid var(--primary-lighter);
        background: var(--primary-darker);
        color: var(--text);
        font-size: 0.8em;
        cursor: pointer;
    }

    .preset-chip.active {
        border-color: var(--secondary);
        background: rgba(59, 130, 246, 0.18);
    }

    .announce-box {
        padding: 14px;
        border-radius: 8px;
        background: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .announce-info {
        font-size: 0.9em;
    }
</style>
