<script lang="ts">
    import type { ColorGradePreset, EdgeBlendConfig, OutputColorGrade, QuadWarpConfig } from "../../../../types/ProFeatures"
    import { outputs } from "../../../stores"
    import { COLOR_GRADE_PRESETS, DEFAULT_COLOR_GRADE, DEFAULT_EDGE_BLEND, DEFAULT_QUAD_WARP, EDGE_BLEND_PRESETS, type EdgeBlendPresetKey } from "../../../utils/projectionMapping"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    $: audienceOutputs = Object.entries($outputs).filter(([, o]) => o && !o.stageOutput)
    let selectedOutputId = ""
    $: if (!selectedOutputId && audienceOutputs.length) selectedOutputId = audienceOutputs[0][0]

    $: currentOut = selectedOutputId ? $outputs[selectedOutputId] : null
    $: warp = currentOut?.quadWarp ? { ...DEFAULT_QUAD_WARP, ...currentOut.quadWarp } : { ...DEFAULT_QUAD_WARP }
    $: edgeBlend = warp.edgeBlend ? { ...DEFAULT_EDGE_BLEND, ...warp.edgeBlend } : { ...DEFAULT_EDGE_BLEND }
    $: grade = currentOut?.colorGrade ? { ...DEFAULT_COLOR_GRADE, ...currentOut.colorGrade } : { ...DEFAULT_COLOR_GRADE }

    type CornerKey = "tl" | "tr" | "br" | "bl"
    const cornerKeys: CornerKey[] = ["tl", "tr", "br", "bl"]
    const cornerInputKeys: CornerKey[] = ["tl", "tr", "bl", "br"]
    const lutEntries = Object.entries(COLOR_GRADE_PRESETS) as [ColorGradePreset, (typeof COLOR_GRADE_PRESETS)[ColorGradePreset]][]
    const edgeBlendPresetEntries = Object.entries(EDGE_BLEND_PRESETS) as [EdgeBlendPresetKey, (typeof EDGE_BLEND_PRESETS)[EdgeBlendPresetKey]][]
    let draggingCorner: CornerKey | null = null
    let stageEl: HTMLDivElement | null = null

    function updateWarp(patch: Partial<QuadWarpConfig>) {
        if (!selectedOutputId) return
        outputs.update((all) => {
            const out = all[selectedOutputId]
            if (!out) return all
            out.quadWarp = { ...DEFAULT_QUAD_WARP, ...(out.quadWarp || {}), ...patch }
            return { ...all }
        })
    }

    function updateCorner(corner: CornerKey, x: number, y: number) {
        const cx = Math.max(-25, Math.min(125, Number(x.toFixed(1))))
        const cy = Math.max(-25, Math.min(125, Number(y.toFixed(1))))
        updateWarp({ enabled: true, [corner]: { x: cx, y: cy } })
    }

    function resetWarp() {
        updateWarp({
            enabled: false,
            showGrid: false,
            tl: { ...DEFAULT_QUAD_WARP.tl },
            tr: { ...DEFAULT_QUAD_WARP.tr },
            br: { ...DEFAULT_QUAD_WARP.br },
            bl: { ...DEFAULT_QUAD_WARP.bl }
        })
    }

    function updateEdgeBlend(patch: Partial<EdgeBlendConfig>) {
        if (!selectedOutputId) return
        outputs.update((all) => {
            const out = all[selectedOutputId]
            if (!out) return all
            const prevWarp = out.quadWarp ? { ...DEFAULT_QUAD_WARP, ...out.quadWarp } : { ...DEFAULT_QUAD_WARP }
            const prevBlend = prevWarp.edgeBlend ? { ...DEFAULT_EDGE_BLEND, ...prevWarp.edgeBlend } : { ...DEFAULT_EDGE_BLEND }
            out.quadWarp = {
                ...prevWarp,
                edgeBlend: { ...prevBlend, ...patch }
            }
            return { ...all }
        })
    }

    function applyEdgeBlendPreset(presetKey: EdgeBlendPresetKey) {
        const preset = EDGE_BLEND_PRESETS[presetKey]
        updateEdgeBlend({ ...preset.config })
    }

    function handlePointerMove(e: PointerEvent) {
        if (!draggingCorner || !stageEl) return
        const rect = stageEl.getBoundingClientRect()
        const x = ((e.clientX - rect.left) / rect.width) * 100
        const y = ((e.clientY - rect.top) / rect.height) * 100
        updateCorner(draggingCorner, x, y)
    }

    function stopDrag() {
        draggingCorner = null
    }

    function updateGrade(patch: Partial<OutputColorGrade>) {
        if (!selectedOutputId) return
        outputs.update((all) => {
            const out = all[selectedOutputId]
            if (!out) return all
            out.colorGrade = { ...DEFAULT_COLOR_GRADE, ...(out.colorGrade || {}), ...patch }
            return { ...all }
        })
    }

    function applyLutPreset(preset: ColorGradePreset) {
        const p = COLOR_GRADE_PRESETS[preset]
        updateGrade({
            enabled: preset !== "none",
            preset,
            brightness: p.brightness,
            contrast: p.contrast,
            saturation: p.saturation,
            hueRotate: p.hueRotate,
            sepia: p.sepia
        })
    }
</script>

<svelte:window on:pointermove={handlePointerMove} on:pointerup={stopDrag} />

<div class="mapping-root">
    <div class="top-row">
        <label class="out-select">
            <span>Target Output</span>
            <select bind:value={selectedOutputId}>
                {#each audienceOutputs as [id, out]}
                    <option value={id}>{out.name || id}</option>
                {/each}
            </select>
        </label>

        <div class="toggles">
            <label class="chk">
                <input type="checkbox" checked={warp.enabled} on:change={(e) => updateWarp({ enabled: e.currentTarget.checked })} />
                <span>Enable 4-Corner Quad Warp</span>
            </label>
            <label class="chk">
                <input type="checkbox" checked={!!warp.showGrid} on:change={(e) => updateWarp({ showGrid: e.currentTarget.checked })} />
                <span>Calibration Grid</span>
            </label>
            <MaterialButton variant="outlined" icon="reset" style="font-size: 0.8em;" on:click={resetWarp}>
                Reset Geometry
            </MaterialButton>
        </div>
    </div>

    <div class="split">
        <!-- Interactive Quad Canvas -->
        <div class="canvas-pane">
            <div class="pane-title">Drag Corners to Warp Output Surface</div>
            <div class="stage" bind:this={stageEl}>
                <svg class="quad-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
                    <polygon
                        points="{warp.tl.x},{warp.tl.y} {warp.tr.x},{warp.tr.y} {warp.br.x},{warp.br.y} {warp.bl.x},{warp.bl.y}"
                        fill="rgba(16, 185, 129, 0.16)"
                        stroke="#10b981"
                        stroke-width="0.9"
                    />
                    <line x1={warp.tl.x} y1={warp.tl.y} x2={warp.br.x} y2={warp.br.y} stroke="rgba(16,185,129,0.4)" stroke-width="0.5" stroke-dasharray="2" />
                    <line x1={warp.tr.x} y1={warp.tr.y} x2={warp.bl.x} y2={warp.bl.y} stroke="rgba(16,185,129,0.4)" stroke-width="0.5" stroke-dasharray="2" />
                    {#if edgeBlend.enabled}
                        {#if edgeBlend.left > 0}
                            <rect x="0" y="0" width={edgeBlend.left} height="100" fill="rgba(245, 158, 11, 0.2)" />
                            <line x1={edgeBlend.left} y1="0" x2={edgeBlend.left} y2="100" stroke="#f59e0b" stroke-width="0.7" stroke-dasharray="2" />
                        {/if}
                        {#if edgeBlend.right > 0}
                            <rect x={100 - edgeBlend.right} y="0" width={edgeBlend.right} height="100" fill="rgba(245, 158, 11, 0.2)" />
                            <line x1={100 - edgeBlend.right} y1="0" x2={100 - edgeBlend.right} y2="100" stroke="#f59e0b" stroke-width="0.7" stroke-dasharray="2" />
                        {/if}
                        {#if edgeBlend.top > 0}
                            <rect x="0" y="0" width="100" height={edgeBlend.top} fill="rgba(245, 158, 11, 0.2)" />
                            <line x1="0" y1={edgeBlend.top} x2="100" y2={edgeBlend.top} stroke="#f59e0b" stroke-width="0.7" stroke-dasharray="2" />
                        {/if}
                        {#if edgeBlend.bottom > 0}
                            <rect x="0" y={100 - edgeBlend.bottom} width="100" height={edgeBlend.bottom} fill="rgba(245, 158, 11, 0.2)" />
                            <line x1="0" y1={100 - edgeBlend.bottom} x2="100" y2={100 - edgeBlend.bottom} stroke="#f59e0b" stroke-width="0.7" stroke-dasharray="2" />
                        {/if}
                    {/if}
                </svg>

                {#each cornerKeys as corner}
                    <div
                        class="handle"
                        class:dragging={draggingCorner === corner}
                        style="left: {warp[corner].x}%; top: {warp[corner].y}%;"
                        role="button"
                        tabindex="0"
                        on:pointerdown={() => (draggingCorner = corner)}
                    >
                        {corner.toUpperCase()}
                    </div>
                {/each}
            </div>

            <div class="corner-inputs">
                {#each cornerInputKeys as corner}
                    <div class="corner-box">
                        <span>{corner.toUpperCase()}</span>
                        <input type="number" step="0.5" value={warp[corner].x} on:change={(e) => updateCorner(corner, Number(e.currentTarget.value), warp[corner].y)} />
                        <input type="number" step="0.5" value={warp[corner].y} on:change={(e) => updateCorner(corner, warp[corner].x, Number(e.currentTarget.value))} />
                    </div>
                {/each}
            </div>
        </div>

        <!-- Output Color Grading & LUT Presets -->
        <div class="grade-pane">
            <div class="pane-title">Non-Destructive Color Grading & LUT Presets</div>

            <label class="chk" style="margin-bottom: 6px;">
                <input type="checkbox" checked={grade.enabled} on:change={(e) => updateGrade({ enabled: e.currentTarget.checked })} />
                <span>Enable Color Grading on Output</span>
            </label>

            <div class="lut-chips">
                {#each lutEntries as [presetKey, preset]}
                    <button
                        class:active={grade.preset === presetKey}
                        on:click={() => applyLutPreset(presetKey)}
                    >
                        {preset.name}
                    </button>
                {/each}
            </div>

            <div class="sliders">
                <label>
                    <span>Brightness ({grade.brightness}%)</span>
                    <input type="range" min="40" max="160" value={grade.brightness} on:input={(e) => updateGrade({ enabled: true, brightness: Number(e.currentTarget.value) })} />
                </label>
                <label>
                    <span>Contrast ({grade.contrast}%)</span>
                    <input type="range" min="40" max="180" value={grade.contrast} on:input={(e) => updateGrade({ enabled: true, contrast: Number(e.currentTarget.value) })} />
                </label>
                <label>
                    <span>Saturation ({grade.saturation}%)</span>
                    <input type="range" min="0" max="200" value={grade.saturation} on:input={(e) => updateGrade({ enabled: true, saturation: Number(e.currentTarget.value) })} />
                </label>
                <label>
                    <span>Hue Shift ({grade.hueRotate}°)</span>
                    <input type="range" min="-180" max="180" value={grade.hueRotate} on:input={(e) => updateGrade({ enabled: true, hueRotate: Number(e.currentTarget.value) })} />
                </label>
                <label>
                    <span>Warmth / Sepia ({grade.sepia}%)</span>
                    <input type="range" min="0" max="100" value={grade.sepia} on:input={(e) => updateGrade({ enabled: true, sepia: Number(e.currentTarget.value) })} />
                </label>
            </div>
        </div>
    </div>

    <!-- Multi-Projector Soft Edge Blending (Pure GPU Compositor) -->
    <div class="blend-pane">
        <div class="blend-header">
            <div class="pane-title">Multi-Projector Edge Blending (4-Edge Soft Blend)</div>
            <label class="chk">
                <input type="checkbox" checked={edgeBlend.enabled} on:change={(e) => updateEdgeBlend({ enabled: e.currentTarget.checked })} />
                <span>Enable Edge Blending</span>
            </label>
        </div>

        <div class="lut-chips">
            {#each edgeBlendPresetEntries as [presetKey, preset]}
                <button
                    class:active={presetKey !== "reset" &&
                        edgeBlend.enabled &&
                        edgeBlend.left === preset.config.left &&
                        edgeBlend.right === preset.config.right &&
                        edgeBlend.top === preset.config.top &&
                        edgeBlend.bottom === preset.config.bottom}
                    on:click={() => applyEdgeBlendPreset(presetKey)}
                >
                    {preset.name}
                </button>
            {/each}
        </div>

        <div class="blend-sliders">
            <label>
                <span>Left Overlap ({edgeBlend.left}%)</span>
                <input type="range" min="0" max="50" step="0.5" value={edgeBlend.left} on:input={(e) => updateEdgeBlend({ enabled: true, left: Number(e.currentTarget.value) })} />
            </label>
            <label>
                <span>Right Overlap ({edgeBlend.right}%)</span>
                <input type="range" min="0" max="50" step="0.5" value={edgeBlend.right} on:input={(e) => updateEdgeBlend({ enabled: true, right: Number(e.currentTarget.value) })} />
            </label>
            <label>
                <span>Top Overlap ({edgeBlend.top}%)</span>
                <input type="range" min="0" max="50" step="0.5" value={edgeBlend.top} on:input={(e) => updateEdgeBlend({ enabled: true, top: Number(e.currentTarget.value) })} />
            </label>
            <label>
                <span>Bottom Overlap ({edgeBlend.bottom}%)</span>
                <input type="range" min="0" max="50" step="0.5" value={edgeBlend.bottom} on:input={(e) => updateEdgeBlend({ enabled: true, bottom: Number(e.currentTarget.value) })} />
            </label>
            <label>
                <span>Gamma Curve ({edgeBlend.gamma.toFixed(2)})</span>
                <input type="range" min="0.5" max="4.0" step="0.05" value={edgeBlend.gamma} on:input={(e) => updateEdgeBlend({ enabled: true, gamma: Number(e.currentTarget.value) })} />
            </label>
            <label>
                <span>Black Level Lift ({edgeBlend.blackLevel}%)</span>
                <input type="range" min="0" max="30" step="0.5" value={edgeBlend.blackLevel} on:input={(e) => updateEdgeBlend({ enabled: true, blackLevel: Number(e.currentTarget.value) })} />
            </label>
        </div>
    </div>
</div>

<style>
    .mapping-root {
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-width: 780px;
        max-width: 92vw;
    }

    .top-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
        padding-bottom: 10px;
        border-bottom: 1px solid var(--primary-lighter);
    }

    .out-select {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.85em;
    }

    .out-select select {
        background: var(--primary-darker);
        color: var(--text);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        padding: 6px 10px;
    }

    .toggles {
        display: flex;
        align-items: center;
        gap: 14px;
    }

    .chk {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 0.84em;
        cursor: pointer;
    }

    .split {
        display: grid;
        grid-template-columns: 1.15fr 1fr;
        gap: 16px;
    }

    .canvas-pane,
    .grade-pane,
    .blend-pane {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 12px;
        border-radius: 8px;
        background: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
    }

    .blend-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
    }

    .blend-sliders {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px 16px;
    }

    .blend-sliders label {
        display: flex;
        flex-direction: column;
        gap: 3px;
        font-size: 0.8em;
    }

    .pane-title {
        font-size: 0.78em;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        opacity: 0.7;
        font-weight: 700;
    }

    .stage {
        position: relative;
        width: 100%;
        aspect-ratio: 16 / 9;
        background: #090d16;
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 6px;
        overflow: visible;
        user-select: none;
    }

    .quad-svg {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
    }

    .handle {
        position: absolute;
        transform: translate(-50%, -50%);
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background: #10b981;
        color: #022c22;
        font-size: 0.65em;
        font-weight: 800;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: grab;
        box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.35);
    }

    .handle.dragging {
        cursor: grabbing;
        background: #f59e0b;
    }

    .corner-inputs {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
    }

    .corner-box {
        display: flex;
        align-items: center;
        gap: 5px;
        font-size: 0.78em;
    }

    .corner-box span {
        width: 24px;
        font-weight: 700;
        opacity: 0.75;
    }

    .corner-box input {
        width: 100%;
        background: var(--primary);
        color: var(--text);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
        padding: 4px 6px;
    }

    .lut-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    .lut-chips button {
        padding: 5px 9px;
        border-radius: 999px;
        border: 1px solid var(--primary-lighter);
        background: var(--primary);
        color: var(--text);
        font-size: 0.76em;
        cursor: pointer;
    }

    .lut-chips button.active {
        border-color: var(--secondary);
        background: rgba(59, 130, 246, 0.18);
    }

    .sliders {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .sliders label {
        display: flex;
        flex-direction: column;
        gap: 3px;
        font-size: 0.8em;
    }
</style>
