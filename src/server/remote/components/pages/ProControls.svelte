<script lang="ts">
    import type { RemoteProMessagePosition } from "../../../../frontend/utils/remoteProProtocol"
    import { send } from "../../util/socket"
    import { proState } from "../../util/stores"

    export let tablet: boolean = false

    let messageText: string = ""
    let messagePosition: RemoteProMessagePosition = "bottom"
    let messageTicker: boolean = false
    let lastSentDmxId: string = ""
    let dmxFeedbackTimer: ReturnType<typeof setTimeout> | null = null

    const positions: { id: RemoteProMessagePosition; label: string }[] = [
        { id: "bottom", label: "Bottom" },
        { id: "top", label: "Top" },
        { id: "center", label: "Center" }
    ]

    function sendProAction(action: string, payload?: any) {
        send("PRO_ACTION", payload !== undefined ? { action, payload } : { action })
    }

    function toggleBroadcast() {
        sendProAction("toggle_broadcast_mode", { enabled: !$proState.broadcastMode.enabled })
    }

    function takeCut() {
        sendProAction("broadcast_take_cut")
    }

    function takeAuto() {
        sendProAction("broadcast_take_auto")
    }

    function applyLook(id: string) {
        sendProAction("apply_audience_look", { id })
    }

    function showLiveMessage() {
        const trimmed = messageText.trim()
        if (!trimmed) return
        sendProAction("set_live_message", {
            text: trimmed,
            position: messagePosition,
            ticker: messageTicker
        })
    }

    function clearLiveMessage() {
        sendProAction("clear_live_message")
    }

    function recallDmxScene(id: string) {
        sendProAction("send_dmx_scene", { id })
        lastSentDmxId = id
        if (dmxFeedbackTimer) clearTimeout(dmxFeedbackTimer)
        dmxFeedbackTimer = setTimeout(() => {
            lastSentDmxId = ""
        }, 1200)
    }

    function onMessageKeydown(e: KeyboardEvent) {
        if (e.key === "Enter") {
            e.preventDefault()
            showLiveMessage()
        }
    }
</script>

<div class="pro-page" class:tablet>
    {#if !tablet}
        <header class="pro-header">
            <div class="pro-brand">
                <img class="pro-icon" src="icon.png" alt="RemoteShowPro" draggable="false" />
                <div class="pro-brand-copy">
                    <span class="pro-title">RemoteShow<span class="pro-cyan">Pro</span></span>
                    <span class="pro-sub">Live Broadcast Controls</span>
                </div>
            </div>
            <span class="vdl-pill">Vibe Dev Lab</span>
        </header>
    {/if}

    <div class="pro-scroll">
        <div class="pro-grid" class:tablet>
            <!-- Broadcast Switcher (PVW / PGM) -->
            <section class="card">
                <div class="card-head">
                    <div class="card-title-row">
                        <span class="section-dot cobalt"></span>
                        <h3>Broadcast Switcher (PVW / PGM)</h3>
                    </div>
                    <span class="status-pill" class:active={$proState.broadcastMode.enabled}>
                        {$proState.broadcastMode.enabled ? "PVW / PGM ON" : "DIRECT LIVE"}
                    </span>
                </div>

                <button type="button" class="toggle-btn" class:enabled={$proState.broadcastMode.enabled} on:click={toggleBroadcast}>
                    <span>{$proState.broadcastMode.enabled ? "Disable Broadcast Mode" : "Enable Broadcast Mode"}</span>
                    <span class="toggle-track" aria-hidden="true">
                        <span class="toggle-thumb"></span>
                    </span>
                </button>

                <div class="take-row">
                    <button type="button" class="take-btn cut" on:click={takeCut}>
                        <span class="take-label">CUT</span>
                        <span class="take-meta">0ms Instant</span>
                    </button>
                    <button type="button" class="take-btn auto" on:click={takeAuto}>
                        <span class="take-label">AUTO</span>
                        <span class="take-meta">Dissolve ({$proState.broadcastMode.transitionDuration}ms)</span>
                    </button>
                </div>

                <div class="switcher-hint" class:staged={$proState.broadcastMode.hasStaged}>
                    {#if $proState.broadcastMode.hasStaged}
                        Preview staged — ready to take to Program
                    {:else}
                        Stage a slide on desktop Preview to take live
                    {/if}
                </div>
            </section>

            <!-- Audience Looks -->
            <section class="card">
                <div class="card-head">
                    <div class="card-title-row">
                        <span class="section-dot cyan"></span>
                        <h3>Audience Looks</h3>
                    </div>
                    <span class="count-badge">{$proState.audienceLooks.length}</span>
                </div>

                {#if $proState.audienceLooks.length}
                    <div class="looks-grid">
                        {#each $proState.audienceLooks as look (look.id)}
                            <button
                                type="button"
                                class="look-btn"
                                class:active={$proState.activeAudienceLook === look.id}
                                on:click={() => applyLook(look.id)}
                            >
                                <span class="swatch" style="background-color: {look.color || '#3b82f6'};"></span>
                                <span class="look-name">{look.name}</span>
                                {#if $proState.activeAudienceLook === look.id}
                                    <span class="active-tag">LIVE</span>
                                {/if}
                            </button>
                        {/each}
                    </div>
                {:else}
                    <div class="empty-note">No Audience Looks configured on desktop.</div>
                {/if}
            </section>

            <!-- Live Messages / Ticker -->
            <section class="card">
                <div class="card-head">
                    <div class="card-title-row">
                        <span class="section-dot cyan"></span>
                        <h3>Live Message / Ticker</h3>
                    </div>
                    {#if $proState.liveMessage}
                        <span class="status-pill live-msg">ON AIR</span>
                    {/if}
                </div>

                {#if $proState.liveMessage}
                    <div class="active-message-banner">
                        <span class="banner-meta">{$proState.liveMessage.position.toUpperCase()}{$proState.liveMessage.ticker ? " · TICKER" : ""}</span>
                        <span class="banner-text">{$proState.liveMessage.text}</span>
                    </div>
                {/if}

                <input
                    class="msg-input"
                    type="text"
                    placeholder="Type live alert, nursery code, or ticker..."
                    bind:value={messageText}
                    on:keydown={onMessageKeydown}
                />

                <div class="position-row">
                    {#each positions as pos (pos.id)}
                        <button
                            type="button"
                            class="pos-btn"
                            class:selected={messagePosition === pos.id}
                            on:click={() => (messagePosition = pos.id)}
                        >
                            {pos.label}
                        </button>
                    {/each}
                    <button
                        type="button"
                        class="pos-btn ticker-btn"
                        class:selected={messageTicker}
                        on:click={() => (messageTicker = !messageTicker)}
                    >
                        Ticker
                    </button>
                </div>

                <div class="msg-actions">
                    <button type="button" class="primary-btn" disabled={!messageText.trim()} on:click={showLiveMessage}>
                        Show Message
                    </button>
                    <button type="button" class="danger-outline-btn" on:click={clearLiveMessage}>
                        Clear Message
                    </button>
                </div>
            </section>

            <!-- 8-Layer Quick Clear -->
            <section class="card">
                <div class="card-head">
                    <div class="card-title-row">
                        <span class="section-dot red"></span>
                        <h3>8-Layer Quick Clear</h3>
                    </div>
                </div>

                <div class="clear-grid">
                    <button type="button" class="layer-btn" class:lit={!!$proState.liveMessage} on:click={() => sendProAction("clear_live_message")}>
                        <span>Message</span>
                        {#if $proState.liveMessage}<span class="lit-dot"></span>{/if}
                    </button>
                    <button type="button" class="layer-btn" class:lit={$proState.activePropsCount > 0} on:click={() => sendProAction("clear_props")}>
                        <span>Props{#if $proState.activePropsCount > 0} ({$proState.activePropsCount}){/if}</span>
                        {#if $proState.activePropsCount > 0}<span class="lit-dot"></span>{/if}
                    </button>
                    <button type="button" class="layer-btn" class:lit={$proState.hasActiveMask} on:click={() => sendProAction("clear_output_mask")}>
                        <span>Mask</span>
                        {#if $proState.hasActiveMask}<span class="lit-dot"></span>{/if}
                    </button>
                    <button type="button" class="layer-btn" class:lit={$proState.hasActiveAnnouncement} on:click={() => sendProAction("clear_announcement")}>
                        <span>Announcement</span>
                        {#if $proState.hasActiveAnnouncement}<span class="lit-dot"></span>{/if}
                    </button>
                </div>

                <button type="button" class="clear-all-btn" on:click={() => sendProAction("clear_all")}>
                    Clear All Outputs
                </button>
            </section>

            <!-- Art-Net DMX Scenes -->
            <section class="card">
                <div class="card-head">
                    <div class="card-title-row">
                        <span class="section-dot amber"></span>
                        <h3>Art-Net DMX Scenes</h3>
                    </div>
                    <span class="count-badge">{$proState.dmxScenes.length}</span>
                </div>

                {#if $proState.dmxScenes.length}
                    <div class="dmx-grid">
                        {#each $proState.dmxScenes as scene (scene.id)}
                            <button
                                type="button"
                                class="dmx-btn"
                                class:sent={lastSentDmxId === scene.id}
                                on:click={() => recallDmxScene(scene.id)}
                            >
                                <span class="swatch" style="background-color: {scene.color || '#f59e0b'};"></span>
                                <span class="dmx-name">{scene.name}</span>
                                <span class="dmx-meta">{lastSentDmxId === scene.id ? "SENT" : `U${scene.universe}`}</span>
                            </button>
                        {/each}
                    </div>
                {:else}
                    <div class="empty-note">No Art-Net DMX scenes configured on desktop.</div>
                {/if}
            </section>
        </div>

        <footer class="pro-footer">
            <span>RemoteShowPro · FreeShowPro v1.0.0-beta · Vibe Dev Lab</span>
        </footer>
    </div>
</div>

<style>
    .pro-page {
        display: flex;
        flex-direction: column;
        height: 100%;
        width: 100%;
        background-color: var(--primary-darkest, #0b0e14);
        color: var(--text, #f1f5f9);
        overflow: hidden;
    }

    .pro-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 14px;
        background-color: var(--primary-darker, #111621);
        border-bottom: 1px solid var(--primary-lighter, #242d40);
        flex-shrink: 0;
    }

    .pro-brand {
        display: flex;
        align-items: center;
        gap: 10px;
    }

    .pro-icon {
        width: 34px;
        height: 34px;
        border-radius: 9px;
        flex-shrink: 0;
        box-shadow: 0 3px 12px rgba(59, 130, 246, 0.3);
    }

    .pro-brand-copy {
        display: flex;
        flex-direction: column;
        line-height: 1.15;
    }

    .pro-title {
        font-size: 1.05em;
        font-weight: 700;
        letter-spacing: 0.2px;
    }

    .pro-cyan {
        color: #38bdf8;
        margin-left: 2px;
    }

    .pro-sub {
        font-size: 0.72em;
        color: #94a3b8;
    }

    .vdl-pill {
        font-size: 0.68em;
        font-weight: 600;
        letter-spacing: 0.4px;
        text-transform: uppercase;
        color: #38bdf8;
        background: rgba(56, 189, 248, 0.12);
        border: 1px solid rgba(56, 189, 248, 0.28);
        border-radius: 999px;
        padding: 4px 10px;
        white-space: nowrap;
    }

    .pro-scroll {
        flex: 1;
        overflow-y: auto;
        -webkit-overflow-scrolling: touch;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .pro-grid {
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .pro-grid.tablet {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
        gap: 12px;
        align-items: start;
    }

    .card {
        background-color: var(--primary-darker, #111621);
        border: 1px solid var(--primary-lighter, #242d40);
        border-radius: 14px;
        padding: 14px;
        display: flex;
        flex-direction: column;
        gap: 12px;
    }

    .card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
    }

    .card-title-row {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
    }

    .card-head h3 {
        font-size: 0.92em;
        font-weight: 700;
        letter-spacing: 0.2px;
        color: var(--text, #f1f5f9);
        margin: 0;
    }

    .section-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex-shrink: 0;
    }
    .section-dot.cobalt {
        background: #3b82f6;
        box-shadow: 0 0 8px rgba(59, 130, 246, 0.6);
    }
    .section-dot.cyan {
        background: #38bdf8;
        box-shadow: 0 0 8px rgba(56, 189, 248, 0.6);
    }
    .section-dot.red {
        background: #ef4444;
    }
    .section-dot.amber {
        background: #f59e0b;
    }

    .status-pill {
        font-size: 0.7em;
        font-weight: 700;
        letter-spacing: 0.4px;
        padding: 4px 9px;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.14);
        color: #94a3b8;
        border: 1px solid rgba(148, 163, 184, 0.2);
        white-space: nowrap;
    }
    .status-pill.active {
        background: rgba(34, 197, 94, 0.16);
        color: #4ade80;
        border-color: rgba(34, 197, 94, 0.4);
    }
    .status-pill.live-msg {
        background: rgba(56, 189, 248, 0.16);
        color: #38bdf8;
        border-color: rgba(56, 189, 248, 0.4);
    }

    .count-badge {
        font-size: 0.75em;
        font-weight: 700;
        color: #94a3b8;
        background: var(--primary, #171d2b);
        border: 1px solid var(--primary-lighter, #242d40);
        border-radius: 999px;
        padding: 2px 9px;
    }

    /* Broadcast Switcher */
    .toggle-btn {
        min-height: 46px;
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 14px;
        border-radius: 10px;
        border: 1px solid var(--primary-lighter, #242d40);
        background: var(--primary, #171d2b);
        color: var(--text, #f1f5f9);
        font-family: inherit;
        font-size: 0.92em;
        font-weight: 600;
        cursor: pointer;
        transition: border-color 140ms ease, background-color 140ms ease;
    }
    .toggle-btn.enabled {
        border-color: rgba(59, 130, 246, 0.65);
        background: rgba(59, 130, 246, 0.14);
    }

    .toggle-track {
        width: 42px;
        height: 24px;
        border-radius: 999px;
        background: #334155;
        padding: 3px;
        display: flex;
        align-items: center;
        transition: background-color 140ms ease;
    }
    .toggle-btn.enabled .toggle-track {
        background: #3b82f6;
        justify-content: flex-end;
    }
    .toggle-thumb {
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: #f8fafc;
    }

    .take-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
    }

    .take-btn {
        min-height: 60px;
        border: none;
        border-radius: 12px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        font-family: inherit;
        color: #f8fafc;
        cursor: pointer;
        transition: transform 100ms ease, filter 120ms ease;
    }
    .take-btn:active {
        transform: scale(0.97);
    }
    .take-btn.cut {
        background: linear-gradient(135deg, #dc2626, #b91c1c);
        box-shadow: 0 4px 16px rgba(220, 38, 38, 0.28);
    }
    .take-btn.auto {
        background: linear-gradient(135deg, #3b82f6, #0ea5e9);
        box-shadow: 0 4px 16px rgba(59, 130, 246, 0.3);
    }
    .take-label {
        font-size: 1.15em;
        font-weight: 800;
        letter-spacing: 0.8px;
    }
    .take-meta {
        font-size: 0.72em;
        opacity: 0.88;
    }

    .switcher-hint {
        font-size: 0.78em;
        color: #94a3b8;
        text-align: center;
    }
    .switcher-hint.staged {
        color: #38bdf8;
        font-weight: 600;
    }

    /* Audience Looks & DMX */
    .looks-grid,
    .dmx-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
        gap: 8px;
    }

    .look-btn,
    .dmx-btn {
        min-height: 46px;
        padding: 10px 12px;
        border-radius: 10px;
        border: 1px solid var(--primary-lighter, #242d40);
        background: var(--primary, #171d2b);
        color: var(--text, #f1f5f9);
        font-family: inherit;
        font-size: 0.88em;
        font-weight: 600;
        display: flex;
        align-items: center;
        gap: 8px;
        text-align: left;
        cursor: pointer;
        transition: border-color 140ms ease, background-color 140ms ease, transform 100ms ease;
    }
    .look-btn:active,
    .dmx-btn:active {
        transform: scale(0.98);
    }
    .look-btn.active {
        border-color: #38bdf8;
        background: rgba(59, 130, 246, 0.22);
        box-shadow: 0 0 0 1px rgba(56, 189, 248, 0.35);
    }
    .dmx-btn.sent {
        border-color: #38bdf8;
        background: rgba(56, 189, 248, 0.18);
    }

    .swatch {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        flex-shrink: 0;
    }
    .look-name,
    .dmx-name {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .active-tag {
        font-size: 0.68em;
        font-weight: 800;
        color: #38bdf8;
        letter-spacing: 0.4px;
    }
    .dmx-meta {
        font-size: 0.72em;
        font-weight: 700;
        color: #94a3b8;
        flex-shrink: 0;
    }
    .dmx-btn.sent .dmx-meta {
        color: #38bdf8;
    }

    /* Live Messages */
    .active-message-banner {
        display: flex;
        flex-direction: column;
        gap: 3px;
        padding: 10px 12px;
        border-radius: 10px;
        background: rgba(56, 189, 248, 0.1);
        border: 1px solid rgba(56, 189, 248, 0.3);
    }
    .banner-meta {
        font-size: 0.68em;
        font-weight: 700;
        letter-spacing: 0.5px;
        color: #38bdf8;
    }
    .banner-text {
        font-size: 0.88em;
        color: #f1f5f9;
        word-break: break-word;
    }

    .msg-input {
        width: 100%;
        min-height: 46px;
        padding: 10px 12px;
        border-radius: 10px;
        border: 1px solid var(--primary-lighter, #242d40);
        background: var(--primary-darkest, #0b0e14);
        color: var(--text, #f1f5f9);
        font-family: inherit;
        font-size: 0.95em;
    }
    .msg-input:focus {
        outline: none;
        border-color: #3b82f6;
        box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.28);
    }

    .position-row {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 6px;
    }
    .pos-btn {
        min-height: 44px;
        border-radius: 9px;
        border: 1px solid var(--primary-lighter, #242d40);
        background: var(--primary, #171d2b);
        color: #cbd5e1;
        font-family: inherit;
        font-size: 0.82em;
        font-weight: 600;
        cursor: pointer;
    }
    .pos-btn.selected {
        background: rgba(59, 130, 246, 0.24);
        border-color: #3b82f6;
        color: #f8fafc;
    }
    .pos-btn.ticker-btn.selected {
        background: rgba(56, 189, 248, 0.2);
        border-color: #38bdf8;
        color: #38bdf8;
    }

    .msg-actions {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
    }
    .primary-btn {
        min-height: 46px;
        border: none;
        border-radius: 10px;
        background: linear-gradient(135deg, #3b82f6, #2563eb);
        color: #f8fafc;
        font-family: inherit;
        font-size: 0.9em;
        font-weight: 700;
        cursor: pointer;
    }
    .primary-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
    }
    .danger-outline-btn {
        min-height: 46px;
        border-radius: 10px;
        border: 1px solid rgba(239, 68, 68, 0.45);
        background: rgba(239, 68, 68, 0.12);
        color: #fca5a5;
        font-family: inherit;
        font-size: 0.9em;
        font-weight: 700;
        cursor: pointer;
    }

    /* 8-Layer Quick Clear */
    .clear-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
    }
    .layer-btn {
        min-height: 46px;
        padding: 10px 12px;
        border-radius: 10px;
        border: 1px solid var(--primary-lighter, #242d40);
        background: var(--primary, #171d2b);
        color: var(--text, #f1f5f9);
        font-family: inherit;
        font-size: 0.88em;
        font-weight: 600;
        display: flex;
        align-items: center;
        justify-content: space-between;
        cursor: pointer;
    }
    .layer-btn.lit {
        border-color: rgba(239, 68, 68, 0.55);
        background: rgba(239, 68, 68, 0.16);
    }
    .lit-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #ef4444;
    }
    .clear-all-btn {
        min-height: 48px;
        width: 100%;
        border: none;
        border-radius: 10px;
        background: linear-gradient(135deg, #dc2626, #991b1b);
        color: #f8fafc;
        font-family: inherit;
        font-size: 0.95em;
        font-weight: 800;
        letter-spacing: 0.3px;
        cursor: pointer;
    }

    .empty-note {
        font-size: 0.84em;
        color: #94a3b8;
        padding: 6px 2px;
    }

    .pro-footer {
        text-align: center;
        font-size: 0.72em;
        color: #64748b;
        letter-spacing: 0.35px;
        padding: 6px 0 12px 0;
    }
</style>
