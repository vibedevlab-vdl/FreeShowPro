<script lang="ts">
    import { activePage, activePopup, volunteerSafeMode } from "../../../stores"
    import { disableVolunteerSafeMode, enableVolunteerSafeMode } from "../../../utils/proFeatures"
    import Icon from "../../helpers/Icon.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    let pinInput = ""
    let errorMsg = ""
    let allowEdit = !!$volunteerSafeMode.allowEdit
    let allowSettings = !!$volunteerSafeMode.allowSettings
    let allowDelete = !!$volunteerSafeMode.allowDelete
    let allowLooks = $volunteerSafeMode.allowLooks ?? true

    function handleEnable() {
        errorMsg = ""
        enableVolunteerSafeMode({
            pin: pinInput,
            allowEdit,
            allowSettings,
            allowDelete,
            allowLooks
        })
        if (!allowSettings && $activePage === "settings") activePage.set("show")
        if (!allowEdit && $activePage === "edit") activePage.set("show")
        pinInput = ""
        activePopup.set(null)
    }

    function handleDisable() {
        const res = disableVolunteerSafeMode(pinInput)
        if (!res.success) {
            errorMsg = res.error || "Incorrect PIN"
            return
        }
        errorMsg = ""
        pinInput = ""
        activePopup.set(null)
    }
</script>

<div class="volunteer-panel">
    <div class="status-banner" class:active={$volunteerSafeMode.enabled}>
        <Icon id={$volunteerSafeMode.enabled ? "lock" : "unlocked"} size={1.5} white />
        <div>
            <h3>{$volunteerSafeMode.enabled ? "Volunteer Safe Mode is ACTIVE" : "Production Admin Mode (Unlocked)"}</h3>
            <p>
                {#if $volunteerSafeMode.enabled}
                    Destructive changes, output mapping, and restricted tabs are protected while live playback remains effortless.
                {:else}
                    Lock down settings, screen config, and editing before handing the console over to weekly volunteers.
                {/if}
            </p>
        </div>
    </div>

    {#if !$volunteerSafeMode.enabled}
        <div class="perms">
            <div class="perms-title">Volunteer Permissions While Locked</div>
            <label><input type="checkbox" bind:checked={allowLooks} /> Allow switching Audience Looks live</label>
            <label><input type="checkbox" bind:checked={allowEdit} /> Allow Slide Editor tab</label>
            <label><input type="checkbox" bind:checked={allowSettings} /> Allow Settings tab</label>
            <label><input type="checkbox" bind:checked={allowDelete} /> Allow deleting shows/items</label>
        </div>

        <label class="pin-field">
            <span>Optional Unlock PIN (leave blank for 1-click unlock)</span>
            <input type="password" inputmode="numeric" maxlength="8" bind:value={pinInput} placeholder="e.g. 1234" on:keydown={(e) => e.key === "Enter" && handleEnable()} />
        </label>

        <div class="actions">
            <MaterialButton variant="contained" icon="protected" on:click={handleEnable}>
                Enable Volunteer Safe Mode
            </MaterialButton>
        </div>
    {:else}
        {#if $volunteerSafeMode.pinHash}
            <label class="pin-field">
                <span>Enter Admin PIN to Unlock</span>
                <input type="password" inputmode="numeric" maxlength="8" bind:value={pinInput} placeholder="Enter PIN..." on:keydown={(e) => e.key === "Enter" && handleDisable()} />
            </label>
        {/if}

        {#if errorMsg}
            <p class="error">{errorMsg}</p>
        {/if}

        <div class="actions">
            <MaterialButton variant="contained" icon="unlocked" on:click={handleDisable}>
                Unlock Production Admin Mode
            </MaterialButton>
        </div>
    {/if}
</div>

<style>
    .volunteer-panel {
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-width: 460px;
        max-width: 90vw;
    }

    .status-banner {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 14px;
        border-radius: 10px;
        background: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
    }

    .status-banner.active {
        border-color: #10b981;
        background: rgba(16, 185, 129, 0.14);
    }

    .status-banner h3 {
        margin: 0 0 4px;
        font-size: 1em;
    }

    .status-banner p {
        margin: 0;
        font-size: 0.82em;
        opacity: 0.78;
    }

    .perms {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 12px;
        border-radius: 8px;
        background: var(--primary-darker);
        font-size: 0.86em;
    }

    .perms-title {
        font-size: 0.82em;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        opacity: 0.65;
        font-weight: 600;
        margin-bottom: 2px;
    }

    .perms label {
        display: flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
    }

    .pin-field {
        display: flex;
        flex-direction: column;
        gap: 6px;
        font-size: 0.84em;
    }

    .pin-field input {
        background: var(--primary-darker);
        color: var(--text);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        padding: 9px 12px;
        font-size: 1em;
        letter-spacing: 0.15em;
    }

    .error {
        margin: 0;
        color: #f87171;
        font-size: 0.85em;
        font-weight: 600;
    }

    .actions {
        display: flex;
        justify-content: flex-end;
    }
</style>
