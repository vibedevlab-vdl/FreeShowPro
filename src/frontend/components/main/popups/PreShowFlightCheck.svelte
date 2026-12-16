<script lang="ts">
    import { onMount } from "svelte"
    import type { FlightCheckItem, FlightCheckReport } from "../../../../types/ProFeatures"
    import { activePage, activePopup, outLocked, settingsTab } from "../../../stores"
    import { enableVolunteerSafeMode, runPreShowFlightCheck } from "../../../utils/proFeatures"
    import { clearAll } from "../../output/clear"
    import Icon from "../../helpers/Icon.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    let report: FlightCheckReport | null = null

    function refresh() {
        report = runPreShowFlightCheck()
    }

    onMount(refresh)

    function applyFix(item: FlightCheckItem) {
        if (item.fixAction === "open_outputs") {
            activePopup.set(null)
            settingsTab.set("display_settings")
            activePage.set("settings")
        } else if (item.fixAction === "unlock_output") {
            outLocked.set(false)
            refresh()
        } else if (item.fixAction === "open_looks") {
            activePopup.set("audience_looks")
        } else if (item.fixAction === "enable_volunteer") {
            enableVolunteerSafeMode()
            refresh()
        } else if (item.fixAction === "clear_all") {
            clearAll(true)
            refresh()
        }
    }

    $: scoreColor = !report ? "#64748b" : report.criticalCount > 0 ? "#ef4444" : report.warningCount > 0 ? "#f59e0b" : "#10b981"
</script>

<div class="flight-check">
    {#if report}
        <div class="summary-card">
            <div class="score-ring" style="border-color: {scoreColor}; color: {scoreColor};">
                <span class="score-val">{report.score}</span>
                <span class="score-lbl">READY</span>
            </div>

            <div class="summary-meta">
                <h3>
                    {#if report.criticalCount > 0}
                        Action Required Before Live
                    {:else if report.warningCount > 0}
                        Ready With Minor Warnings
                    {:else}
                        All Systems Cleared for Live
                    {/if}
                </h3>
                <div class="counts">
                    <span class="pill pass">{report.passCount} Passed</span>
                    <span class="pill warn">{report.warningCount} Warnings</span>
                    <span class="pill crit">{report.criticalCount} Critical</span>
                </div>
            </div>

            <MaterialButton variant="outlined" icon="refresh" on:click={refresh}>
                Re-Scan
            </MaterialButton>
        </div>

        <div class="checks-list">
            {#each report.items as item}
                <div class="check-row sev-{item.severity}">
                    <div class="sev-icon">
                        {#if item.severity === "pass"}
                            <Icon id="check" size={1.05} white />
                        {:else}
                            <Icon id="warning" size={1.05} white />
                        {/if}
                    </div>
                    <div class="check-info">
                        <div class="check-title">
                            <span class="cat-tag">{item.category}</span>
                            <span>{item.title}</span>
                        </div>
                        <div class="check-detail">{item.detail}</div>
                    </div>
                    {#if item.fixAction && item.fixLabel}
                        <MaterialButton variant="outlined" style="font-size: 0.8em; white-space: nowrap;" on:click={() => applyFix(item)}>
                            {item.fixLabel}
                        </MaterialButton>
                    {/if}
                </div>
            {/each}
        </div>
    {/if}
</div>

<style>
    .flight-check {
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-width: 600px;
        max-width: 85vw;
    }

    .summary-card {
        display: flex;
        align-items: center;
        gap: 16px;
        padding: 14px 16px;
        border-radius: 10px;
        background: var(--primary-darker);
        border: 1px solid var(--primary-lighter);
    }

    .score-ring {
        width: 68px;
        height: 68px;
        border-radius: 50%;
        border: 4px solid;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
    }

    .score-val {
        font-size: 1.35em;
        font-weight: 800;
        line-height: 1;
    }

    .score-lbl {
        font-size: 0.58em;
        letter-spacing: 0.08em;
        opacity: 0.8;
    }

    .summary-meta {
        flex: 1;
    }

    .summary-meta h3 {
        margin: 0 0 6px;
        font-size: 1.05em;
    }

    .counts {
        display: flex;
        gap: 8px;
        font-size: 0.78em;
    }

    .pill {
        padding: 3px 9px;
        border-radius: 999px;
        font-weight: 600;
    }
    .pill.pass {
        background: rgba(16, 185, 129, 0.18);
        color: #6ee7b7;
    }
    .pill.warn {
        background: rgba(245, 158, 11, 0.2);
        color: #fcd34d;
    }
    .pill.crit {
        background: rgba(239, 68, 68, 0.2);
        color: #fca5a5;
    }

    .checks-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-height: 360px;
        overflow-y: auto;
    }

    .check-row {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 12px;
        border-radius: 8px;
        background: var(--primary-darker);
        border-left: 4px solid transparent;
    }

    .sev-pass {
        border-left-color: #10b981;
    }
    .sev-warning {
        border-left-color: #f59e0b;
    }
    .sev-critical {
        border-left-color: #ef4444;
    }

    .sev-icon {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(255, 255, 255, 0.08);
        flex-shrink: 0;
    }

    .check-info {
        flex: 1;
        min-width: 0;
    }

    .check-title {
        font-weight: 600;
        font-size: 0.9em;
        display: flex;
        align-items: center;
        gap: 8px;
    }

    .cat-tag {
        font-size: 0.7em;
        text-transform: uppercase;
        padding: 1px 6px;
        border-radius: 4px;
        background: rgba(255, 255, 255, 0.09);
        opacity: 0.8;
    }

    .check-detail {
        font-size: 0.8em;
        opacity: 0.72;
        margin-top: 2px;
    }
</style>
