<script lang="ts">
    import { onMount } from "svelte"
    import type { LayerKey } from "../../../../types/ProFeatures"
    import { activeAudienceLook, audienceLooks, maskPresets, outputs, styles, volunteerSafeMode } from "../../../stores"
    import {
        ALL_8_LAYERS,
        applyAudienceLook,
        createAudienceLook,
        createDefaultLayerState,
        deleteAudienceLook,
        ensureAudienceLooks,
        ensureMaskPresets,
        isVolunteerRestricted
    } from "../../../utils/proFeatures"
    import Icon from "../../helpers/Icon.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    let selectedLookId = ""
    let newLookName = ""
    let newLookColor = "#3b82f6"

    onMount(() => {
        ensureMaskPresets()
        const looks = ensureAudienceLooks()
        selectedLookId = $activeAudienceLook && looks[$activeAudienceLook] ? $activeAudienceLook : Object.keys(looks)[0] || ""
    })

    $: looksList = Object.values($audienceLooks)
    $: audienceOutputs = Object.entries($outputs).filter(([, o]) => o && !o.stageOutput)
    $: selectedLook = selectedLookId ? $audienceLooks[selectedLookId] : null
    $: masksList = Object.values($maskPresets)
    $: stylesList = Object.entries($styles).filter(([id]) => !id.startsWith("look_"))
    $: editRestricted = isVolunteerRestricted("edit", $volunteerSafeMode)

    function handleCreateLook() {
        if (editRestricted) return
        const created = createAudienceLook(newLookName || `Look ${looksList.length + 1}`, newLookColor)
        selectedLookId = created.id
        newLookName = ""
    }

    function toggleOutputLayer(outputId: string, layerKey: LayerKey) {
        if (editRestricted || !selectedLook) return
        const lookId = selectedLook.id
        audienceLooks.update((all) => {
            const look = all[lookId]
            if (!look) return all
            if (!look.outputs[outputId]) {
                look.outputs[outputId] = { layers: createDefaultLayerState(), styleId: $outputs[outputId]?.style || "" }
            }
            look.outputs[outputId].layers[layerKey] = !look.outputs[outputId].layers[layerKey]
            return { ...all }
        })
    }

    function updateOutputStyle(outputId: string, styleId: string) {
        if (editRestricted || !selectedLook) return
        const lookId = selectedLook.id
        audienceLooks.update((all) => {
            const look = all[lookId]
            if (!look) return all
            if (!look.outputs[outputId]) {
                look.outputs[outputId] = { layers: createDefaultLayerState(), styleId }
            } else {
                look.outputs[outputId].styleId = styleId
            }
            return { ...all }
        })
    }

    function updateOutputMask(outputId: string, maskId: string) {
        if (editRestricted || !selectedLook) return
        const lookId = selectedLook.id
        audienceLooks.update((all) => {
            const look = all[lookId]
            if (!look) return all
            if (!look.outputs[outputId]) {
                look.outputs[outputId] = { layers: createDefaultLayerState(), maskId }
            } else {
                look.outputs[outputId].maskId = maskId
            }
            return { ...all }
        })
    }

    function handleDelete(lookId: string) {
        if (editRestricted) return
        deleteAudienceLook(lookId)
        const remaining = Object.keys($audienceLooks)
        selectedLookId = remaining[0] || ""
    }
</script>

<div class="looks-container">
    <div class="sidebar">
        <div class="section-title">Audience Looks</div>
        <div class="looks-list">
            {#each looksList as look}
                <div
                    class="look-item"
                    class:selected={selectedLookId === look.id}
                    class:live={$activeAudienceLook === look.id}
                    role="button"
                    tabindex="0"
                    on:click={() => (selectedLookId = look.id)}
                    on:keydown={(e) => e.key === "Enter" && (selectedLookId = look.id)}
                >
                    <span class="dot" style="background: {look.color || '#3b82f6'};" />
                    <span class="look-name">{look.name}</span>
                    {#if $activeAudienceLook === look.id}
                        <span class="live-badge">LIVE</span>
                    {/if}
                </div>
            {/each}
        </div>

        {#if !editRestricted}
            <div class="create-box">
                <input type="text" bind:value={newLookName} placeholder="New Look name..." on:keydown={(e) => e.key === "Enter" && handleCreateLook()} />
                <div class="create-row">
                    <input type="color" bind:value={newLookColor} class="color-picker" title="Look color" />
                    <MaterialButton variant="outlined" icon="add" on:click={handleCreateLook} style="flex: 1;">
                        Add Look
                    </MaterialButton>
                </div>
            </div>
        {/if}
    </div>

    <div class="matrix-pane">
        {#if selectedLook}
            <div class="matrix-header">
                <div>
                    <h3 style="margin: 0; display: flex; align-items: center; gap: 8px;">
                        <span class="dot" style="background: {selectedLook.color || '#3b82f6'};" />
                        {selectedLook.name}
                    </h3>
                    {#if selectedLook.description}
                        <p class="desc">{selectedLook.description}</p>
                    {/if}
                </div>
                <div class="header-actions">
                    <MaterialButton variant="contained" icon="play" on:click={() => applyAudienceLook(selectedLookId)}>
                        {$activeAudienceLook === selectedLookId ? "Re-Apply Live" : "Make Live"}
                    </MaterialButton>
                    {#if !editRestricted && looksList.length > 1}
                        <MaterialButton variant="outlined" icon="delete" red on:click={() => handleDelete(selectedLookId)} title="Delete Look" />
                    {/if}
                </div>
            </div>

            <div class="matrix-scroll">
                <table class="look-matrix">
                    <thead>
                        <tr>
                            <th>Output Screen</th>
                            {#each ALL_8_LAYERS as layer}
                                <th title={layer.description}>
                                    <div class="th-layer">
                                        <Icon id={layer.icon} size={0.85} white />
                                        <span>{layer.label}</span>
                                    </div>
                                </th>
                            {/each}
                            <th>Style Override</th>
                            <th>Mask Preset</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each audienceOutputs as [outId, out]}
                            {@const cfg = selectedLook?.outputs?.[outId] || { layers: createDefaultLayerState(), styleId: out.style || "", maskId: "" }}
                            <tr>
                                <td class="out-cell">
                                    <span class="out-dot" style="background: {out.color || 'var(--secondary)'};" />
                                    <span>{out.name || outId}</span>
                                </td>
                                {#each ALL_8_LAYERS as layer}
                                    {@const isOn = cfg.layers?.[layer.key] !== false}
                                    <td class="toggle-cell">
                                        <button
                                            class="layer-pill"
                                            class:active={isOn}
                                            disabled={editRestricted}
                                            title="{out.name}: {layer.label} ({isOn ? 'ON' : 'OFF'})"
                                            on:click={() => toggleOutputLayer(outId, layer.key)}
                                        >
                                            {isOn ? "ON" : "OFF"}
                                        </button>
                                    </td>
                                {/each}
                                <td>
                                    <select
                                        class="cell-select"
                                        disabled={editRestricted}
                                        value={cfg.styleId || ""}
                                        on:change={(e) => updateOutputStyle(outId, e.currentTarget.value)}
                                    >
                                        <option value="">Keep Current</option>
                                        {#each stylesList as [sId, st]}
                                            <option value={sId}>{st.name || sId}</option>
                                        {/each}
                                    </select>
                                </td>
                                <td>
                                    <select
                                        class="cell-select"
                                        disabled={editRestricted}
                                        value={cfg.maskId || ""}
                                        on:change={(e) => updateOutputMask(outId, e.currentTarget.value)}
                                    >
                                        <option value="">No Mask</option>
                                        {#each masksList as m}
                                            <option value={m.id}>{m.name}</option>
                                        {/each}
                                    </select>
                                </td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        {:else}
            <p class="empty">Select or create an Audience Look to configure 8-layer routing per output.</p>
        {/if}
    </div>
</div>

<style>
    .looks-container {
        display: flex;
        gap: 16px;
        min-width: 780px;
        max-width: 92vw;
        min-height: 420px;
    }

    .sidebar {
        width: 230px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        border-right: 1px solid var(--primary-lighter);
        padding-right: 14px;
    }

    .section-title {
        font-size: 0.8em;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        opacity: 0.7;
        font-weight: 600;
    }

    .looks-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
        flex: 1;
        overflow-y: auto;
    }

    .look-item {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 9px 10px;
        border-radius: 6px;
        background: var(--primary-darker);
        border: 1px solid transparent;
        cursor: pointer;
        font-size: 0.88em;
        transition: 0.15s ease;
    }
    .look-item:hover {
        border-color: var(--primary-lighter);
    }
    .look-item.selected {
        border-color: var(--secondary);
        background: rgba(59, 130, 246, 0.16);
    }

    .look-name {
        flex: 1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .dot,
    .out-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
        flex-shrink: 0;
    }

    .live-badge {
        font-size: 0.68em;
        font-weight: 700;
        padding: 2px 6px;
        border-radius: 999px;
        background: #ef4444;
        color: #fff;
        letter-spacing: 0.04em;
    }

    .create-box {
        display: flex;
        flex-direction: column;
        gap: 6px;
        padding-top: 8px;
        border-top: 1px solid var(--primary-lighter);
    }

    .create-box input[type="text"] {
        background: var(--primary-darker);
        color: var(--text);
        border: 1px solid var(--primary-lighter);
        border-radius: 5px;
        padding: 7px 9px;
        font-size: 0.85em;
    }

    .create-row {
        display: flex;
        gap: 6px;
        align-items: center;
    }

    .color-picker {
        width: 34px;
        height: 32px;
        border: none;
        background: transparent;
        cursor: pointer;
    }

    .matrix-pane {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-width: 0;
    }

    .matrix-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
    }

    .desc {
        margin: 4px 0 0;
        font-size: 0.82em;
        opacity: 0.72;
    }

    .header-actions {
        display: flex;
        gap: 8px;
        align-items: center;
    }

    .matrix-scroll {
        overflow-x: auto;
        border: 1px solid var(--primary-lighter);
        border-radius: 8px;
        background: var(--primary-darker);
    }

    .look-matrix {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.82em;
    }

    .look-matrix th,
    .look-matrix td {
        padding: 8px 6px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.06);
        text-align: center;
    }

    .look-matrix th {
        background: rgba(255, 255, 255, 0.03);
        font-weight: 600;
        font-size: 0.88em;
    }

    .th-layer {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
    }

    .out-cell {
        display: flex;
        align-items: center;
        gap: 8px;
        text-align: left !important;
        font-weight: 600;
        white-space: nowrap;
        padding-left: 10px !important;
    }

    .layer-pill {
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: rgba(255, 255, 255, 0.05);
        color: rgba(255, 255, 255, 0.5);
        border-radius: 5px;
        padding: 4px 8px;
        font-size: 0.78em;
        font-weight: 700;
        cursor: pointer;
        min-width: 40px;
    }

    .layer-pill.active {
        background: rgba(16, 185, 129, 0.2);
        border-color: #10b981;
        color: #6ee7b7;
    }

    .layer-pill:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    .cell-select {
        background: var(--primary);
        color: var(--text);
        border: 1px solid var(--primary-lighter);
        border-radius: 5px;
        padding: 4px 6px;
        font-size: 0.9em;
        max-width: 130px;
    }

    .empty {
        opacity: 0.65;
        text-align: center;
        margin: auto;
    }
</style>
