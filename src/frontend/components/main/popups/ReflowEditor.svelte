<script lang="ts">
    import { onMount } from "svelte"
    import type { TextAnimationEffect, TextAnimationMode } from "../../../../types/ProFeatures"
    import { activePopup, activeShow, customFonts, showsCache, showTextAnimation } from "../../../stores"
    import { newToast } from "../../../utils/common"
    import { applyReflowToShow, parseReflowDocument, replaceFontInShow, scanMissingFontsInShow, showToReflowDocument } from "../../../utils/proAuthoring"
    import Icon from "../../helpers/Icon.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    let reflowText = ""
    let textareaEl: HTMLTextAreaElement | null = null
    let replaceTargetFont = "CMGSans"

    $: showId = $activeShow?.id && (!$activeShow.type || $activeShow.type === "show") ? $activeShow.id : ""
    $: currentShow = showId ? $showsCache[showId] : null
    $: parsedBlocks = parseReflowDocument(reflowText)
    $: missingFonts = scanMissingFontsInShow(currentShow, $customFonts)

    let animMode: TextAnimationMode = $showTextAnimation.mode
    let animEffect: TextAnimationEffect = $showTextAnimation.effect
    let animStagger = $showTextAnimation.staggerMs
    let animDuration = $showTextAnimation.durationMs

    onMount(() => {
        if (currentShow) {
            reflowText = showToReflowDocument(currentShow)
        }
    })

    function insertSlideBreak() {
        if (!textareaEl) {
            reflowText += "\n---\n"
            return
        }
        const start = textareaEl.selectionStart
        const end = textareaEl.selectionEnd
        reflowText = reflowText.slice(0, start) + "\n---\n" + reflowText.slice(end)
        setTimeout(() => {
            if (!textareaEl) return
            textareaEl.focus()
            textareaEl.selectionStart = textareaEl.selectionEnd = start + 5
        })
    }

    function insertGroupHeader(name: string) {
        if (!textareaEl) {
            reflowText += `\n---\n[${name}]\n`
            return
        }
        const start = textareaEl.selectionStart
        const snippet = `\n[${name}]\n`
        reflowText = reflowText.slice(0, start) + snippet + reflowText.slice(textareaEl.selectionEnd)
    }

    function saveReflow() {
        if (!showId || !currentShow) return
        const updated = applyReflowToShow(currentShow, reflowText)
        showsCache.update((all) => ({ ...all, [showId]: updated }))
        showTextAnimation.set({
            mode: animMode,
            effect: animEffect,
            staggerMs: animStagger,
            durationMs: animDuration
        })
        newToast(`Reflow applied (${parsedBlocks.length} slides)`)
        activePopup.set(null)
    }

    function handleReplaceFont(fromFont: string) {
        if (!showId || !currentShow) return
        const { show: updated, replacements } = replaceFontInShow(currentShow, fromFont, replaceTargetFont)
        if (replacements > 0) {
            showsCache.update((all) => ({ ...all, [showId]: updated }))
            newToast(`Replaced "${fromFont}" → "${replaceTargetFont}" (${replacements} items)`)
        }
    }
</script>

<div class="reflow-root">
    {#if !currentShow}
        <p class="empty">Open a Show in the main window first to use the Reflow Editor, Font Scanner, and Text Animation controls.</p>
    {:else}
        {#if missingFonts.length > 0}
            <div class="font-alert">
                <div class="alert-head">
                    <Icon id="warning" size={1.05} white />
                    <strong>Missing / Unverified Fonts Detected ({missingFonts.length})</strong>
                </div>
                <div class="font-rows">
                    {#each missingFonts as mf}
                        <div class="font-row">
                            <span><code>{mf.font}</code> ({mf.slideCount} slide{mf.slideCount > 1 ? "s" : ""})</span>
                            <div class="font-fix">
                                <select bind:value={replaceTargetFont}>
                                    <option value="CMGSans">CMGSans (Bundled)</option>
                                    <option value="Inter">Inter</option>
                                    <option value="Arial">Arial</option>
                                    <option value="Helvetica">Helvetica</option>
                                    <option value="Georgia">Georgia</option>
                                </select>
                                <MaterialButton variant="outlined" style="font-size: 0.78em;" on:click={() => handleReplaceFont(mf.font)}>
                                    Replace All
                                </MaterialButton>
                            </div>
                        </div>
                    {/each}
                </div>
            </div>
        {/if}

        <div class="toolbar">
            <div class="group-chips">
                <button on:click={insertSlideBreak}>+ Slide Break (---)</button>
                <button on:click={() => insertGroupHeader("Verse")}>[Verse]</button>
                <button on:click={() => insertGroupHeader("Chorus")}>[Chorus]</button>
                <button on:click={() => insertGroupHeader("Bridge")}>[Bridge]</button>
                <button on:click={() => insertGroupHeader("Pre-Chorus")}>[Pre-Chorus]</button>
            </div>
            <span class="slide-count">{parsedBlocks.length} slide{parsedBlocks.length !== 1 ? "s" : ""} detected</span>
        </div>

        <div class="workspace">
            <textarea
                bind:this={textareaEl}
                bind:value={reflowText}
                spellcheck="false"
                placeholder="Type lyrics or sermon points here...&#10;Use [Verse 1] for groups and --- for slide breaks."
            />

            <div class="preview-col">
                <div class="preview-title">Live Slide Outline</div>
                <div class="cards">
                    {#each parsedBlocks as block, i}
                        <div class="mini-slide">
                            <div class="mini-head">
                                <span class="num">#{i + 1}</span>
                                <span class="grp">{block.group}</span>
                            </div>
                            <div class="mini-body">{block.lines.join("\n")}</div>
                        </div>
                    {/each}
                </div>
            </div>
        </div>

        <div class="anim-bar">
            <div class="anim-title">Text Animation (ProPresenter v22 Style)</div>
            <div class="anim-controls">
                <label>
                    <span>Granularity</span>
                    <select bind:value={animMode}>
                        <option value="none">None</option>
                        <option value="line">By Line</option>
                        <option value="word">By Word</option>
                        <option value="character">By Character</option>
                    </select>
                </label>
                <label>
                    <span>Effect</span>
                    <select bind:value={animEffect} disabled={animMode === "none"}>
                        <option value="fade_up">Fade Up</option>
                        <option value="fade_in">Fade In</option>
                        <option value="scale_pop">Scale Pop</option>
                        <option value="slide_left">Slide Left</option>
                        <option value="blur_reveal">Blur Reveal</option>
                        <option value="typewriter">Typewriter</option>
                    </select>
                </label>
                <label>
                    <span>Stagger ({animStagger}ms)</span>
                    <input type="range" min="10" max="200" bind:value={animStagger} disabled={animMode === "none"} />
                </label>
                <label>
                    <span>Duration ({animDuration}ms)</span>
                    <input type="range" min="150" max="1200" step="20" bind:value={animDuration} disabled={animMode === "none"} />
                </label>
            </div>
        </div>

        <div class="footer">
            <MaterialButton variant="outlined" on:click={() => activePopup.set(null)}>Cancel</MaterialButton>
            <MaterialButton variant="contained" icon="save" on:click={saveReflow} disabled={!parsedBlocks.length}>
                Apply Reflow to "{currentShow.name}"
            </MaterialButton>
        </div>
    {/if}
</div>

<style>
    .reflow-root {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-width: 760px;
        max-width: 90vw;
    }

    .empty {
        opacity: 0.7;
        padding: 20px;
        text-align: center;
    }

    .font-alert {
        padding: 10px 12px;
        border-radius: 8px;
        background: rgba(245, 158, 11, 0.14);
        border: 1px solid rgba(245, 158, 11, 0.45);
        display: flex;
        flex-direction: column;
        gap: 8px;
        font-size: 0.84em;
    }

    .alert-head {
        display: flex;
        align-items: center;
        gap: 8px;
        color: #fcd34d;
    }

    .font-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
    }

    .font-fix {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .font-fix select {
        background: var(--primary-darker);
        color: var(--text);
        border: 1px solid var(--primary-lighter);
        border-radius: 5px;
        padding: 4px 6px;
    }

    .toolbar {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
    }

    .group-chips {
        display: flex;
        gap: 6px;
        flex-wrap: wrap;
    }

    .group-chips button {
        padding: 5px 10px;
        border-radius: 6px;
        border: 1px solid var(--primary-lighter);
        background: var(--primary-darker);
        color: var(--text);
        font-size: 0.78em;
        font-weight: 600;
        cursor: pointer;
    }

    .group-chips button:hover {
        border-color: var(--secondary);
    }

    .slide-count {
        font-size: 0.8em;
        opacity: 0.75;
        font-weight: 600;
    }

    .workspace {
        display: grid;
        grid-template-columns: 1.4fr 1fr;
        gap: 12px;
        height: 320px;
    }

    textarea {
        width: 100%;
        height: 100%;
        resize: none;
        background: var(--primary-darker);
        color: var(--text);
        border: 1px solid var(--primary-lighter);
        border-radius: 8px;
        padding: 12px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.9em;
        line-height: 1.5;
    }

    .preview-col {
        display: flex;
        flex-direction: column;
        gap: 6px;
        background: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-radius: 8px;
        padding: 10px;
        overflow: hidden;
    }

    .preview-title {
        font-size: 0.76em;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        opacity: 0.65;
        font-weight: 700;
    }

    .cards {
        display: flex;
        flex-direction: column;
        gap: 6px;
        overflow-y: auto;
        flex: 1;
    }

    .mini-slide {
        padding: 8px;
        border-radius: 6px;
        background: var(--primary);
        border: 1px solid rgba(255, 255, 255, 0.08);
    }

    .mini-head {
        display: flex;
        justify-content: space-between;
        font-size: 0.72em;
        opacity: 0.7;
        margin-bottom: 4px;
    }

    .mini-body {
        font-size: 0.8em;
        white-space: pre-wrap;
        line-height: 1.3;
    }

    .anim-bar {
        padding: 10px 12px;
        border-radius: 8px;
        background: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .anim-title {
        font-size: 0.78em;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        opacity: 0.7;
        font-weight: 700;
    }

    .anim-controls {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 10px;
    }

    .anim-controls label {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: 0.8em;
    }

    .anim-controls select {
        background: var(--primary);
        color: var(--text);
        border: 1px solid var(--primary-lighter);
        border-radius: 5px;
        padding: 6px;
    }

    .footer {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
    }
</style>
