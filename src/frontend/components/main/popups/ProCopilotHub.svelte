<script lang="ts">
    import { onMount } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain } from "../../../IPC/main"
    import {
        activeDrawerTab,
        activeProject,
        activeShow,
        audienceLooks,
        deviceId,
        dmxScenes,
        liveCopilotSettings,
        openScripture,
        outputs,
        projects,
        rtmpStatus,
        scriptures,
        scripturesCache,
        shows,
        showsCache,
        sttTranscript
    } from "../../../stores"
    import {
        DEFAULT_SCRIPTURE_LISTENER_STATE,
        detectScriptureReferences,
        formatLiveCaption,
        matchLyricsToSlide,
        resolveVerseFromScripturesCache,
        shouldTriggerScriptureDetection,
        type DetectedScriptureRef,
        type LyricsMatchResult,
        type ResolvedScriptureVerse,
        type ScriptureListenerState
    } from "../../../utils/aiLiveCopilot"
    import { crdtMaterialize, crdtMerge, crdtSet, createCrdtDocument } from "../../../utils/crdtCollab"
    import { evaluateSignalWatchdog, runOfflineCueSimulation, type SimulationResult } from "../../../utils/cueSimulatorAndWatchdog"
    import { commitLocalCrdtField, crdtLiveDocument, initCrdtPeer } from "../../../utils/liveSyncBridge"
    import { clearLiveMessage, setLiveMessage } from "../../../utils/proFeatures"
    import { getActiveOutputs, setOutput } from "../../helpers/output"
    import Icon from "../../helpers/Icon.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    type TabId = "copilot" | "scripture" | "simulator" | "crdt"
    let activeTab: TabId = "copilot"

    // AI Lyrics Auto-Follow & Live Captioning state
    let testUtterance = ""
    let lastAdvanceAt = 0
    let prediction: LyricsMatchResult | null = null

    // Lightweight Offline AI Scripture Listener state (off by default -> 0% idle CPU)
    interface ScriptureHistoryEntry {
        ref: DetectedScriptureRef
        resolved: ResolvedScriptureVerse | null
        detectedAt: number
    }
    const SCRIPTURE_HISTORY_LIMIT = 8
    const SCRIPTURE_TEST_SAMPLES = [
        "Yohanes pasal 3 ayat 16",
        "John 3:16",
        "1 Korintus 13:4-7",
        "Mazmur 23 ayat 1 sampai 4"
    ]
    let scriptureListener: ScriptureListenerState = { ...DEFAULT_SCRIPTURE_LISTENER_STATE }
    let scriptureTestPhrase = ""
    let latestScripture: ScriptureHistoryEntry | null = null
    let scriptureHistoryList: ScriptureHistoryEntry[] = []
    let lastProcessedScriptureTranscript = ""
    let scriptureTestNoMatch = false

    $: loadedBibles = Object.entries($scripturesCache || {}).map(([id, bible]) => ({
        id,
        name: bible?.name || $scriptures[id]?.name || id
    }))
    $: scriptureCooldownSec = Math.round(scriptureListener.cooldownMs / 1000)

    $: activeOutIds = getActiveOutputs($outputs, true, true, true)
    $: currentOutSlide = $outputs[activeOutIds[0] || ""]?.out?.slide || null
    $: activeShowId = currentOutSlide?.id && currentOutSlide.id !== "temp" ? currentOutSlide.id : $activeShow?.id || ""
    $: currentShowObj = activeShowId ? $showsCache[activeShowId] : null
    $: sttAnyActive = $liveCopilotSettings.lyricsFollowEnabled || $liveCopilotSettings.liveCaptionEnabled || scriptureListener.enabled
    $: liveSttCombined = sttAnyActive ? `${$sttTranscript.finalized || ""} ${$sttTranscript.unprocessed || ""}`.trim() : ""

    // Reactive live STT evaluation when Copilot is active
    $: if (liveSttCombined && ($liveCopilotSettings.lyricsFollowEnabled || $liveCopilotSettings.liveCaptionEnabled)) {
        processSpokenText(liveSttCombined)
    }

    // Zero-idle-cost reactive hook for Offline AI Scripture Listener: never parses when disabled
    $: if (scriptureListener.enabled && liveSttCombined && liveSttCombined !== lastProcessedScriptureTranscript) {
        lastProcessedScriptureTranscript = liveSttCombined
        evaluateScriptureTranscript(liveSttCombined, false)
    }

    function evaluateScriptureTranscript(inputText: string, manualTest: boolean) {
        // Focus on the recent tail of rolling transcripts for sub-millisecond parsing
        const windowText = manualTest ? inputText : inputText.slice(-260)
        const refs = detectScriptureReferences(windowText)
        if (!refs.length) {
            if (manualTest) scriptureTestNoMatch = true
            return
        }

        scriptureTestNoMatch = false
        const targetRef = refs[refs.length - 1]
        const now = Date.now()

        if (!manualTest) {
            const allowed = shouldTriggerScriptureDetection(
                targetRef.referenceKey,
                scriptureListener.lastRefKey,
                scriptureListener.lastTriggeredAt,
                now,
                scriptureListener.cooldownMs
            )
            if (!allowed) return
        }

        const resolved = resolveVerseFromScripturesCache(
            targetRef,
            $scripturesCache,
            scriptureListener.preferredBibleId || undefined
        )
        const entry: ScriptureHistoryEntry = { ref: targetRef, resolved, detectedAt: now }

        scriptureListener = {
            ...scriptureListener,
            lastRefKey: targetRef.referenceKey,
            lastTriggeredAt: now
        }
        latestScripture = entry
        scriptureHistoryList = [
            entry,
            ...scriptureHistoryList.filter((item) => item.ref.referenceKey !== targetRef.referenceKey)
        ].slice(0, SCRIPTURE_HISTORY_LIMIT)

        if (!manualTest && scriptureListener.mode === "auto_message") {
            sendScriptureToLiveMessage(entry)
        }
    }

    function runScriptureTestPhrase(overrideText?: string) {
        if (typeof overrideText === "string") scriptureTestPhrase = overrideText
        const trimmed = scriptureTestPhrase.trim()
        if (!trimmed) return
        evaluateScriptureTranscript(trimmed, true)
    }

    function sendScriptureToLiveMessage(entry: ScriptureHistoryEntry) {
        const label = entry.resolved ? entry.resolved.referenceLabel : entry.ref.referenceLabel
        const verseBody = entry.resolved ? entry.resolved.text : ""
        const text = verseBody ? `${label} — ${verseBody}` : label
        setLiveMessage({
            text,
            position: $liveCopilotSettings.captionPosition || "bottom",
            ticker: false,
            fontSize: 34,
            background: "rgba(0, 0, 0, 0.86)",
            color: "#ffffff"
        })
    }

    function openDetectedInScriptureDrawer(entry: ScriptureHistoryEntry) {
        const start = entry.ref.startVerse
        const end = entry.ref.endVerse && entry.ref.endVerse > start ? entry.ref.endVerse : start
        const verseList: number[] = []
        for (let v = start; v <= end; v++) verseList.push(v)
        activeDrawerTab.set("scripture")
        openScripture.set({
            book: entry.ref.bookNumber,
            chapter: entry.ref.chapter,
            verses: [verseList],
            play: false
        })
    }

    function clearScriptureOutputAndPreview() {
        clearLiveMessage()
        latestScripture = null
        scriptureTestNoMatch = false
    }

    function clearScriptureHistory() {
        scriptureHistoryList = []
        latestScripture = null
        scriptureTestNoMatch = false
        scriptureListener = {
            ...scriptureListener,
            lastRefKey: "",
            lastTriggeredAt: 0
        }
    }

    function formatDetectedTime(ts: number): string {
        const d = new Date(ts)
        const hh = String(d.getHours()).padStart(2, "0")
        const mm = String(d.getMinutes()).padStart(2, "0")
        const ss = String(d.getSeconds()).padStart(2, "0")
        return `${hh}:${mm}:${ss}`
    }

    function processSpokenText(spoken: string) {
        if ($liveCopilotSettings.liveCaptionEnabled) {
            const caption = formatLiveCaption(spoken, $liveCopilotSettings.captionMaxCharsPerLine, $liveCopilotSettings.captionMaxLines)
            if (caption) {
                setLiveMessage({
                    text: caption,
                    position: $liveCopilotSettings.captionPosition,
                    ticker: false,
                    fontSize: 38,
                    background: "rgba(0, 0, 0, 0.84)",
                    color: "#ffffff"
                })
            }
        }

        if ($liveCopilotSettings.lyricsFollowEnabled && currentShowObj) {
            const currentIdx = currentOutSlide?.id === activeShowId ? (currentOutSlide?.index ?? -1) : -1
            const res = matchLyricsToSlide(spoken, currentShowObj, currentIdx, $liveCopilotSettings.confidenceThreshold)
            prediction = res

            if (res && res.shouldAdvance && $liveCopilotSettings.autoAdvance) {
                const now = Date.now()
                if (now - lastAdvanceAt >= $liveCopilotSettings.cooldownMs) {
                    lastAdvanceAt = now
                    goToPredictedSlide(res)
                }
            }
        }
    }

    function goToPredictedSlide(res: LyricsMatchResult) {
        if (!activeShowId || !currentShowObj) return
        const layout = currentShowObj.settings?.activeLayout || Object.keys(currentShowObj.layouts || {})[0] || ""
        setOutput("slide", { id: activeShowId, layout, index: res.slideIndex, line: 0 })
    }

    function runTestUtterance() {
        if (!testUtterance.trim()) return
        const currentIdx = currentOutSlide?.id === activeShowId ? (currentOutSlide?.index ?? -1) : -1
        if (currentShowObj) {
            prediction = matchLyricsToSlide(testUtterance, currentShowObj, currentIdx, $liveCopilotSettings.confidenceThreshold)
        }
        if ($liveCopilotSettings.liveCaptionEnabled) {
            const caption = formatLiveCaption(testUtterance, $liveCopilotSettings.captionMaxCharsPerLine, $liveCopilotSettings.captionMaxLines)
            if (caption) {
                setLiveMessage({
                    text: caption,
                    position: $liveCopilotSettings.captionPosition,
                    ticker: false,
                    fontSize: 38,
                    background: "rgba(0, 0, 0, 0.84)",
                    color: "#ffffff"
                })
            }
        }
    }

    // Offline Cue Simulator & Signal Watchdog
    let simResult: SimulationResult | null = null
    let slideDurationSec = 4
    $: watchdog = evaluateSignalWatchdog($outputs, $rtmpStatus)

    function runSimulation() {
        const proj = $activeProject ? $projects[$activeProject] : null
        simResult = runOfflineCueSimulation({
            project: proj,
            shows: $shows,
            showsCache: $showsCache,
            audienceLooks: $audienceLooks,
            dmxScenes: $dmxScenes,
            defaultSlideDurationMs: slideDurationSec * 1000
        })
    }

    // CRDT Zero-Conflict Real-Time LAN Collaboration
    let crdtPort = 5526
    let crdtTargetHost = "255.255.255.255"
    let crdtLanActive = false
    let crdtPacketsSent = 0
    let crdtPacketsReceived = 0
    let crdtKnownPeers: string[] = []
    let crdtKey = "song.chorus.line1"
    let crdtValue = "How great is our God, sing with me"
    let remotePeerName = "worship_leader_ipad"
    let remoteValue = "How great is our God, sing with me (Key of G)"

    async function refreshCrdtLanStatus() {
        try {
            const st = await requestMain(Main.PRO_CRDT_STATUS)
            if (st) {
                crdtLanActive = st.active
                crdtPort = st.port
                crdtTargetHost = st.targetHost
                crdtPacketsSent = st.packetsSent
                crdtPacketsReceived = st.packetsReceived
                crdtKnownPeers = st.knownPeers || []
            }
        } catch {
            // non-electron
        }
    }

    onMount(() => {
        if ($deviceId) initCrdtPeer($deviceId.slice(0, 12))
        refreshCrdtLanStatus()
    })

    $: localDoc = $crdtLiveDocument
    $: materializedState = crdtMaterialize(localDoc)
    $: materializedEntries = Object.entries(materializedState)

    async function toggleCrdtLan() {
        try {
            if (crdtLanActive) {
                const st = await requestMain(Main.PRO_CRDT_STOP)
                crdtLanActive = !!st?.active
            } else {
                const st = await requestMain(Main.PRO_CRDT_START, {
                    port: crdtPort,
                    targetHost: crdtTargetHost,
                    peerId: localDoc.peerId
                })
                if (st) {
                    crdtLanActive = st.active
                    crdtPacketsSent = st.packetsSent
                    crdtPacketsReceived = st.packetsReceived
                    crdtKnownPeers = st.knownPeers || []
                }
            }
        } catch {
            // ignore
        }
    }

    async function writeLocalCrdt() {
        if (!crdtKey.trim()) return
        const op = commitLocalCrdtField(crdtKey.trim(), crdtValue)
        if (crdtLanActive) {
            await requestMain(Main.PRO_CRDT_BROADCAST, { ops: [op] })
            await refreshCrdtLanStatus()
        }
    }

    function simulateRemoteMerge() {
        if (!crdtKey.trim()) return
        let remote = createCrdtDocument(remotePeerName.trim() || "remote_peer")
        remote = { ...remote, clock: localDoc.clock }
        const { op } = crdtSet(remote, crdtKey.trim(), remoteValue)
        crdtLiveDocument.update((doc) => crdtMerge(doc, [op]).doc)
    }
</script>

<div class="copilot-root">
    <div class="tabs">
        <button class:active={activeTab === "copilot"} on:click={() => (activeTab = "copilot")}>
            <Icon id="stars" size={0.95} white />
            <span>AI Lyrics Follow & Captions</span>
        </button>
        <button class:active={activeTab === "scripture"} on:click={() => (activeTab = "scripture")}>
            <Icon id="scripture" size={0.95} white />
            <span>AI Scripture Listener</span>
            {#if scriptureListener.enabled}
                <span class="live-pill">ON</span>
            {/if}
        </button>
        <button class:active={activeTab === "simulator"} on:click={() => (activeTab = "simulator")}>
            <Icon id="play" size={0.95} white />
            <span>Cue Simulator & Watchdog</span>
        </button>
        <button class:active={activeTab === "crdt"} on:click={() => (activeTab = "crdt")}>
            <Icon id="cloud_sync" size={0.95} white />
            <span>CRDT Real-Time Sync</span>
        </button>
    </div>

    {#if activeTab === "copilot"}
        <div class="grid-2">
            <div class="card">
                <h4>AI Lyrics Auto-Follow (Offline STT Matcher)</h4>
                <label class="chk">
                    <input type="checkbox" bind:checked={$liveCopilotSettings.lyricsFollowEnabled} />
                    <span>Enable AI Lyrics Follow on Active Show</span>
                </label>
                <label class="chk">
                    <input type="checkbox" bind:checked={$liveCopilotSettings.autoAdvance} disabled={!$liveCopilotSettings.lyricsFollowEnabled} />
                    <span>Auto-Advance Slide Automatically (uncheck for Suggest-Only)</span>
                </label>

                <label class="field">
                    <span>Confidence Threshold ({$liveCopilotSettings.confidenceThreshold}%)</span>
                    <input type="range" min="35" max="95" bind:value={$liveCopilotSettings.confidenceThreshold} />
                </label>

                <label class="field">
                    <span>Test / Simulate Spoken Lyrics or Sermon Phrase</span>
                    <input type="text" bind:value={testUtterance} placeholder="Type sung lyrics to test slide prediction..." on:keydown={(e) => e.key === "Enter" && runTestUtterance()} />
                </label>

                <div class="btn-row">
                    <MaterialButton variant="contained" icon="search" on:click={runTestUtterance} disabled={!testUtterance.trim()}>
                        Test Match
                    </MaterialButton>
                </div>

                {#if prediction}
                    <div class="pred-box" class:high={prediction.confidence >= $liveCopilotSettings.confidenceThreshold}>
                        <div class="pred-head">
                            <strong>Predicted: #{prediction.slideIndex + 1} ({prediction.slideGroup})</strong>
                            <span class="conf">{prediction.confidence}% match</span>
                        </div>
                        <p class="pred-snip">{prediction.matchedSnippet}</p>
                        <MaterialButton variant="outlined" icon="play" style="font-size: 0.8em;" on:click={() => prediction && goToPredictedSlide(prediction)}>
                            Send Predicted Slide Live
                        </MaterialButton>
                    </div>
                {/if}
            </div>

            <div class="card">
                <h4>Live Closed Captions → Messages Layer</h4>
                <label class="chk">
                    <input type="checkbox" bind:checked={$liveCopilotSettings.liveCaptionEnabled} />
                    <span>Stream Live STT Transcript as Subtitles</span>
                </label>

                <label class="field">
                    <span>Caption Position</span>
                    <select bind:value={$liveCopilotSettings.captionPosition}>
                        <option value="bottom">Bottom Subtitle Bar</option>
                        <option value="top">Top Caption Bar</option>
                        <option value="center">Center Overlay</option>
                    </select>
                </label>

                <label class="field">
                    <span>Max Characters / Line ({$liveCopilotSettings.captionMaxCharsPerLine})</span>
                    <input type="range" min="28" max="80" bind:value={$liveCopilotSettings.captionMaxCharsPerLine} />
                </label>

                <label class="field">
                    <span>Visible Lines ({$liveCopilotSettings.captionMaxLines})</span>
                    <input type="range" min="1" max="3" bind:value={$liveCopilotSettings.captionMaxLines} />
                </label>

                <div class="btn-row">
                    <MaterialButton variant="outlined" icon="clear" red on:click={() => clearLiveMessage()}>
                        Clear Caption Layer
                    </MaterialButton>
                </div>

                <div class="stt-preview">
                    <strong>Live STT Buffer:</strong> {liveSttCombined || "(Idle — start FreeShow AI Speech-to-Text or use Test Match)"}
                </div>
            </div>
        </div>
    {:else if activeTab === "scripture"}
        <div class="grid-2">
            <div class="card">
                <h4>Offline AI Scripture Listener (EN + ID · 0% Idle CPU)</h4>
                <label class="chk">
                    <input type="checkbox" bind:checked={scriptureListener.enabled} />
                    <span>Enable Live Scripture Listener (Watches STT Only When ON)</span>
                </label>

                <label class="field">
                    <span>Trigger Mode</span>
                    <select bind:value={scriptureListener.mode}>
                        <option value="suggest">Suggest Only (Preview + 1-Click Send)</option>
                        <option value="auto_message">Auto-Push to Messages Layer</option>
                    </select>
                </label>

                <label class="field">
                    <span>Duplicate Cooldown ({scriptureCooldownSec}s)</span>
                    <input type="range" min="1000" max="15000" step="500" bind:value={scriptureListener.cooldownMs} />
                </label>

                <label class="field">
                    <span>Preferred Loaded Bible ({loadedBibles.length} cached offline)</span>
                    <select bind:value={scriptureListener.preferredBibleId}>
                        <option value="">Auto (First Loaded Bible)</option>
                        {#each loadedBibles as bible}
                            <option value={bible.id}>{bible.name}</option>
                        {/each}
                    </select>
                </label>

                <hr class="sep" />

                <label class="field">
                    <span>Quick Test Phrase (Offline — No Mic Needed)</span>
                    <input
                        type="text"
                        bind:value={scriptureTestPhrase}
                        placeholder="e.g. Yohanes pasal 3 ayat 16 or John 3:16"
                        on:keydown={(e) => e.key === "Enter" && runScriptureTestPhrase()}
                    />
                </label>

                <div class="sample-chips">
                    {#each SCRIPTURE_TEST_SAMPLES as sample}
                        <button type="button" class="chip" on:click={() => runScriptureTestPhrase(sample)}>
                            {sample}
                        </button>
                    {/each}
                </div>

                <div class="btn-row">
                    <MaterialButton variant="contained" icon="search" on:click={() => runScriptureTestPhrase()} disabled={!scriptureTestPhrase.trim()}>
                        Detect Scripture
                    </MaterialButton>
                    <MaterialButton variant="outlined" icon="clear" red on:click={clearScriptureOutputAndPreview}>
                        Clear
                    </MaterialButton>
                </div>

                {#if scriptureTestNoMatch}
                    <p class="hint warn-text">No canonical Bible reference detected in that phrase.</p>
                {/if}
            </div>

            <div class="card">
                <h4>Detected Reference & Verse Preview</h4>
                {#if latestScripture}
                    <div class="pred-box high">
                        <div class="pred-head">
                            <span class="ref-badge">
                                <strong>{latestScripture.resolved ? latestScripture.resolved.referenceLabel : latestScripture.ref.referenceLabel}</strong>
                                <span class="lang-tag">{latestScripture.ref.language.toUpperCase()}</span>
                            </span>
                            <span class="conf">{latestScripture.ref.confidence}%</span>
                        </div>

                        {#if latestScripture.resolved}
                            <div class="bible-ver">{latestScripture.resolved.bibleName}</div>
                            <p class="verse-preview">{latestScripture.resolved.text}</p>
                        {:else}
                            <p class="pred-snip">
                                Reference matched (Book #{latestScripture.ref.bookNumber}, {latestScripture.ref.bookName} / {latestScripture.ref.bookNameId}). Load a local Bible in the Scripture drawer to resolve verse text offline.
                            </p>
                        {/if}

                        <div class="btn-row">
                            <MaterialButton
                                variant="contained"
                                icon="play"
                                style="font-size: 0.8em;"
                                on:click={() => latestScripture && sendScriptureToLiveMessage(latestScripture)}
                            >
                                Show as Live Message
                            </MaterialButton>
                            <MaterialButton
                                variant="outlined"
                                icon="scripture"
                                style="font-size: 0.8em;"
                                on:click={() => latestScripture && openDetectedInScriptureDrawer(latestScripture)}
                            >
                                Open in Scripture
                            </MaterialButton>
                        </div>
                    </div>
                {:else}
                    <p class="hint">
                        Listener is <strong>{scriptureListener.enabled ? "ACTIVE" : "OFF (0% CPU)"}</strong>. Enable Live Scripture Listener or run a Quick Test Phrase to detect English & Indonesian Bible citations offline.
                    </p>
                {/if}

                <div class="hist-header">
                    <h4>Recent Detections ({scriptureHistoryList.length}/{SCRIPTURE_HISTORY_LIMIT})</h4>
                    {#if scriptureHistoryList.length > 0}
                        <button type="button" class="link-btn" on:click={clearScriptureHistory}>Clear History</button>
                    {/if}
                </div>

                <div class="scripture-hist">
                    {#each scriptureHistoryList as item}
                        <div class="hist-row">
                            <div class="hist-main">
                                <div class="hist-top">
                                    <strong>{item.resolved ? item.resolved.referenceLabel : item.ref.referenceLabel}</strong>
                                    <span class="hist-meta">{item.ref.language.toUpperCase()} · {formatDetectedTime(item.detectedAt)}</span>
                                </div>
                                {#if item.resolved}
                                    <div class="hist-text">{item.resolved.text}</div>
                                {/if}
                            </div>
                            <div class="hist-actions">
                                <button type="button" class="mini-btn" title="Show as Live Message" on:click={() => sendScriptureToLiveMessage(item)}>
                                    Show
                                </button>
                                <button type="button" class="mini-btn" title="Open in Scripture Drawer" on:click={() => openDetectedInScriptureDrawer(item)}>
                                    Open
                                </button>
                            </div>
                        </div>
                    {:else}
                        <p class="hint">No recent scripture detections yet.</p>
                    {/each}
                </div>
            </div>
        </div>
    {:else if activeTab === "simulator"}
        <div class="grid-2">
            <div class="card">
                <h4>Offline Cue Simulator (Dry-Run)</h4>
                <div class="sim-controls">
                    <label class="field" style="flex: 1;">
                        <span>Simulated Pace (sec / slide)</span>
                        <input type="number" min="1" max="30" bind:value={slideDurationSec} />
                    </label>
                    <MaterialButton variant="contained" icon="play" on:click={runSimulation}>
                        Run Dry-Run
                    </MaterialButton>
                </div>

                {#if simResult}
                    <div class="sim-summary">
                        <span><strong>{simResult.projectName}</strong></span>
                        <span>{simResult.totalSteps} cues · ~{Math.round(simResult.estimatedDurationMs / 1000)}s</span>
                        <span class="ok">{simResult.okCount} OK</span>
                        <span class="warn">{simResult.warningCount} Warn</span>
                        <span class="err">{simResult.errorCount} Err</span>
                    </div>
                    <div class="trace-list">
                        {#each simResult.steps as step}
                            <div class="trace-row st-{step.status}">
                                <span class="t-time">{(step.timeMs / 1000).toFixed(0)}s</span>
                                <span class="t-lbl">{step.label}</span>
                                <span class="t-det">{step.detail}</span>
                            </div>
                        {/each}
                    </div>
                {:else}
                    <p class="hint">Click <strong>Run Dry-Run</strong> to simulate every slide, media cue, Audience Look, and DMX bank in your active project without hardware attached.</p>
                {/if}
            </div>

            <div class="card">
                <h4>Signal Watchdog & Auto-Recovery Health</h4>
                <div class="wd-banner ov-{watchdog.overall}">
                    Overall Signal Health: <strong>{watchdog.overall.toUpperCase()}</strong>
                </div>
                <div class="wd-list">
                    {#each watchdog.channels as ch}
                        <div class="wd-row">
                            <span class="wd-dot st-{ch.state}" />
                            <div class="wd-info">
                                <div class="wd-name">{ch.name}</div>
                                <div class="wd-sub">{ch.state.toUpperCase()}{ch.restarts ? ` · ${ch.restarts} auto-recoveries` : ""}{ch.lastIssue ? ` · ${ch.lastIssue}` : ""}</div>
                            </div>
                        </div>
                    {:else}
                        <p class="hint">No enabled outputs detected.</p>
                    {/each}
                </div>
            </div>
        </div>
    {:else if activeTab === "crdt"}
        <div class="grid-2">
            <div class="card">
                <h4>Zero-Conflict Real-Time CRDT LAN Sync</h4>
                <div class="meta-line">
                    Peer: <code>{localDoc.peerId}</code> · Clock: <strong>{localDoc.clock}</strong> · LAN: <strong>{crdtLanActive ? "LIVE" : "OFF"}</strong> (TX {crdtPacketsSent} / RX {crdtPacketsReceived})
                </div>

                <div class="lan-row">
                    <label class="field" style="flex: 1;">
                        <span>LAN Target / Broadcast IP</span>
                        <input type="text" bind:value={crdtTargetHost} disabled={crdtLanActive} />
                    </label>
                    <label class="field" style="width: 90px;">
                        <span>UDP Port</span>
                        <input type="number" bind:value={crdtPort} disabled={crdtLanActive} />
                    </label>
                    <MaterialButton variant={crdtLanActive ? "outlined" : "contained"} red={crdtLanActive} on:click={toggleCrdtLan}>
                        {crdtLanActive ? "Stop LAN" : "Start LAN"}
                    </MaterialButton>
                </div>

                {#if crdtKnownPeers.length}
                    <div class="meta-line">Connected Peers: <code>{crdtKnownPeers.join(", ")}</code></div>
                {/if}

                <label class="field">
                    <span>Field Path Key (e.g. activeAudienceLook, song.chorus.line1)</span>
                    <input type="text" bind:value={crdtKey} />
                </label>

                <label class="field">
                    <span>Local Edit Value</span>
                    <input type="text" bind:value={crdtValue} />
                </label>

                <MaterialButton variant="contained" icon="save" on:click={writeLocalCrdt}>
                    {crdtLanActive ? "Commit & Broadcast to LAN" : "Commit Local CRDT Operation"}
                </MaterialButton>

                <hr class="sep" />

                <label class="field">
                    <span>Simulate Remote Peer ({remotePeerName}) Concurrent Edit</span>
                    <input type="text" bind:value={remoteValue} />
                </label>

                <MaterialButton variant="outlined" icon="cloud_sync" on:click={simulateRemoteMerge}>
                    Merge Remote Peer Op (Zero Conflict)
                </MaterialButton>
            </div>

            <div class="card">
                <h4>Converged State & Operation Log</h4>
                <div class="crdt-state">
                    {#each materializedEntries as [k, v]}
                        <div class="kv-row">
                            <code>{k}</code>
                            <span>{String(v)}</span>
                        </div>
                    {:else}
                        <p class="hint">No CRDT registers written yet. Commit a local or remote edit to inspect deterministic convergence.</p>
                    {/each}
                </div>
            </div>
        </div>
    {/if}
</div>

<style>
    .copilot-root {
        display: flex;
        flex-direction: column;
        gap: 12px;
        min-width: 760px;
        max-width: 92vw;
    }

    .tabs {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        border-bottom: 1px solid var(--primary-lighter);
        padding-bottom: 10px;
    }

    .live-pill {
        font-size: 0.72em;
        padding: 1px 6px;
        border-radius: 999px;
        background: rgba(16, 185, 129, 0.22);
        color: #6ee7b7;
        border: 1px solid #10b981;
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
        font-size: 0.84em;
        font-weight: 600;
    }

    .tabs button.active {
        border-color: var(--secondary);
        background: rgba(59, 130, 246, 0.16);
    }

    .grid-2 {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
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
        font-size: 0.84em;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        opacity: 0.78;
    }

    .chk {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.84em;
        cursor: pointer;
    }

    .field {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: 0.8em;
    }

    .field input[type="text"],
    .field input[type="number"],
    .field select {
        background: var(--primary);
        color: var(--text);
        border: 1px solid var(--primary-lighter);
        border-radius: 6px;
        padding: 7px 9px;
    }

    .btn-row {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
    }

    .pred-box {
        padding: 10px;
        border-radius: 7px;
        background: var(--primary);
        border: 1px solid var(--primary-lighter);
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .pred-box.high {
        border-color: #10b981;
        background: rgba(16, 185, 129, 0.12);
    }

    .pred-head {
        display: flex;
        justify-content: space-between;
        font-size: 0.84em;
    }

    .conf {
        font-weight: 700;
        color: #6ee7b7;
    }

    .pred-snip {
        margin: 0;
        font-size: 0.8em;
        opacity: 0.8;
    }

    .stt-preview {
        font-size: 0.78em;
        padding: 8px;
        border-radius: 6px;
        background: var(--primary);
        opacity: 0.85;
        max-height: 90px;
        overflow-y: auto;
    }

    .sim-controls {
        display: flex;
        align-items: flex-end;
        gap: 10px;
    }

    .sim-summary {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 0.78em;
        padding: 7px 9px;
        border-radius: 6px;
        background: var(--primary);
    }
    .sim-summary .ok {
        color: #6ee7b7;
        font-weight: 700;
    }
    .sim-summary .warn {
        color: #fcd34d;
        font-weight: 700;
    }
    .sim-summary .err {
        color: #fca5a5;
        font-weight: 700;
    }

    .trace-list {
        display: flex;
        flex-direction: column;
        gap: 4px;
        max-height: 230px;
        overflow-y: auto;
        font-size: 0.76em;
    }

    .trace-row {
        display: grid;
        grid-template-columns: 38px 1fr;
        gap: 4px 8px;
        padding: 6px 8px;
        border-radius: 5px;
        background: var(--primary);
        border-left: 3px solid #10b981;
    }
    .trace-row.st-warning {
        border-left-color: #f59e0b;
    }
    .trace-row.st-error {
        border-left-color: #ef4444;
    }
    .t-time {
        opacity: 0.6;
        font-family: monospace;
    }
    .t-lbl {
        font-weight: 600;
    }
    .t-det {
        grid-column: 2;
        opacity: 0.72;
    }

    .wd-banner {
        padding: 8px 10px;
        border-radius: 6px;
        font-size: 0.82em;
        background: rgba(16, 185, 129, 0.16);
        border: 1px solid #10b981;
    }
    .wd-banner.ov-degraded {
        background: rgba(245, 158, 11, 0.16);
        border-color: #f59e0b;
    }
    .wd-banner.ov-critical {
        background: rgba(239, 68, 68, 0.16);
        border-color: #ef4444;
    }

    .wd-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
        max-height: 260px;
        overflow-y: auto;
    }

    .wd-row {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px;
        border-radius: 6px;
        background: var(--primary);
    }

    .wd-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #64748b;
        flex-shrink: 0;
    }
    .wd-dot.st-healthy {
        background: #10b981;
    }
    .wd-dot.st-reconnecting {
        background: #f59e0b;
    }
    .wd-dot.st-error {
        background: #ef4444;
    }

    .wd-name {
        font-size: 0.84em;
        font-weight: 600;
    }
    .wd-sub {
        font-size: 0.74em;
        opacity: 0.7;
    }

    .meta-line {
        font-size: 0.78em;
        opacity: 0.85;
    }

    .lan-row {
        display: flex;
        align-items: flex-end;
        gap: 8px;
    }

    .sep {
        border: none;
        border-top: 1px solid var(--primary-lighter);
        margin: 2px 0;
    }

    .crdt-state {
        display: flex;
        flex-direction: column;
        gap: 6px;
        max-height: 280px;
        overflow-y: auto;
    }

    .kv-row {
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 8px;
        border-radius: 6px;
        background: var(--primary);
        font-size: 0.82em;
    }

    .hint {
        margin: 0;
        font-size: 0.82em;
        opacity: 0.72;
        line-height: 1.4;
    }

    .warn-text {
        color: #fcd34d;
        opacity: 1;
    }

    .sample-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }

    .chip {
        padding: 4px 8px;
        border-radius: 999px;
        border: 1px solid var(--primary-lighter);
        background: var(--primary);
        color: var(--text);
        font-size: 0.74em;
        cursor: pointer;
    }

    .chip:hover {
        border-color: var(--secondary);
    }

    .ref-badge {
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .lang-tag {
        font-size: 0.72em;
        font-weight: 700;
        padding: 1px 5px;
        border-radius: 4px;
        background: rgba(59, 130, 246, 0.22);
        color: #93c5fd;
    }

    .bible-ver {
        font-size: 0.74em;
        opacity: 0.7;
    }

    .verse-preview {
        margin: 0;
        font-size: 0.84em;
        line-height: 1.45;
        max-height: 110px;
        overflow-y: auto;
    }

    .hist-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-top: 4px;
    }

    .link-btn {
        background: transparent;
        border: none;
        color: #93c5fd;
        cursor: pointer;
        font-size: 0.76em;
        padding: 0;
    }

    .scripture-hist {
        display: flex;
        flex-direction: column;
        gap: 6px;
        max-height: 200px;
        overflow-y: auto;
    }

    .hist-row {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 8px;
        padding: 7px 8px;
        border-radius: 6px;
        background: var(--primary);
        font-size: 0.78em;
    }

    .hist-main {
        min-width: 0;
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }

    .hist-top {
        display: flex;
        justify-content: space-between;
        gap: 8px;
    }

    .hist-meta {
        font-size: 0.88em;
        opacity: 0.65;
        white-space: nowrap;
    }

    .hist-text {
        opacity: 0.8;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .hist-actions {
        display: flex;
        gap: 4px;
        flex-shrink: 0;
    }

    .mini-btn {
        padding: 3px 7px;
        border-radius: 5px;
        border: 1px solid var(--primary-lighter);
        background: var(--primary-darker);
        color: var(--text);
        font-size: 0.88em;
        cursor: pointer;
    }

    .mini-btn:hover {
        border-color: var(--secondary);
    }
</style>
