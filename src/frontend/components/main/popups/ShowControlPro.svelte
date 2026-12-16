<script lang="ts">
    import { onDestroy, onMount } from "svelte"
    import { uid } from "uid"
    import { Main } from "../../../../types/IPC/Main"
    import type { DmxScene, FailoverRole, FailoverStatus } from "../../../../types/ProFeatures"
    import { requestMain } from "../../../IPC/main"
    import { activeAudienceLook, artnetConfig, dmxScenes, failoverConfig, outputs, special } from "../../../stores"
    import { applyAudioProPreset, AUDIO_PRO_PRESETS } from "../../../utils/audioPresetsPro"
    import { newToast } from "../../../utils/common"
    import { attachPrimaryFailoverAutoPush, detachPrimaryFailoverAutoPush } from "../../../utils/liveSyncBridge"
    import Icon from "../../helpers/Icon.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    type TabId = "dmx" | "failover" | "audio" | "companion"
    let activeTab: TabId = "dmx"

    // DMX state
    let dmxListenState = false
    let lastDmxRx: { universe: number; channels: number[]; timestamp: number; from: string } | null = null
    let newSceneName = ""
    let ch1 = 255
    let ch2 = 200
    let ch3 = 120
    let ch4 = 255

    // Failover state
    let failoverStatus: FailoverStatus = {
        role: "off",
        active: false,
        peerAlive: false,
        lastHeartbeatAt: 0,
        packetsSent: 0,
        packetsReceived: 0,
        failoverTriggered: false
    }
    let pollTimer: ReturnType<typeof setInterval> | null = null

    async function pollStatuses() {
        try {
            const dmx = await requestMain(Main.PRO_DMX_STATUS)
            if (dmx) {
                dmxListenState = dmx.listening
                lastDmxRx = dmx.lastReceived
            }
            const fo = await requestMain(Main.PRO_FAILOVER_STATUS)
            if (fo) failoverStatus = fo
        } catch {
            // running in non-electron test/preview
        }
    }

    onMount(() => {
        pollStatuses()
        pollTimer = setInterval(pollStatuses, 1200)
    })

    onDestroy(() => {
        if (pollTimer) clearInterval(pollTimer)
    })

    async function fireDmxScene(scene: DmxScene) {
        const res = await requestMain(Main.PRO_DMX_SEND, {
            config: { ...$artnetConfig, universe: scene.universe },
            channels: scene.channels
        })
        if (res?.success) newToast(`Art-Net DMX sent: ${scene.name} (Universe ${scene.universe})`)
        else newToast(res?.error || "Art-Net send error")
    }

    async function sendManualFaders() {
        const res = await requestMain(Main.PRO_DMX_SEND, {
            config: $artnetConfig,
            channels: { 1: ch1, 2: ch2, 3: ch3, 4: ch4 }
        })
        if (res?.success) newToast(`Art-Net Universe ${$artnetConfig.universe} updated`)
    }

    function saveNewScene() {
        const id = "dmx_" + uid(5)
        const scene: DmxScene = {
            id,
            name: newSceneName.trim() || `Lighting Cue ${Object.keys($dmxScenes).length + 1}`,
            universe: $artnetConfig.universe,
            channels: { 1: ch1, 2: ch2, 3: ch3, 4: ch4 },
            color: "#3b82f6"
        }
        dmxScenes.update((all) => ({ ...all, [id]: scene }))
        newSceneName = ""
    }

    async function toggleDmxListen() {
        const next = !dmxListenState
        const res = await requestMain(Main.PRO_DMX_LISTEN, { enabled: next, port: $artnetConfig.port || 6454 })
        dmxListenState = !!res?.listening
        artnetConfig.update((c) => ({ ...c, listenEnabled: dmxListenState }))
    }

    async function applyFailoverRole(role: FailoverRole) {
        failoverConfig.update((c) => ({ ...c, role }))
        const res = await requestMain(Main.PRO_FAILOVER_CONFIG, { ...$failoverConfig, role })
        if (res) failoverStatus = res
        if (role === "primary") {
            attachPrimaryFailoverAutoPush((snapshot) => {
                requestMain(Main.PRO_FAILOVER_PUSH, { snapshot }).catch(() => {})
            })
        } else {
            detachPrimaryFailoverAutoPush()
        }
        newToast(`Hot-Standby Failover: ${role.toUpperCase()}`)
    }

    async function pushSnapshotNow() {
        const ok = await requestMain(Main.PRO_FAILOVER_PUSH, {
            snapshot: {
                activeAudienceLook: $activeAudienceLook,
                outputs: $outputs,
                sentAt: Date.now()
            }
        })
        if (ok) newToast("Live show snapshot pushed to Backup node")
    }

    function restoreFromFailoverSnapshot() {
        if (!failoverStatus.lastSnapshot?.outputs) return
        outputs.set(failoverStatus.lastSnapshot.outputs)
        newToast("Backup took over live state from Primary snapshot!")
    }
</script>

<div class="sc-root">
    <div class="tabs">
        <button class:active={activeTab === "dmx"} on:click={() => (activeTab = "dmx")}>
            <Icon id="light" size={0.95} white />
            <span>Art-Net DMX Lighting</span>
        </button>
        <button class:active={activeTab === "failover"} on:click={() => (activeTab = "failover")}>
            <Icon id="cloud_sync" size={0.95} white />
            <span>Hot-Standby Failover</span>
            {#if failoverStatus.active}<span class="dot-on" />{/if}
        </button>
        <button class:active={activeTab === "audio"} on:click={() => (activeTab = "audio")}>
            <Icon id="audio" size={0.95} white />
            <span>Audio Stems & Import</span>
        </button>
        <button class:active={activeTab === "companion"} on:click={() => (activeTab = "companion")}>
            <Icon id="companion" size={0.95} white />
            <span>Companion / OSC Pro API</span>
        </button>
    </div>

    {#if activeTab === "dmx"}
        <div class="grid-2">
            <div class="card">
                <h4>Art-Net 4 Network Config (UDP)</h4>
                <div class="field-row">
                    <label><span>Target IP / Broadcast</span><input type="text" bind:value={$artnetConfig.targetIp} /></label>
                    <label><span>Port</span><input type="number" bind:value={$artnetConfig.port} /></label>
                    <label><span>Universe</span><input type="number" min="0" max="32767" bind:value={$artnetConfig.universe} /></label>
                </div>

                <h4>Quick 4-Channel DMX Faders (Ch 1–4)</h4>
                <div class="faders">
                    <label><span>Ch 1 (Dimmer: {ch1})</span><input type="range" min="0" max="255" bind:value={ch1} /></label>
                    <label><span>Ch 2 (Red/Warm: {ch2})</span><input type="range" min="0" max="255" bind:value={ch2} /></label>
                    <label><span>Ch 3 (Green/Cool: {ch3})</span><input type="range" min="0" max="255" bind:value={ch3} /></label>
                    <label><span>Ch 4 (Blue/Master: {ch4})</span><input type="range" min="0" max="255" bind:value={ch4} /></label>
                </div>

                <div class="btn-row">
                    <MaterialButton variant="contained" icon="play" on:click={sendManualFaders}>Send Art-Net Frame</MaterialButton>
                    <MaterialButton variant="outlined" on:click={toggleDmxListen}>
                        {dmxListenState ? "Stop Bi-Directional RX" : "Listen Bi-Directional RX"}
                    </MaterialButton>
                </div>

                {#if lastDmxRx}
                    <div class="rx-box">
                        RX from <code>{lastDmxRx.from}</code> (Uni {lastDmxRx.universe}): Ch1–4 = [{lastDmxRx.channels.slice(0, 4).join(", ")}]
                    </div>
                {/if}
            </div>

            <div class="card">
                <h4>DMX Lighting Scenes</h4>
                <div class="scene-list">
                    {#each Object.values($dmxScenes) as scene}
                        <button class="scene-btn" on:click={() => fireDmxScene(scene)}>
                            <span class="dot" style="background: {scene.color || '#3b82f6'};" />
                            <span class="s-name">{scene.name}</span>
                            <span class="s-meta">Uni {scene.universe}</span>
                        </button>
                    {/each}
                </div>
                <div class="add-scene">
                    <input type="text" bind:value={newSceneName} placeholder="Save current faders as scene..." />
                    <MaterialButton variant="outlined" icon="add" on:click={saveNewScene}>Save</MaterialButton>
                </div>
            </div>
        </div>
    {:else if activeTab === "failover"}
        <div class="card">
            <h4>Primary ↔ Hot-Standby Backup Redundancy (LAN UDP)</h4>
            <div class="role-pills">
                <button class:active={$failoverConfig.role === "off"} on:click={() => applyFailoverRole("off")}>Disabled</button>
                <button class:active={$failoverConfig.role === "primary"} on:click={() => applyFailoverRole("primary")}>Primary Node (Sender)</button>
                <button class:active={$failoverConfig.role === "backup"} on:click={() => applyFailoverRole("backup")}>Hot-Standby Backup (Receiver)</button>
            </div>

            <div class="field-row">
                <label><span>Peer / Broadcast IP</span><input type="text" bind:value={$failoverConfig.targetHost} /></label>
                <label><span>UDP Port</span><input type="number" bind:value={$failoverConfig.port} /></label>
                <label><span>Heartbeat (ms)</span><input type="number" min="200" step="100" bind:value={$failoverConfig.heartbeatMs} /></label>
                <label><span>Failover Timeout (ms)</span><input type="number" min="800" step="200" bind:value={$failoverConfig.timeoutMs} /></label>
            </div>

            <div class="status-grid">
                <div><strong>Role:</strong> {failoverStatus.role.toUpperCase()}</div>
                <div><strong>Engine:</strong> {failoverStatus.active ? "ACTIVE" : "OFF"}</div>
                <div><strong>Peer Heartbeat:</strong> {failoverStatus.peerAlive ? "ONLINE" : "NO SIGNAL"}</div>
                <div><strong>TX / RX Packets:</strong> {failoverStatus.packetsSent} / {failoverStatus.packetsReceived}</div>
            </div>

            {#if failoverStatus.failoverTriggered}
                <div class="failover-alert">
                    <strong>PRIMARY HEARTBEAT LOST!</strong> Backup node is ready for instant takeover.
                    <MaterialButton variant="contained" red on:click={restoreFromFailoverSnapshot}>Takeover Live State Now</MaterialButton>
                </div>
            {/if}

            <div class="btn-row">
                {#if $failoverConfig.role === "primary"}
                    <MaterialButton variant="contained" icon="upload" on:click={pushSnapshotNow}>Push Live Snapshot to Backup</MaterialButton>
                {/if}
                {#if $failoverConfig.role === "backup" && failoverStatus.lastSnapshot}
                    <MaterialButton variant="outlined" icon="reset" on:click={restoreFromFailoverSnapshot}>Apply Last Primary Snapshot</MaterialButton>
                {/if}
            </div>
        </div>
    {:else if activeTab === "audio"}
        <div class="card">
            <h4>Quick Pro Audio Routing, Stems & Auto-Ducking Presets</h4>
            <div class="preset-list">
                {#each AUDIO_PRO_PRESETS as preset}
                    <div class="preset-row">
                        <div class="preset-info">
                            <div class="preset-head">
                                <strong>{preset.name}</strong>
                                <span class="badge">{preset.badge}</span>
                            </div>
                            <p class="hint">{preset.summary}</p>
                        </div>
                        <MaterialButton variant="contained" icon="check" on:click={() => applyAudioProPreset(preset.id)}>
                            Apply
                        </MaterialButton>
                    </div>
                {/each}
            </div>

            <h4 style="margin-top: 8px;">PowerPoint (`.pptx`) Import Options (ProPresenter v22 Parity)</h4>
            <label class="chk-inline">
                <input
                    type="checkbox"
                    checked={!!$special.pptStripBackgrounds}
                    on:change={(e) => special.update((s) => ({ ...s, pptStripBackgrounds: e.currentTarget.checked }))}
                />
                <span>Strip PowerPoint slide backgrounds on import (clean lower-third & transparent overlay mode)</span>
            </label>
        </div>
    {:else if activeTab === "companion"}
        <div class="card">
            <h4>Bitfocus Companion / Stream Deck / OSC / WebSocket Pro Actions</h4>
            <p class="hint">All FreeShow Pro Phase 1–3 actions are directly exposed on FreeShow's native WebSocket/OSC API:</p>
            <div class="api-list">
                <div><code>apply_audience_look</code> — <code>{"{ id: 'look_livestream_lt' }"}</code></div>
                <div><code>set_live_message</code> — <code>{"{ text: 'Nursery #42', position: 'bottom', ticker: true }"}</code></div>
                <div><code>clear_live_message</code> — Clears active Message/Ticker layer</div>
                <div><code>toggle_prop</code> / <code>clear_props</code> — Pin/unpin persistent Props</div>
                <div><code>set_output_mask</code> / <code>clear_output_mask</code> — Control Output Mask layer</div>
                <div><code>broadcast_take_cut</code> / <code>broadcast_take_auto</code> — Trigger PVW → PGM switcher</div>
                <div><code>send_dmx_scene</code> — <code>{"{ id: 'dmx_worship' }"}</code> triggers Art-Net DMX cue</div>
            </div>
        </div>
    {/if}
</div>

<style>
    .sc-root {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-width: 720px;
        max-width: 90vw;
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

    .dot-on {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #10b981;
    }

    .grid-2 {
        display: grid;
        grid-template-columns: 1.2fr 1fr;
        gap: 12px;
    }

    .card {
        padding: 14px;
        border-radius: 8px;
        background: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .card h4 {
        margin: 0;
        font-size: 0.86em;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        opacity: 0.8;
    }

    .field-row {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
        gap: 8px;
    }

    .field-row label,
    .faders label {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: 0.78em;
    }

    .field-row input,
    .add-scene input {
        background: var(--primary);
        color: var(--text);
        border: 1px solid var(--primary-lighter);
        border-radius: 5px;
        padding: 6px 8px;
    }

    .faders {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
    }

    .btn-row {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
    }

    .scene-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
        flex: 1;
    }

    .scene-btn {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 9px 10px;
        border-radius: 6px;
        background: var(--primary);
        border: 1px solid var(--primary-lighter);
        color: var(--text);
        cursor: pointer;
        text-align: left;
    }
    .scene-btn:hover {
        border-color: var(--secondary);
    }

    .dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
    }
    .s-name {
        flex: 1;
        font-size: 0.86em;
        font-weight: 600;
    }
    .s-meta {
        font-size: 0.74em;
        opacity: 0.65;
    }

    .add-scene {
        display: flex;
        gap: 6px;
    }
    .add-scene input {
        flex: 1;
    }

    .rx-box {
        font-size: 0.78em;
        padding: 8px;
        border-radius: 6px;
        background: rgba(16, 185, 129, 0.14);
        border: 1px solid rgba(16, 185, 129, 0.4);
    }

    .role-pills {
        display: flex;
        gap: 8px;
    }

    .role-pills button {
        flex: 1;
        padding: 8px;
        border-radius: 6px;
        border: 1px solid var(--primary-lighter);
        background: var(--primary);
        color: var(--text);
        cursor: pointer;
        font-size: 0.82em;
        font-weight: 600;
    }

    .role-pills button.active {
        border-color: #10b981;
        background: rgba(16, 185, 129, 0.18);
        color: #6ee7b7;
    }

    .status-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
        padding: 10px;
        border-radius: 6px;
        background: var(--primary);
        font-size: 0.84em;
    }

    .failover-alert {
        padding: 12px;
        border-radius: 8px;
        background: rgba(239, 68, 68, 0.18);
        border: 1px solid #ef4444;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        font-size: 0.85em;
    }

    .hint {
        margin: 0;
        font-size: 0.84em;
        opacity: 0.75;
    }

    .api-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        font-size: 0.84em;
        background: var(--primary);
        padding: 12px;
        border-radius: 6px;
    }

    .preset-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .preset-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 10px 12px;
        border-radius: 7px;
        background: var(--primary);
        border: 1px solid var(--primary-lighter);
    }

    .preset-info {
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    .preset-head {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.88em;
    }

    .badge {
        font-size: 0.72em;
        font-weight: 700;
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(59, 130, 246, 0.2);
        color: #93c5fd;
    }

    .chk-inline {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.84em;
        cursor: pointer;
    }
</style>
