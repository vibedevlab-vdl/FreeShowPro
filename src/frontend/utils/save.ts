import { get } from "svelte/store"
import { Main } from "../../types/IPC/Main"
import type { Projects } from "../../types/Projects"
import type { Shows } from "../../types/Show"
import { stopAllChannelRecordings } from "../audio/audioChannelRecorder"
import { customActionActivation } from "../components/actions/actions"
import { stopMediaRecorder } from "../components/drawer/live/recorder"
import { stopAllInteractions } from "../components/drawer/pages/interactions"
import { clone } from "../components/helpers/array"
import { isOutCleared, updateSyncedOutputs } from "../components/helpers/output"
import { sendMain } from "../IPC/main"
import {
    actionTags,
    actions,
    activeAudienceLook,
    activePopup,
    activeProject,
    activeScenes,
    ai,
    alertMessage,
    alertUpdates,
    audienceLooks,
    audioChannelsData,
    audioEffectPresets,
    audioEffects,
    audioFolders,
    audioPlaylists,
    audioRouting,
    audioStreams,
    autoOutput,
    autosave,
    calendarAddShow,
    calendars,
    categories,
    cloudSyncData,
    contentProviderData,
    providerItemLinks,
    customFonts,
    customMetadata,
    customizedIcons,
    deletedDefaults,
    deletedShows,
    disabledServers,
    drawSettings,
    drawer,
    drawerTabsData,
    driveData,
    driveKeys,
    effects,
    effectsLibrary,
    emitters,
    errorHasOccurred,
    events,
    folders,
    formatNewShow,
    fullColors,
    globalRegexes,
    globalTags,
    groupNumbers,
    groups,
    interactions,
    labelsDisabled,
    language,
    lockedOverlays,
    maskPresets,
    maxConnections,
    media,
    mediaFolders,
    mediaOptions,
    mediaTags,
    metronome,
    obsData,
    openedFolders,
    outLocked,
    outputs,
    overlayCategories,
    overlays,
    playerTags,
    playerVideos,
    ports,
    profiles,
    projectTemplates,
    projects,
    providerConnections,
    redoHistory,
    renamedShows,
    resized,
    saved,
    scenes,
    scriptureSettings,
    scriptures,
    scripturesCache,
    serverData,
    shows,
    showsCache,
    slidesOptions,
    sorted,
    special,
    splitLines,
    stageShows,
    statusIndicator,
    styles,
    syncedOutputs,
    templateCategories,
    templates,
    textCache,
    theme,
    themes,
    timeFormat,
    timecode,
    timeline,
    timerTags,
    timers,
    transitionData,
    undoHistory,
    usageLog,
    variableTags,
    variables,
    videoMarkers,
    volunteerSafeMode
} from "../stores"
import type { SaveActions, SaveData, SaveList, SaveListSettings, SaveListSyncedSettings } from "./../../types/Save"
import { isSyncing, socketDisconnect, syncWithCloud } from "./cloudSync"
import { newToast, setStatus, startAutosave } from "./common"
import { syncDrive } from "./drive"
import { fingerprintProjects, fingerprintShowsCache } from "./performanceGuard"
import { autoDisableRemoteController, stopRemoteController } from "./remoteController"

let savePromise: Promise<void> | null = null
let resolveSave: (() => void) | null = null
let pendingSave: { closeWhenFinished: boolean; customTriggers: SaveActions } | null = null
const pendingUnsavedTimers: { [key: string]: NodeJS.Timeout } = {}

export function save(closeWhenFinished = false, customTriggers: SaveActions = {}) {
    updateSyncedOutputs()
    startAutosave() // reset auto save timer

    // don't save again while saving
    if (get(statusIndicator) === "saving") {
        pendingSave = {
            closeWhenFinished: !!(pendingSave?.closeWhenFinished || closeWhenFinished),
            customTriggers: { ...pendingSave?.customTriggers, ...customTriggers }
        }
        return savePromise || Promise.resolve()
    }

    console.info("SAVING...")
    if ((!customTriggers.autosave || !get(saved)) && !customTriggers.backup) {
        setStatus("saving")
        customActionActivation("save")
    }

    if (closeWhenFinished) {
        alertMessage.set("actions.closing")
        activePopup.set("alert")
    }

    // reset auto backup timer
    if (customTriggers.backup) {
        special.update((s) => {
            // subtract one hour from time to keep it relatively the same with each backup
            s.autoBackupPrevious = Date.now() - 3600000
            return s
        })
    }

    // strip runtime state that should not save
    const sanitizedOutputs = clone(get(outputs))
    Object.values(sanitizedOutputs).forEach((out: any) => {
        if (out.webrtcData) out.webrtcData.streaming = false
        if (out.rtmpData) out.rtmpData.streaming = false
    })

    const settings: { [key in SaveListSettings]: any } = {
        initialized: true,
        activeProject: get(activeProject),
        alertUpdates: get(alertUpdates),
        audioFolders: get(audioFolders),
        autoOutput: get(autoOutput),
        maxConnections: get(maxConnections),
        ports: get(ports),
        disabledServers: get(disabledServers),
        serverData: get(serverData),
        autosave: get(autosave),
        timeFormat: get(timeFormat),
        // events: get(events),
        lockedOverlays: get(lockedOverlays),
        activeScenes: get(activeScenes),
        drawer: get(drawer),
        drawerTabsData: get(drawerTabsData),
        groupNumbers: get(groupNumbers),
        fullColors: get(fullColors),
        formatNewShow: get(formatNewShow),
        labelsDisabled: get(labelsDisabled),
        language: get(language),
        customFonts: get(customFonts),
        mediaFolders: get(mediaFolders),
        mediaOptions: get(mediaOptions),
        openedFolders: get(openedFolders),
        outLocked: get(outLocked),
        outputs: sanitizedOutputs,
        sorted: get(sorted),
        resized: get(resized),
        slidesOptions: get(slidesOptions),
        splitLines: get(splitLines),
        // templates: get(templates),
        theme: get(theme),
        transitionData: get(transitionData),
        // themes: get(themes),
        audioRouting: get(audioRouting),
        audioChannelsData: get(audioChannelsData),
        cloudSyncData: get(cloudSyncData),
        driveData: get(driveData),
        calendarAddShow: get(calendarAddShow),
        metronome: get(metronome),
        audioEffects: get(audioEffects),
        audioEffectPresets: get(audioEffectPresets),
        effectsLibrary: get(effectsLibrary),
        special: get(special),
        timeline: get(timeline),
        timecode: get(timecode),
        contentProviderData: get(contentProviderData),
        obsData: get(obsData),
        ai: get(ai),
        audienceLooks: get(audienceLooks),
        activeAudienceLook: get(activeAudienceLook),
        maskPresets: get(maskPresets),
        volunteerSafeMode: get(volunteerSafeMode)
    }

    const syncedSettings: { [key: string]: any } = {}
    Object.entries(getSyncedSettings()).forEach(([key, store]) => {
        syncedSettings[key] = get(store)
    })

    // cancel any stale debounced unsaved checks so they can't fire after this save completes
    for (const key of Object.keys(pendingUnsavedTimers)) {
        clearTimeout(pendingUnsavedTimers[key])
        delete pendingUnsavedTimers[key]
    }

    const deletedShowsSnapshot = [...get(deletedShows)]
    const renamedShowsSnapshot = [...get(renamedShows)]

    const allSavedData: SaveData = {
        // SETTINGS
        SETTINGS: settings,
        SYNCED_SETTINGS: syncedSettings,
        // SHOWS
        SHOWS: get(shows),
        STAGE: get(stageShows),
        // STORES
        PROJECTS: { projects: get(projects), folders: get(folders), projectTemplates: get(projectTemplates) },
        OVERLAYS: get(overlays),
        TEMPLATES: get(templates),
        EVENTS: get(events),
        MEDIA: get(media),
        THEMES: get(themes),
        DRIVE_API_KEY: get(driveKeys),
        // CACHES SAVED TO MULTIPLE FILES
        showsCache: get(showsCache),
        scripturesCache: get(scripturesCache),
        deletedShows: deletedShowsSnapshot,
        renamedShows: renamedShowsSnapshot,
        // CACHES
        CACHE: { text: get(textCache) },
        HISTORY: { undo: get(undoHistory), redo: get(redoHistory) },
        USAGE: get(usageLog),
        // SAVE INFO DATA
        closeWhenFinished,
        customTriggers
    }

    deletedShows.set([])
    renamedShows.set([])

    if (customTriggers.backup) newToast("settings.backup_started")

    return (savePromise = new Promise<void>((resolve) => {
        const timer = setTimeout(() => resolveSave?.(), 10000)
        resolveSave = () => {
            clearTimeout(timer)
            resolveSave = savePromise = null
            resolve()
        }

        // IPC already performs structured clone; avoid duplicating the entire multi-MB DB in renderer RAM
        try {
            sendMain(Main.SAVE, allSavedData)
        } catch {
            sendMain(Main.SAVE, clone(allSavedData))
        }
    }))
}

export function getSyncedSettings(): { [key in SaveListSyncedSettings]: any } {
    return {
        categories,
        drawSettings,
        groups,
        overlayCategories,
        scriptures,
        scriptureSettings,
        templateCategories,
        styles,
        profiles,
        timers,
        variables,
        scenes,
        interactions,
        audioStreams,
        audioPlaylists,
        midiIn: actions,
        emitters,
        playerVideos,
        videoMarkers,
        calendars,
        mediaTags,
        playerTags,
        actionTags,
        variableTags,
        timerTags,
        customizedIcons,
        globalTags,
        globalRegexes,
        customMetadata,
        effects,
        deletedDefaults,
        syncedOutputs,
        providerItemLinks
    }
}

export async function saveComplete({ closeWhenFinished, customTriggers }: { closeWhenFinished: boolean; customTriggers?: SaveActions }) {
    resolveSave?.()

    if (pendingSave) {
        const next = pendingSave
        pendingSave = null
        setStatus("")
        await save(next.closeWhenFinished || closeWhenFinished, next.customTriggers)
        return
    }

    const alreadySaved = get(saved)
    if (!closeWhenFinished) {
        if ((!customTriggers?.autosave || !alreadySaved) && !customTriggers?.backup) setStatus("saved", 1)

        saved.set(true)
        console.info("SAVED!")
    }

    // cloud sync (only when autosaving or closing)
    if ((customTriggers?.autosave || closeWhenFinished) && (get(providerConnections).churchApps || get(cloudSyncData).enabled || !get(driveData)?.mainFolderId)) {
        if (closeWhenFinished) {
            alertMessage.set("actions.closing")
            activePopup.set("alert")
        }

        let shouldSync = true
        if (customTriggers?.autosave) {
            // don't sync if already saved or if a slide is currently outputted or if cloud sync is in progress
            if (alreadySaved || !isOutCleared("slide") || isSyncing) shouldSync = false
        }

        if (shouldSync) await syncWithCloud(false, closeWhenFinished)

        if (closeWhenFinished) {
            await socketDisconnect()
            closeApp()
        }
        return
    }

    if (customTriggers?.backup || customTriggers?.reset) return

    // DEPRECATED drive sync
    const mainFolderId = get(driveData)?.mainFolderId
    if (!mainFolderId || get(driveData)?.disabled === true || !Object.keys(get(driveKeys)).length) {
        if (closeWhenFinished) closeApp()

        return
    }

    syncDrive(false, closeWhenFinished)
}

export function initializeClosing(skipPopup = false) {
    // don't save automatically if an error has happened in case it breaks something
    if (!skipPopup && (get(special).showClosePopup || get(errorHasOccurred))) activePopup.set("unsaved")
    // "saved" does not count for all minor changes, but should be fine
    else if (get(saved) && get(statusIndicator) !== "saving") saveComplete({ closeWhenFinished: true })
    else save(true)
}

export async function closeApp() {
    try {
        const timeout = <T>(promise: Promise<T>, ms: number): Promise<T | void> => {
            return Promise.race([promise, new Promise<void>((resolve) => setTimeout(resolve, ms))])
        }

        await timeout(stopAllInteractions(), 500)
        await timeout(stopRemoteController(), 500)
        autoDisableRemoteController()

        await timeout(stopMediaRecorder(), 3000)
        await timeout(stopAllChannelRecordings(), 3000)
    } catch (e) {
        console.error("Could not stop interactions before closing!", e)
    }

    sendMain(Main.CLOSE)
}

// GET SAVED STATE

const customFingerprintListener: Record<string, (data: any) => string> = {
    showsCache: (data: Shows) => fingerprintShowsCache(data),
    projects: (data: Projects) => fingerprintProjects(data)
}

export function unsavedUpdater() {
    // Store compact 16-byte hashes instead of multi-MB JSON strings and never deep-clone showsCache/projects on every edit
    const cachedHashes: { [key: string]: string } = {}
    const s = { ...saveList, folders, projects, showsCache, stageShows, deletedShows, renamedShows }

    let initialized = false
    Object.keys(s).forEach((id) => {
        if (!s[id]) return

        const fingerprintFn = customFingerprintListener[id]

        s[id].subscribe((a: any) => {
            if (!initialized) return

            if (fingerprintFn && a) {
                if (pendingUnsavedTimers[id]) clearTimeout(pendingUnsavedTimers[id])
                pendingUnsavedTimers[id] = setTimeout(() => {
                    delete pendingUnsavedTimers[id]
                    const latest = get(s[id])
                    if (!latest) return
                    const hash = fingerprintFn(latest)
                    if (cachedHashes[id] === hash) return
                    cachedHashes[id] = hash
                    saved.set(false)
                }, 100)
                return
            }

            saved.set(false)
            if (id === "deletedShows" || id === "renamedShows") {
                setTimeout(() => saved.set(false))
            }
        })

        // set initial compact fingerprint on load
        if (fingerprintFn) {
            const store = get(s[id])
            if (store) {
                try {
                    cachedHashes[id] = fingerprintFn(store)
                } catch (e) {
                    console.debug("Could not cache custom listener fingerprint for:", id, e)
                }
            }
        }
    })

    initialized = true
}

const saveList: { [key in SaveList]: any } = {
    initialized: null,
    activeProject: null,
    alertUpdates,
    audioFolders,
    autoOutput,
    categories,
    autosave,
    timeFormat,
    maxConnections,
    ports,
    disabledServers,
    serverData,
    events,
    lockedOverlays: null,
    activeScenes: null,
    drawer: null,
    drawerTabsData: null,
    drawSettings,
    groupNumbers,
    fullColors,
    formatNewShow,
    groups,
    labelsDisabled,
    language,
    customFonts: null,
    mediaFolders,
    mediaOptions,
    openedFolders: null,
    outLocked: null,
    outputs: null,
    sorted: null,
    styles,
    profiles,
    overlayCategories,
    overlays,
    playerVideos,
    resized: null,
    scriptures,
    scriptureSettings,
    slidesOptions,
    splitLines,
    templateCategories,
    templates,
    scenes,
    timers,
    variables,
    interactions,
    audioStreams,
    audioPlaylists,
    theme,
    themes,
    transitionData,
    audioChannelsData,
    midiIn: actions,
    emitters,
    videoMarkers,
    calendars: null,
    mediaTags,
    playerTags,
    actionTags,
    variableTags,
    timerTags,
    customizedIcons,
    driveKeys,
    cloudSyncData,
    driveData,
    calendarAddShow: null,
    metronome: null,
    audioEffects: null,
    audioEffectPresets: null,
    effectsLibrary: null,
    special,
    timeline: null,
    timecode: null,
    globalTags,
    globalRegexes: null,
    customMetadata: null,
    contentProviderData,
    providerItemLinks,
    obsData: null,
    effects,
    audioRouting,
    deletedDefaults: null,
    syncedOutputs,
    ai: ai,
    audienceLooks,
    activeAudienceLook: null,
    maskPresets,
    volunteerSafeMode: null
}
