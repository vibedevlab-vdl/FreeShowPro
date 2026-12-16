import { beforeEach, describe, expect, it, vi } from "vitest"
import { get } from "svelte/store"
import {
    activeAudienceLook,
    activeProject,
    audienceLooks,
    broadcastMode,
    customFonts,
    maskPresets,
    outLocked,
    outputs,
    projects,
    shows,
    showsCache,
    styles,
    volunteerSafeMode
} from "../stores"
import {
    applyAudienceLook,
    arrayToLayersRecord,
    buildStarterAudienceLooks,
    clearAnnouncementSlide,
    clearLiveMessage,
    clearOutputMask,
    clearProps,
    clearStagedPreview,
    createAudienceLook,
    createDefaultLayerState,
    disableVolunteerSafeMode,
    enableVolunteerSafeMode,
    ensureAudienceLooks,
    ensureMaskPresets,
    hashVolunteerPin,
    isVolunteerRestricted,
    layersRecordToArray,
    runPreShowFlightCheck,
    setAnnouncementSlide,
    setLiveMessage,
    setOutputMask,
    stagePreviewSlide,
    takePreviewToProgram,
    toggleBroadcastMode,
    toggleProp
} from "./proFeatures"

describe("FreeShow Pro Phase 1 (8-Layer, Audience Looks, PVW/PGM, Volunteer Mode, Flight Check)", () => {
    beforeEach(() => {
        outputs.set({
            main: {
                id: "main",
                enabled: true,
                active: true,
                name: "Main Sanctuary",
                color: "#F0008C",
                bounds: { x: 0, y: 0, width: 1920, height: 1080 },
                screen: null,
                style: "default",
                out: {}
            },
            stream: {
                id: "stream",
                enabled: true,
                active: true,
                name: "Livestream",
                color: "#10b981",
                bounds: { x: 1920, y: 0, width: 1920, height: 1080 },
                screen: null,
                style: "default",
                out: {}
            }
        })
        styles.set({
            default: {
                name: "Default",
                layers: ["background", "slide", "overlays"]
            }
        })
        audienceLooks.set({})
        activeAudienceLook.set("")
        maskPresets.set({})
        outLocked.set(false)
        broadcastMode.set({
            enabled: false,
            stagedSlide: null,
            stagedBackground: null,
            transitionType: "fade",
            transitionDuration: 500,
            tBar: 0
        })
        volunteerSafeMode.set({
            enabled: false,
            allowEdit: false,
            allowSettings: false,
            allowDelete: false,
            allowLooks: true
        })
        projects.set({})
        activeProject.set(null)
        shows.set({})
        showsCache.set({})
        customFonts.set([])
    })

    describe("8-Layer Conversion & Backward Compatibility", () => {
        it("treats legacy 3-layer arrays as enabling new opt-out broadcast layers by default", () => {
            const rec = arrayToLayersRecord(["background", "slide", "overlays"])
            expect(rec).toEqual({
                background: true,
                slide: true,
                announcement: true,
                props: true,
                overlays: true,
                effects: true,
                message: true,
                mask: true
            })
        })

        it("round-trips disabled broadcast layers accurately via opt-out tokens", () => {
            const custom = createDefaultLayerState({
                background: false,
                announcement: false,
                props: false,
                effects: false,
                message: false,
                mask: false
            })
            const arr = layersRecordToArray(custom)
            expect(arr).toContain("!announcement")
            expect(arr).toContain("!props")
            expect(arr).toContain("!effects")
            expect(arr).toContain("!message")
            expect(arr).toContain("!mask")
            expect(arr).not.toContain("background")
            expect(arrayToLayersRecord(arr)).toEqual(custom)
        })
    })

    describe("Audience Looks Multi-Output Routing", () => {
        it("builds starter looks and applies per-output 8-layer routing + mask atomically", () => {
            ensureMaskPresets()
            const looks = ensureAudienceLooks()
            expect(Object.keys(looks).length).toBeGreaterThanOrEqual(4)

            const ltLook = looks.look_livestream_lt
            expect(ltLook.outputs.main.layers.background).toBe(true)
            expect(ltLook.outputs.stream.layers.background).toBe(false)

            // Attach a mask preset to main output in the look
            audienceLooks.update((all) => {
                all.look_livestream_lt.outputs.main.maskId = "letterbox_cinema"
                return { ...all }
            })

            const ok = applyAudienceLook("look_livestream_lt")
            expect(ok).toBe(true)
            expect(get(activeAudienceLook)).toBe("look_livestream_lt")

            const updatedOutputs = get(outputs)
            const updatedStyles = get(styles)
            const mainStyle = updatedStyles[updatedOutputs.main.style || ""]
            const streamStyle = updatedStyles[updatedOutputs.stream.style || ""]

            expect(arrayToLayersRecord(mainStyle.layers).background).toBe(true)
            expect(arrayToLayersRecord(streamStyle.layers).background).toBe(false)
            expect(updatedOutputs.main.out?.mask?.shape).toBe("letterbox")
        })

        it("creates a custom Audience Look capturing current output states", () => {
            const created = createAudienceLook("Youth Night", "#f59e0b", "Custom routing")
            expect(created.name).toBe("Youth Night")
            expect(Object.keys(created.outputs)).toContain("main")
            expect(Object.keys(created.outputs)).toContain("stream")
            expect(get(audienceLooks)[created.id]).toBeDefined()
        })
    })

    describe("Dedicated Layers: Messages, Props, Masks, Announcements", () => {
        it("triggers, auto-clears, and manually clears Live Messages", () => {
            vi.useFakeTimers()
            setLiveMessage({ text: "Parent #42 Nursery", position: "top", ticker: true, expiresAt: Date.now() + 2000 })
            expect(get(outputs).main.out?.message?.text).toBe("Parent #42 Nursery")
            expect(get(outputs).main.out?.message?.ticker).toBe(true)

            vi.advanceTimersByTime(2100)
            expect(get(outputs).main.out?.message).toBeNull()

            setLiveMessage({ text: "Persistent Alert" })
            expect(get(outputs).main.out?.message?.text).toBe("Persistent Alert")
            clearLiveMessage()
            expect(get(outputs).main.out?.message).toBeNull()
            vi.useRealTimers()
        })

        it("toggles persistent Props independently of overlays and clears cleanly", () => {
            toggleProp("logo_bug")
            expect(get(outputs).main.out?.props).toEqual(["logo_bug"])
            toggleProp("social_badge")
            expect(get(outputs).main.out?.props).toEqual(["logo_bug", "social_badge"])
            toggleProp("logo_bug")
            expect(get(outputs).main.out?.props).toEqual(["social_badge"])
            clearProps()
            expect(get(outputs).main.out?.props).toEqual([])
        })

        it("sets and clears Output Masks and independent Announcement slides", () => {
            setOutputMask({ shape: "rounded", borderRadius: 48, insetTop: 5, insetBottom: 5 })
            expect(get(outputs).main.out?.mask?.shape).toBe("rounded")
            clearOutputMask()
            expect(get(outputs).main.out?.mask).toBeNull()

            setAnnouncementSlide({ id: "show_ann", layout: "default", index: 0, line: 0 })
            expect(get(outputs).main.out?.announcement?.id).toBe("show_ann")
            clearAnnouncementSlide()
            expect(get(outputs).main.out?.announcement).toBeNull()
        })
    })

    describe("Broadcast Preview / Program (PVW/PGM) Switcher", () => {
        it("stages slides into PVW without changing live PGM until TAKE/CUT", () => {
            outputs.update((all) => {
                all.main.out = { slide: { id: "temp", tempItems: [] } }
                return { ...all }
            })
            expect(get(outputs).main.out?.slide?.id).toBe("temp")

            toggleBroadcastMode(true)
            // Stage next slide in PVW without touching PGM
            stagePreviewSlide({ id: "tempText", tempItems: [] })
            expect(get(outputs).main.out?.slide?.id).toBe("temp")
            expect(get(broadcastMode).stagedSlide?.id).toBe("tempText")

            // Execute CUT to push PVW -> PGM
            const taken = takePreviewToProgram("cut")
            expect(taken).toBe(true)
            expect(get(outputs).main.out?.slide?.id).toBe("tempText")
            expect(get(broadcastMode).stagedSlide).toBeNull()
            expect(get(broadcastMode).enabled).toBe(true)

            // Clear PVW
            stagePreviewSlide({ id: "temp", tempItems: [] })
            expect(get(broadcastMode).stagedSlide?.id).toBe("temp")
            clearStagedPreview()
            expect(get(broadcastMode).stagedSlide).toBeNull()
        })
    })

    describe("Volunteer Safe Mode & PIN Lock", () => {
        it("locks edit/settings/delete and enforces PIN on unlock", () => {
            enableVolunteerSafeMode({ pin: "2468", allowLooks: true })
            expect(get(volunteerSafeMode).enabled).toBe(true)
            expect(get(volunteerSafeMode).pinHash).toBe(hashVolunteerPin("2468"))
            expect(isVolunteerRestricted("edit")).toBe(true)
            expect(isVolunteerRestricted("settings")).toBe(true)
            expect(isVolunteerRestricted("delete")).toBe(true)
            expect(isVolunteerRestricted("looks")).toBe(false)

            const wrong = disableVolunteerSafeMode("0000")
            expect(wrong.success).toBe(false)
            expect(get(volunteerSafeMode).enabled).toBe(true)

            const right = disableVolunteerSafeMode("2468")
            expect(right.success).toBe(true)
            expect(get(volunteerSafeMode).enabled).toBe(false)
            expect(isVolunteerRestricted("settings")).toBe(false)
        })
    })

    describe("Pre-Show Flight Check Diagnostics", () => {
        it("detects critical output issues, overlapping bounds, hidden slide layer, and missing shows", () => {
            // Case 1: No enabled outputs -> critical
            outputs.update((o) => {
                o.main.enabled = false
                o.stream.enabled = false
                return o
            })
            const critReport = runPreShowFlightCheck()
            expect(critReport.criticalCount).toBeGreaterThanOrEqual(1)
            expect(critReport.items.some((i) => i.id === "outputs_none")).toBe(true)
            expect(critReport.score).toBeLessThan(80)

            // Case 2: Overlapping bounds + hidden slide layer + missing show in project
            outputs.set({
                main: {
                    id: "main",
                    enabled: true,
                    active: true,
                    name: "Main",
                    color: "#fff",
                    bounds: { x: 0, y: 0, width: 1920, height: 1080 },
                    screen: null,
                    style: "no_slide",
                    out: {}
                },
                dup: {
                    id: "dup",
                    enabled: true,
                    active: true,
                    name: "Dup",
                    color: "#fff",
                    bounds: { x: 0, y: 0, width: 1920, height: 1080 },
                    screen: null,
                    style: "default",
                    out: {}
                }
            })
            styles.set({
                default: { name: "Default", layers: ["background", "slide", "overlays"] },
                no_slide: { name: "No Slide", layers: ["background"] }
            })
            projects.set({
                p1: {
                    name: "Sunday Morning",
                    created: Date.now(),
                    parent: "default",
                    shows: [{ id: "missing_show_id", type: "show" }]
                }
            })
            activeProject.set("p1")

            const diag = runPreShowFlightCheck()
            expect(diag.items.some((i) => i.id === "outputs_overlap")).toBe(true)
            expect(diag.items.some((i) => i.id === "look_slide_hidden")).toBe(true)
            expect(diag.items.some((i) => i.id === "shows_missing")).toBe(true)
        })

        it("reports 100% readiness on a clean, verified production setup", () => {
            const starters = buildStarterAudienceLooks()
            expect(Object.keys(starters).length).toBe(4)

            shows.set({
                s1: { name: "Amazing Grace", category: "song", timestamps: { created: Date.now(), modified: null, used: null } }
            })
            showsCache.set({
                s1: {
                    name: "Amazing Grace",
                    category: "song",
                    settings: { activeLayout: "default", template: null },
                    timestamps: { created: Date.now(), modified: null, used: null },
                    meta: {},
                    slides: {
                        sl1: {
                            group: "Verse",
                            color: null,
                            settings: {},
                            notes: "",
                            items: [{ style: "", lines: [{ align: "", text: [{ value: "Amazing grace", style: "font-family: CMGSans;" }] }] }]
                        }
                    },
                    layouts: { default: { name: "Default", notes: "", slides: [{ id: "sl1" }] } },
                    media: {}
                }
            })
            projects.set({
                p1: { name: "Sunday Service", created: Date.now(), parent: "default", shows: [{ id: "s1", type: "show" }] }
            })
            activeProject.set("p1")

            const cleanReport = runPreShowFlightCheck()
            expect(cleanReport.criticalCount).toBe(0)
            expect(cleanReport.warningCount).toBe(0)
            expect(cleanReport.score).toBe(100)
        })
    })
})
