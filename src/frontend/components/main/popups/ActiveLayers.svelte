<script lang="ts">
    import { popupData } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { clone } from "../../helpers/array"
    import { defaultLayers } from "../../helpers/output"
    import InputRow from "../../input/InputRow.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    // TODO: seperate for Overlays/Effects "under slide"?

    // , "!metadata"
    const canonicalOrder = ["background", "!standalone", "slide", "!announcement", "!props", "overlays", "!effects", "!message", "!mask"]

    let activeLayers: string[] = Array.isArray($popupData.active) ? clone($popupData.active) : clone(defaultLayers)

    function updateLayers(next: string[]) {
        activeLayers = canonicalOrder.filter((v) => next.includes(v))

        if ($popupData.trigger) {
            $popupData.trigger(activeLayers)
        }
    }

    function toggleLayer(id: string) {
        if (activeLayers.includes(id)) {
            updateLayers(activeLayers.filter((a) => a !== id))
        } else {
            updateLayers([...activeLayers, id])
        }
    }

    function toggleBackground() {
        if (activeLayers.includes("background")) {
            updateLayers(activeLayers.filter((a) => a !== "background"))
        } else {
            // turning background on: standalone is always on with background
            updateLayers([...activeLayers.filter((a) => a !== "!standalone"), "background"])
        }
    }
</script>

<div class="toggles">
    <!-- Mask & Messages (Top Broadcast Layers) -->
    <div class="layer-group">
        <MaterialButton class="main-toggle" variant="outlined" icon="cropping" showHighlight isActive={!activeLayers.includes("!mask")} on:click={() => toggleLayer("!mask")}>
            Mask Layer
        </MaterialButton>
        <div class="sub-toggles">
            <MaterialButton variant="outlined" icon="message" iconSize={0.9} showHighlight isActive={!activeLayers.includes("!message")} on:click={() => toggleLayer("!message")}>
                Messages
            </MaterialButton>
        </div>
    </div>

    <!-- Overlays + Effects + Props -->
    <div class="layer-group">
        <MaterialButton class="main-toggle" variant="outlined" icon="overlays" showHighlight isActive={activeLayers.includes("overlays")} on:click={() => toggleLayer("overlays")}>
            {translateText("preview.overlays")}
        </MaterialButton>

        <div class="sub-toggles">
            <MaterialButton variant="outlined" icon="effects" iconSize={0.9} showHighlight isActive={!activeLayers.includes("!effects")} on:click={() => toggleLayer("!effects")}>
                {translateText("tabs.effects")}
            </MaterialButton>
            <MaterialButton variant="outlined" icon="star" iconSize={0.9} showHighlight isActive={!activeLayers.includes("!props")} on:click={() => toggleLayer("!props")}>
                Props
            </MaterialButton>
        </div>
    </div>

    <!-- Slide + Announcements -->
    <div class="layer-group">
        <MaterialButton class="main-toggle" variant="outlined" icon="slide" showHighlight isActive={activeLayers.includes("slide")} on:click={() => toggleLayer("slide")}>
            {translateText("preview.slide")}
        </MaterialButton>

        <div class="sub-toggles">
            <MaterialButton variant="outlined" icon="info" iconSize={0.9} showHighlight isActive={!activeLayers.includes("!announcement")} on:click={() => toggleLayer("!announcement")}>
                Announcements
            </MaterialButton>
        </div>
    </div>

    <!-- Background (+ Backdrop/Standalone when off) -->
    <div class="layer-group">
        <MaterialButton class="main-toggle" variant="outlined" icon="image" showHighlight isActive={activeLayers.includes("background")} on:click={toggleBackground}>
            {translateText("preview.background")}
            {#if !activeLayers.includes("background")}
                <span style="font-size: 0.7em;opacity: 0.6;">{translateText("preview.backdrop")}</span>
            {/if}
        </MaterialButton>

        {#if !activeLayers.includes("background")}
            <div class="sub-toggles">
                <InputRow>
                    <!-- <MaterialButton variant="outlined" icon="image" iconSize={0.9} showHighlight disabled>
                    {translateText("preview.backdrop")}
                </MaterialButton> -->
                    <!-- disabled={activeLayers.includes("background")} -->
                    <MaterialButton variant="outlined" icon="image" iconSize={0.9} showHighlight isActive={activeLayers.includes("background") || !activeLayers.includes("!standalone")} on:click={() => toggleLayer("!standalone")}>
                        {translateText("preview.standalone")}
                    </MaterialButton>
                </InputRow>
            </div>
        {/if}
    </div>
</div>

<style>
    .toggles {
        display: flex;
        flex-direction: column;
        gap: 12px;
        width: 100%;
    }

    .layer-group {
        display: flex;
        align-items: stretch;
        gap: 2px;
        width: 100%;
    }

    .toggles :global(button) {
        font-weight: normal;

        border-bottom: none !important;
        border-radius: 6px;

        min-width: 160px;
        flex: 2;

        outline-offset: -2px;
    }

    .sub-toggles {
        display: flex;
        flex: 1;
    }

    .sub-toggles :global(.row) {
        width: 100%;
    }

    .sub-toggles :global(button) {
        font-size: 0.85em;
        min-width: 110px;
        padding: 0.5rem 0.6rem 0.8rem;
    }

    /* .sub-toggles.grouped :global(button) {
        border-radius: 0;
    }
    .sub-toggles.grouped :global(button:first-child) {
        border-top-left-radius: 6px;
        border-bottom-left-radius: 6px;
    }
    .sub-toggles.grouped :global(button:last-child) {
        border-top-right-radius: 6px;
        border-bottom-right-radius: 6px;
    } */
</style>
