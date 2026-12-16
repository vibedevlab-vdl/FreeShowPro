import { beforeEach, describe, expect, it, vi } from "vitest"
import { get } from "svelte/store"
import {
    activeProject,
    activeShow,
    historyCacheCount,
    isOptimizedMode,
    loadedMediaThumbnails,
    outputs,
    projects,
    redoHistory,
    showsCache,
    showTextAnimation,
    undoHistory
} from "../stores"
import {
    activePerformanceProfile,
    applyPerformanceProfile,
    fastStringHash,
    fingerprintProjects,
    fingerprintShowsCache,
    getActivePerformanceProfileSpec,
    getSharedTickSubscriberCount,
    pruneFrontendCaches,
    shallowStringArrayEqual,
    subscribeSharedSecondTick
} from "./performanceGuard"

describe("FreeShowPro Performance Guard & Safe Memory Pruner", () => {
    beforeEach(() => {
        activeShow.set(null)
        activeProject.set(null)
        projects.set({})
        outputs.set({})
        showsCache.set({})
        undoHistory.set([])
        redoHistory.set([])
        loadedMediaThumbnails.set({})
        isOptimizedMode.set(false)
        showTextAnimation.set({ mode: "word", effect: "fade_up", staggerMs: 45, durationMs: 400 })
        activePerformanceProfile.set("balanced")
    })

    it("evicts idle cached shows while strictly protecting active show, active project, and live outputs", () => {
        const fakeShows: any = {}
        for (let i = 0; i < 25; i++) {
            fakeShows[`show_${i}`] = { name: `Show ${i}`, slides: {}, layouts: {}, media: {}, settings: {}, meta: {}, timestamps: {} }
        }
        showsCache.set(fakeShows)
        activeShow.set({ id: "show_0", type: "show" })
        projects.set({
            p1: { name: "Sunday", created: 1, parent: "default", shows: [{ id: "show_1", type: "show" }] }
        })
        activeProject.set("p1")
        outputs.set({
            main: {
                enabled: true,
                active: true,
                name: "Main",
                color: "#3b82f6",
                bounds: { x: 0, y: 0, width: 1920, height: 1080 },
                screen: null,
                out: {
                    slide: { id: "show_2", layout: "default", index: 0 },
                    announcement: { id: "show_3", layout: "default", index: 0 }
                }
            }
        })

        // Add 60 undo items
        undoHistory.set(Array.from({ length: 60 }, (_, i) => ({ id: "SLIDES", time: i }) as any))
        redoHistory.set(Array.from({ length: 40 }, (_, i) => ({ id: "SLIDES", time: i }) as any))

        const stats = pruneFrontendCaches(10, 20)
        expect(stats.evictedShows).toBe(15)
        expect(stats.trimmedHistory).toBe(60) // 40 from undo + 20 from redo

        const remaining = get(showsCache)
        expect(Object.keys(remaining)).toHaveLength(10)
        expect(remaining.show_0).toBeDefined() // active show
        expect(remaining.show_1).toBeDefined() // active project
        expect(remaining.show_2).toBeDefined() // live slide output
        expect(remaining.show_3).toBeDefined() // live announcement output
    })

    it("evicts only oldest thumbnails above cap so recent visible thumbnails stay warm", () => {
        const thumbs: Record<string, string> = {}
        for (let i = 0; i < 75; i++) thumbs[`media_${i}`] = `thumb_${i}.jpg`
        loadedMediaThumbnails.set(thumbs)

        const stats = pruneFrontendCaches(30, 50, 60)
        expect(stats.clearedThumbnails).toBe(15)

        const remaining = get(loadedMediaThumbnails)
        expect(Object.keys(remaining)).toHaveLength(60)
        expect(remaining.media_0).toBeUndefined()
        expect(remaining.media_14).toBeUndefined()
        expect(remaining.media_15).toBe("thumb_15.jpg")
        expect(remaining.media_74).toBe("thumb_74.jpg")
    })

    it("applies Ultra-Light Eco mode and Broadcast High-FPS profiles accurately", () => {
        const eco = applyPerformanceProfile("eco")
        expect(eco.profile.id).toBe("eco")
        expect(get(activePerformanceProfile)).toBe("eco")
        expect(getActivePerformanceProfileSpec().id).toBe("eco")
        expect(get(isOptimizedMode)).toBe(true)
        expect(get(historyCacheCount)).toBe(25)
        expect(get(showTextAnimation).mode).toBe("none")

        const bcast = applyPerformanceProfile("broadcast")
        expect(bcast.profile.id).toBe("broadcast")
        expect(getActivePerformanceProfileSpec().recommendedNdiFps).toBe(60)
        expect(get(isOptimizedMode)).toBe(false)
        expect(get(historyCacheCount)).toBe(75)
    })

    it("performs zero-allocation shallow string array equality accurately", () => {
        const arr = ["background", "slide", "overlays"]
        expect(shallowStringArrayEqual(arr, arr)).toBe(true)
        expect(shallowStringArrayEqual(arr, ["background", "slide", "overlays"])).toBe(true)
        expect(shallowStringArrayEqual(arr, ["background", "overlays", "slide"])).toBe(false)
        expect(shallowStringArrayEqual(arr, ["background", "slide"])).toBe(false)
        expect(shallowStringArrayEqual([], [])).toBe(true)
        expect(shallowStringArrayEqual(null, null)).toBe(true)
        expect(shallowStringArrayEqual(null, [])).toBe(false)
    })

    it("computes deterministic 16-char fastStringHash fingerprints", () => {
        const h1 = fastStringHash("FreeShowPro Studio")
        const h2 = fastStringHash("FreeShowPro Studio")
        const h3 = fastStringHash("FreeShowPro studio")
        expect(h1).toHaveLength(16)
        expect(h1).toBe(h2)
        expect(h1).not.toBe(h3)
    })

    it("fingerprints showsCache without mutating inputs while ignoring timestamps, settings, and slide.id", () => {
        const base: Record<string, any> = {
            s1: {
                name: "Amazing Grace",
                timestamps: { created: 100, modified: 200 },
                settings: { activeLayout: "l1" },
                slides: {
                    sl1: { id: "sl1", group: "Verse 1", items: [{ lines: [{ text: [{ value: "Amazing grace" }] }] }] }
                }
            }
        }
        const onlyIgnoredChanged: Record<string, any> = {
            s1: {
                name: "Amazing Grace",
                timestamps: { created: 100, modified: 999999 },
                settings: { activeLayout: "l2" },
                slides: {
                    sl1: { id: "different_runtime_id", group: "Verse 1", items: [{ lines: [{ text: [{ value: "Amazing grace" }] }] }] }
                }
            }
        }
        const contentChanged: Record<string, any> = {
            s1: {
                name: "Amazing Grace",
                timestamps: { created: 100, modified: 200 },
                settings: { activeLayout: "l1" },
                slides: {
                    sl1: { id: "sl1", group: "Verse 1", items: [{ lines: [{ text: [{ value: "How sweet the sound" }] }] }] }
                }
            }
        }

        const fBase = fingerprintShowsCache(base)
        const fIgnored = fingerprintShowsCache(onlyIgnoredChanged)
        const fChanged = fingerprintShowsCache(contentChanged)

        expect(fBase).toBe(fIgnored)
        expect(fBase).not.toBe(fChanged)
        // Must never mutate source objects
        expect(base.s1.timestamps.modified).toBe(200)
        expect(base.s1.slides.sl1.id).toBe("sl1")
    })

    it("fingerprints projects without mutating inputs while ignoring show.layout on active projects", () => {
        const base: Record<string, any> = {
            p1: { name: "Sunday AM", shows: [{ id: "s1", layout: "l1" }, { id: "s2", layout: "l2" }] }
        }
        const layoutOnlyChanged: Record<string, any> = {
            p1: { name: "Sunday AM", shows: [{ id: "s1", layout: "l99" }, { id: "s2", layout: "l88" }] }
        }
        const orderChanged: Record<string, any> = {
            p1: { name: "Sunday AM", shows: [{ id: "s2", layout: "l2" }, { id: "s1", layout: "l1" }] }
        }

        expect(fingerprintProjects(base)).toBe(fingerprintProjects(layoutOnlyChanged))
        expect(fingerprintProjects(base)).not.toBe(fingerprintProjects(orderChanged))
        expect(base.p1.shows[0].layout).toBe("l1")
    })

    it("coalesces multiple dynamic text subscribers onto a single shared 1Hz timer and stops at zero", () => {
        vi.useFakeTimers()
        try {
            let countA = 0
            let countB = 0
            expect(getSharedTickSubscriberCount()).toBe(0)

            const unsubA = subscribeSharedSecondTick(() => countA++)
            const unsubB = subscribeSharedSecondTick(() => countB++)
            expect(getSharedTickSubscriberCount()).toBe(2)

            vi.advanceTimersByTime(3000)
            expect(countA).toBe(3)
            expect(countB).toBe(3)

            unsubA()
            expect(getSharedTickSubscriberCount()).toBe(1)

            vi.advanceTimersByTime(2000)
            expect(countA).toBe(3)
            expect(countB).toBe(5)

            unsubB()
            // idempotent double-unsub
            unsubB()
            expect(getSharedTickSubscriberCount()).toBe(0)

            vi.advanceTimersByTime(5000)
            expect(countB).toBe(5)
        } finally {
            vi.useRealTimers()
        }
    })
})
