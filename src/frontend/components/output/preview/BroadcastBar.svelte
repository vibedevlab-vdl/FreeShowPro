<script lang="ts">
    import { broadcastMode, outLocked, shows } from "../../../stores"
    import { clearStagedPreview, takePreviewToProgram, toggleBroadcastMode } from "../../../utils/proFeatures"
    import Icon from "../../helpers/Icon.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    $: enabled = $broadcastMode.enabled
    $: hasStaged = !!($broadcastMode.stagedSlide || $broadcastMode.stagedBackground)
    $: stagedSlideLabel = $broadcastMode.stagedSlide
        ? $broadcastMode.stagedSlide.id === "temp"
            ? "Scripture Slide"
            : `${$shows[$broadcastMode.stagedSlide.id]?.name || $broadcastMode.stagedSlide.id} #${($broadcastMode.stagedSlide.index ?? 0) + 1}`
        : $broadcastMode.stagedBackground
          ? "Background Media"
          : "Empty PVW"

    function handleTBarInput(e: Event) {
        const val = Number((e.currentTarget as HTMLInputElement).value)
        broadcastMode.update((s) => ({ ...s, tBar: val }))
        if (val >= 98 && hasStaged) {
            takePreviewToProgram("auto")
        }
    }
</script>

<div class="broadcast-bar" class:enabled>
    <div class="bar-top">
        <button class="mode-toggle" class:active={enabled} on:click={() => toggleBroadcastMode()} title="Toggle Broadcast Preview/Program Switcher Mode">
            <span class="led" class:on={enabled} />
            <span>PVW / PGM</span>
        </button>

        {#if enabled}
            <div class="staged-pill" class:ready={hasStaged} title="Staged in Preview Bus">
                <span class="pvw-tag">PVW</span>
                <span class="pvw-label">{stagedSlideLabel}</span>
            </div>
        {:else}
            <span class="instant-hint">Instant Fire Mode</span>
        {/if}
    </div>

    {#if enabled}
        <div class="switcher-controls">
            <MaterialButton
                variant="contained"
                style="flex: 1; padding: 0.32em 0.6em; font-size: 0.8em; background: #dc2626;"
                disabled={$outLocked || !hasStaged}
                title="Instant 0ms Cut PVW → PGM"
                on:click={() => takePreviewToProgram("cut")}
            >
                CUT
            </MaterialButton>
            <MaterialButton
                variant="contained"
                style="flex: 1; padding: 0.32em 0.6em; font-size: 0.8em; background: #059669;"
                disabled={$outLocked || !hasStaged}
                title="Auto Dissolve PVW → PGM ({$broadcastMode.transitionDuration}ms)"
                on:click={() => takePreviewToProgram("auto")}
            >
                AUTO ({$broadcastMode.transitionDuration}ms)
            </MaterialButton>
            <MaterialButton
                variant="outlined"
                style="padding: 0.32em 0.5em; font-size: 0.8em;"
                disabled={!hasStaged}
                title="Clear Staged Preview"
                on:click={() => clearStagedPreview()}
            >
                <Icon id="close" size={0.85} white />
            </MaterialButton>
        </div>

        <div class="tbar-row">
            <span class="tbar-label">T-BAR</span>
            <input
                type="range"
                min="0"
                max="100"
                value={$broadcastMode.tBar}
                disabled={$outLocked || !hasStaged}
                on:input={handleTBarInput}
                title="Drag to 100% to execute transition PVW → PGM"
            />
        </div>
    {/if}
</div>

<style>
    .broadcast-bar {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding: 6px 8px;
        margin: 4px 5px 2px;
        border-radius: 8px;
        background: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
    }

    .broadcast-bar.enabled {
        border-color: rgba(16, 185, 129, 0.55);
    }

    .bar-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
    }

    .mode-toggle {
        display: flex;
        align-items: center;
        gap: 6px;
        background: rgba(255, 255, 255, 0.06);
        color: var(--text);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        padding: 4px 8px;
        font-size: 0.74em;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
    }

    .mode-toggle.active {
        border-color: #10b981;
        background: rgba(16, 185, 129, 0.16);
        color: #6ee7b7;
    }

    .led {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: #64748b;
    }
    .led.on {
        background: #10b981;
        box-shadow: 0 0 6px #10b981;
    }

    .instant-hint {
        font-size: 0.72em;
        opacity: 0.55;
    }

    .staged-pill {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 0.74em;
        padding: 3px 7px;
        border-radius: 5px;
        background: rgba(255, 255, 255, 0.04);
        min-width: 0;
        flex: 1;
    }

    .staged-pill.ready {
        background: rgba(16, 185, 129, 0.14);
        border: 1px solid rgba(16, 185, 129, 0.4);
    }

    .pvw-tag {
        font-weight: 800;
        font-size: 0.85em;
        color: #34d399;
    }

    .pvw-label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        opacity: 0.9;
    }

    .switcher-controls {
        display: flex;
        gap: 5px;
        align-items: center;
    }

    .tbar-row {
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .tbar-label {
        font-size: 0.68em;
        font-weight: 700;
        opacity: 0.65;
        letter-spacing: 0.05em;
    }

    .tbar-row input[type="range"] {
        flex: 1;
        accent-color: #10b981;
        cursor: pointer;
    }
</style>
