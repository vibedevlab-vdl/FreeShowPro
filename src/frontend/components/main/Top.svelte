<script lang="ts">
    import { slide } from "svelte/transition"
    import { activeAudienceLook, activeEdit, activePage, activePopup, activeProfile, activeProject, activeShow, audienceLooks, cloudUsers, dictionary, drawSettings, drawTool, os, outputDisplay, outputs, paintCache, profiles, saved, settingsTab, shows, volunteerSafeMode } from "../../stores"
    import { getCloudUsers } from "../../utils/cloudSync"
    import { translateText } from "../../utils/language"
    import { isVolunteerRestricted } from "../../utils/proFeatures"
    import { DEFAULT_DISPLAY_NAME } from "../../utils/SocketHelper"
    import { settingsTabs } from "../../values/tabs"
    import Icon from "../helpers/Icon.svelte"
    import { toggleOutputs } from "../helpers/output"
    import T from "../helpers/T.svelte"
    import Button from "../inputs/Button.svelte"
    import TopButton from "../inputs/TopButton.svelte"

    export let isWindows = false

    $: show = $shows[$activeShow?.id || ""]
    $: showProfile = profile?.access.shows || {}
    $: isLocked = show?.locked || showProfile.global === "read" || showProfile[show?.category || ""] === "read"

    $: volunteerEditLocked = isVolunteerRestricted("edit", $volunteerSafeMode)
    $: volunteerSettingsLocked = isVolunteerRestricted("settings", $volunteerSafeMode)
    $: volunteerLooksLocked = isVolunteerRestricted("looks", $volunteerSafeMode)

    // && !$editHistory.length
    $: editDisabled = volunteerEditLocked || ($activeEdit.id && ($activeEdit.type || "show") !== "show" ? false : $activeShow && ($activeShow?.type || "show") === "show" ? isLocked : $activeShow?.type === "pdf" || !$activeShow?.id)
    $: physicalOutputWindows = Object.values($outputs).filter((a) => a.enabled && !a.invisible)
    $: activeLookObj = $activeAudienceLook ? $audienceLooks[$activeAudienceLook] : null
    $: anyProLayerLive = Object.values($outputs).some((o) => o?.out?.message || o?.out?.mask || o?.out?.announcement || (o?.out?.props && o.out.props.length > 0))

    let confirm = false
    let disableClick = false
    let cancelConfirmTimeout: NodeJS.Timeout | null = null
    function toggleOutput(e: any) {
        if (cancelConfirmTimeout) clearTimeout(cancelConfirmTimeout)

        const forceKey = e.ctrlKey || e.metaKey

        if (!$outputDisplay || confirm) {
            if (confirm) {
                // prevent displaying just after close
                disableClick = true
                setTimeout(() => (disableClick = false), 800)
            }

            confirm = false
            toggleOutputs(null, { force: forceKey })
            return
        }

        if (forceKey) return

        confirm = true
        cancelConfirmTimeout = setTimeout(() => {
            confirm = false
        }, 1800)
    }

    function openOutputSettings() {
        settingsTab.set("display_settings")
        activePage.set("settings")
    }

    // disabled tabs

    let settingsDisabled = false
    $: profile = $profiles[$activeProfile || ""]
    $: settingsDisabled = volunteerSettingsLocked || Object.keys(profile?.access.settings || {}).length >= settingsTabs.length

    $: noPhysicalOutputWindows = (!$outputDisplay && !physicalOutputWindows.length) || disableClick

    $: users = getCloudUsers($cloudUsers)
    function goToUser(user: { [key: string]: any }) {
        if (user.activePage) activePage.set(user.activePage as any)
        if (user.activeProject) activeProject.set(user.activeProject)
        if (user.activeShow) {
            activeShow.set(user.activeShow)

            if (user.activeShow.type === "image" || user.activeShow.type === "video") activeEdit.set({ id: user.activeShow.id, type: "media", items: [] })
            else activeEdit.set({ type: "show", slide: 0, items: [], showId: user.activeShow.id })
        }
    }
</script>

{#if users.length}
    <div class="users" style="{isWindows ? 'top: 25px;' : ''}width: calc(17px + ((22px - 5px) * {users.length}));" data-title={translateText("settings.connections")}>
        {#each users as user, i}
            {@const isSameArea = $activeShow && user.activeShow?.id === $activeShow?.id}
            {@const name = user.displayName || DEFAULT_DISPLAY_NAME}

            <div class="user" class:isSameArea data-title={name} style="background-color: {user.color};transform: translateX(-{5 * i}px);" role="none" on:click={() => goToUser(user)}>
                {#if name === DEFAULT_DISPLAY_NAME}
                    <Icon id="profiles" size={1.2} white />
                {:else}
                    {name.charAt(0)}
                {/if}
            </div>
        {/each}
    </div>
{/if}

<div class="top" class:drag={!isWindows}>
    <!-- {#if !isWindows}
    <div class="dragZone" />
    {/if} -->
    <span style="width: var(--navigation-width);">
        {#if !$saved && $os.platform !== "win32"}
            <div class="unsaved" />
        {/if}
        <!-- logo -->
        <div class="brand-title" class:mac-inset={$os.platform === "darwin"}>
            <img class="brand-icon" src="./assets/freeshowpro-logo.svg" alt="FreeShowPro Logo" draggable={false} />
            <span class="brand-wordmark">FreeShow</span>
            <span class="brand-pro-pill">PRO</span>
        </div>
    </span>
    <span>
        <TopButton id="show" />
        <TopButton id="edit" disabled={editDisabled} />
        <TopButton id="stage" />
    </span>
    <span style="width: var(--navigation-width);justify-content: flex-end;">
        {#if !volunteerEditLocked}
            <Button
                title="Reflow Editor, Missing Font Alerts & Text Animations"
                disabled={!$activeShow?.id}
                on:click={() => activePopup.set("reflow_editor")}
            >
                <Icon id="lyrics" size={1.2} white />
            </Button>
        {/if}
        {#if !volunteerSettingsLocked}
            <Button
                title="Projection Mapping (4-Corner Quad Warp) & LUT Color Grading"
                on:click={() => activePopup.set("projection_mapping")}
            >
                <Icon id="transform" size={1.2} white />
            </Button>
            <Button
                title="Pro Show Control (Art-Net DMX Lighting, Hot-Standby Failover & Companion API)"
                on:click={() => activePopup.set("show_control_pro")}
            >
                <Icon id="light" size={1.2} white />
            </Button>
        {/if}
        {#if !volunteerLooksLocked}
            <Button
                title={activeLookObj ? `Audience Looks — Active: ${activeLookObj.name}` : "Audience Looks (8-Layer Routing)"}
                style={activeLookObj ? `border-bottom: 2px solid ${activeLookObj.color || "var(--secondary)"};` : ""}
                on:click={() => activePopup.set("audience_looks")}
            >
                <Icon id="display_settings" size={1.25} white />
            </Button>
        {/if}
        <Button
            title="Live 8-Layer Hub (Messages, Props, Masks & Announcements)"
            red={anyProLayerLive}
            on:click={() => activePopup.set("live_layers")}
        >
            <Icon id="message" size={1.25} white />
        </Button>
        <Button
            title="AI Live Copilot (Lyrics Auto-Follow, Live Captions, Cue Simulator & CRDT Sync)"
            on:click={() => activePopup.set("pro_copilot")}
        >
            <Icon id="stars" size={1.25} white />
        </Button>
        <Button
            title="System Performance & Resource Optimizer (CPU / RAM / GPU)"
            on:click={() => activePopup.set("performance_monitor")}
        >
            <Icon id="test" size={1.2} white />
        </Button>
        <Button
            title="Pre-Show Flight Check"
            on:click={() => activePopup.set("flight_check")}
        >
            <Icon id="check" size={1.25} white />
        </Button>
        <Button
            title={$volunteerSafeMode.enabled ? "Volunteer Safe Mode ACTIVE (Click to Unlock)" : "Enable Volunteer Safe Mode"}
            style={$volunteerSafeMode.enabled ? "background-color: rgba(16, 185, 129, 0.25); border-bottom: 2px solid #10b981;" : ""}
            on:click={() => activePopup.set("volunteer_mode")}
        >
            <Icon id={$volunteerSafeMode.enabled ? "lock" : "protected"} size={1.25} white />
        </Button>

        <TopButton id="draw" red={$drawTool === "fill" || ($drawTool === "zoom" && $drawSettings.zoom?.size !== 100) || !!($drawTool === "paint" && $paintCache?.length)} hideLabel />
        {#if !settingsDisabled}
            <TopButton id="settings" hideLabel />
        {/if}

        <!-- <MaterialButton id="output_window_button" class="context #output display {$outputDisplay ? 'on' : 'off'}" title="menu.{$outputDisplay ? (confirm ? 'again_confirm' : '_title_display_stop') : '_title_display'} [Ctrl+O]" style={$outputDisplay || disableClick ? "" : "border-bottom: 2px solid var(--secondary);"} on:click={toggleOutput} disabled={(!$outputDisplay && !physicalOutputWindows.length) || disableClick} red={$outputDisplay}>
            {#if $outputDisplay}
                {#if confirm}
                    <Icon id="close" size={1.6} white />
                {:else}
                    <Icon id="cancelDisplay" size={1.6} white />
                {/if}
            {:else}
                <Icon id="outputs" size={1.6} white />
            {/if}

            {#if $outputDisplay && confirm}
                <div class="click_again" transition:slide>
                    <T id="menu.again_confirm" />
                </div>
            {/if}
        </MaterialButton> -->
        <Button id="output_window_button" title={translateText(`menu.${$outputDisplay ? (confirm ? "again_confirm" : "_title_display_stop") : "_title_display"} [Ctrl+O]`, $dictionary)} style={$outputDisplay || disableClick ? "" : "border-bottom: 2px solid var(--secondary);"} on:click={toggleOutput} class="context #output display {$outputDisplay ? 'on' : 'off'}" red={$outputDisplay} disabled={noPhysicalOutputWindows}>
            {#if $outputDisplay}
                {#if confirm}
                    <Icon id="close" size={1.6} white />
                {:else}
                    <Icon id="cancelDisplay" size={1.6} white />
                {/if}
            {:else}
                <Icon id="outputs" size={1.6} white />
            {/if}

            {#if $outputDisplay && confirm}
                <div class="click_again" transition:slide>
                    <T id="menu.again_confirm" />
                </div>
            {/if}
        </Button>
        {#if !$outputDisplay && !physicalOutputWindows.length}
            <div data-title={translateText("No 'physical' outputs available!")} style="position: absolute;top: 0;inset-inline-end: 0;height: 100%;width: 60px;" role="none" on:click={openOutputSettings} />
        {/if}
    </span>
</div>

<style>
    .top {
        position: relative;
        display: flex;
        justify-content: space-between;
        z-index: 30;
        min-height: 40px;
        height: 40px;

        box-shadow: 0 0 4px rgb(0 0 0 / 0.4);

        /* disabled because it's causing unexpected behaviour in Windows 11 */
        /* -webkit-app-region: drag; */
    }
    .top span {
        display: flex;
    }

    .top.drag {
        -webkit-app-region: drag;
    }

    .top.drag :global(button) {
        -webkit-app-region: no-drag;
    }

    /* .dragZone {
        position: absolute;

        display: flex;
        justify-content: space-between;
        background-color: var(--primary-darker);
        width: 100%;
        height: 3px;

        z-index: 2;
        -webkit-app-region: drag;
    } */

    div :global(button.display) {
        display: flex;
        justify-content: center;
        min-width: 60px;
    }

    .unsaved {
        position: absolute;
        left: 0;
        height: 100%;
        width: 5px;
        background-color: var(--red);
    }

    .brand-title {
        align-self: center;
        width: 100%;
        padding: 0px 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
    }

    .brand-title.mac-inset {
        padding-left: 62px;
    }

    .brand-icon {
        width: 28px;
        height: 28px;
        object-fit: contain;
        flex-shrink: 0;
    }

    .brand-wordmark {
        font-size: 1.32em;
        font-weight: 800;
        letter-spacing: -0.025em;
        color: var(--text);
        line-height: 1;
    }

    .brand-pro-pill {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 3px 7px;
        border-radius: 999px;
        background: linear-gradient(135deg, #38bdf8 0%, #3b82f6 52%, #1d4ed8 100%);
        color: #ffffff;
        font-size: 0.66em;
        font-weight: 800;
        letter-spacing: 0.06em;
        line-height: 1;
        box-shadow: 0 2px 6px rgba(59, 130, 246, 0.35);
    }

    /* .logo {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0px 10px;
        width: 100%;
        gap: 10px;
    } */

    @media screen and (max-width: 580px) {
        .top span:first-child {
            display: none;
        }
    }

    .click_again {
        position: absolute;
        bottom: 0;
        inset-inline-end: 0;
        transform: translateY(100%);

        font-size: 1.1em;
        padding: 4px 10px;
        font-weight: normal;
        background-color: var(--primary-darker);
        color: var(--text);

        border: 2px solid var(--secondary);
        border-top: none;
        border-inline-end: none;
    }

    /* USERS */

    .users {
        position: absolute;
        top: 0;
        left: 0;
        height: calc(40px - 4px);

        display: flex;
        align-items: center;
        /* gap: 2px; */
        margin: 2px 0;
        padding: 0 5px;

        background-color: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
        border-left: none;
        border-top-right-radius: 5px;
        border-bottom-right-radius: 5px;

        z-index: 31;
    }

    .user {
        width: 22px;
        min-width: 22px;
        height: 22px;

        background-color: var(--secondary);
        color: var(--textInvert);
        border: 1px solid var(--primary-lighter);
        border-radius: 50%;

        font-size: 0.8em;
        font-weight: bold;

        display: flex;
        align-items: center;
        justify-content: center;
    }
    .user:hover {
        filter: brightness(0.9);
    }
    .user.isSameArea {
        box-shadow: 0 0 0 2px var(--secondary);
    }
</style>
