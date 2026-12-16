import { get, writable, type Writable } from "svelte/store"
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

export type PerformanceProfileId = "eco" | "balanced" | "broadcast"

export interface PerformanceProfileSpec {
    id: PerformanceProfileId
    name: string
    description: string
    optimizedUi: boolean
    maxUndoHistory: number
    maxCachedShows: number
    recommendedNdiFps: number
}

export const PERFORMANCE_PROFILES: Record<PerformanceProfileId, PerformanceProfileSpec> = {
    eco: {
        id: "eco",
        name: "Ultra-Light / Eco",
        description: "Minimum CPU/RAM/GPU usage for laptops & long services. Disables blur/heavy animations and prunes idle caches aggressively.",
        optimizedUi: true,
        maxUndoHistory: 25,
        maxCachedShows: 15,
        recommendedNdiFps: 30
    },
    balanced: {
        id: "balanced",
        name: "Balanced Studio (Recommended)",
        description: "Smooth GPU-accelerated compositing with automatic cache hygiene and pooled NDI buffers.",
        optimizedUi: false,
        maxUndoHistory: 60,
        maxCachedShows: 40,
        recommendedNdiFps: 30
    },
    broadcast: {
        id: "broadcast",
        name: "Broadcast High-FPS",
        description: "Prioritizes 60fps multi-output NDI/SDI throughput and full visual animations on dedicated GPU workstations.",
        optimizedUi: false,
        maxUndoHistory: 75,
        maxCachedShows: 80,
        recommendedNdiFps: 60
    }
}

export const activePerformanceProfile: Writable<PerformanceProfileId> = writable("balanced")

export function getActivePerformanceProfileSpec(): PerformanceProfileSpec {
    return PERFORMANCE_PROFILES[get(activePerformanceProfile)] || PERFORMANCE_PROFILES.balanced
}

/**
 * O(n) zero-allocation equality check for flat string arrays (layers, effects, overlayIds, propIds).
 * Replaces wasteful JSON.stringify() calls on hot Svelte reactive paths.
 */
export function shallowStringArrayEqual(a: readonly string[] | null | undefined, b: readonly string[] | null | undefined): boolean {
    if (a === b) return true
    if (!a || !b || a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false
    }
    return true
}

// Streaming dual 32-bit (FNV-1a + DJB2) hasher: 64-bit collision-resistant fingerprint with 0-byte string allocation
interface HashState {
    h1: number
    h2: number
}

function createHashState(): HashState {
    return { h1: 0x811c9dc5, h2: 5381 }
}

function feedCode(state: HashState, code: number) {
    state.h1 ^= code
    state.h1 = Math.imul(state.h1, 0x01000193)
    state.h2 = ((state.h2 << 5) + state.h2 + code) | 0
}

function feedStr(state: HashState, str: string) {
    feedCode(state, str.length)
    for (let i = 0; i < str.length; i++) {
        feedCode(state, str.charCodeAt(i))
    }
}

function finishHash(state: HashState): string {
    return (state.h1 >>> 0).toString(16).padStart(8, "0") + (state.h2 >>> 0).toString(16).padStart(8, "0")
}

export function fastStringHash(input: string): string {
    const state = createHashState()
    feedStr(state, input)
    return finishHash(state)
}

function hashValue(state: HashState, value: any, depth = 0): void {
    if (depth > 32) {
        feedCode(state, 0x7f)
        return
    }
    if (value === null) {
        feedCode(state, 1)
        return
    }
    const t = typeof value
    if (t === "undefined") {
        feedCode(state, 2)
        return
    }
    if (t === "boolean") {
        feedCode(state, value ? 3 : 4)
        return
    }
    if (t === "number") {
        feedCode(state, 5)
        feedStr(state, Number.isNaN(value) ? "NaN" : String(value))
        return
    }
    if (t === "string") {
        feedCode(state, 6)
        feedStr(state, value)
        return
    }
    if (Array.isArray(value)) {
        feedCode(state, 7)
        feedCode(state, value.length)
        for (let i = 0; i < value.length; i++) {
            hashValue(state, value[i], depth + 1)
            feedCode(state, 0x1d)
        }
        return
    }
    if (t === "object") {
        feedCode(state, 8)
        const keys = Object.keys(value)
        for (let i = 0; i < keys.length; i++) {
            const k = keys[i]
            const v = value[k]
            if (v === undefined || typeof v === "function") continue
            feedStr(state, k)
            feedCode(state, 0x1e)
            hashValue(state, v, depth + 1)
            feedCode(state, 0x1f)
        }
    }
}

/**
 * Zero-clone, single-pass semantic fingerprint for `showsCache` used by `save.ts` unsaved tracking.
 * Matches legacy `customSavedListener.showsCache` semantics (ignores `timestamps`, `settings`, and `slide.id`)
 * while avoiding full `structuredClone()` + multi-MB JSON string retention in RAM.
 */
export function fingerprintShowsCache(data: Record<string, any> | null | undefined): string {
    const state = createHashState()
    if (!data || typeof data !== "object") {
        hashValue(state, data)
        return finishHash(state)
    }

    feedCode(state, 0x53) // showsCache tag
    const showIds = Object.keys(data)
    for (let i = 0; i < showIds.length; i++) {
        const showId = showIds[i]
        const show = data[showId]
        if (show === undefined) continue
        feedStr(state, showId)
        feedCode(state, 0x1e)
        if (!show || typeof show !== "object" || !show.slides) {
            hashValue(state, show, 1)
        } else {
            feedCode(state, 8)
            const showKeys = Object.keys(show)
            for (let j = 0; j < showKeys.length; j++) {
                const key = showKeys[j]
                if (key === "timestamps" || key === "settings") continue
                const val = show[key]
                if (val === undefined || typeof val === "function") continue
                feedStr(state, key)
                feedCode(state, 0x1e)
                if (key === "slides" && val && typeof val === "object") {
                    feedCode(state, 8)
                    const slideIds = Object.keys(val)
                    for (let s = 0; s < slideIds.length; s++) {
                        const slideId = slideIds[s]
                        const slide = val[slideId]
                        if (slide === undefined) continue
                        feedStr(state, slideId)
                        feedCode(state, 0x1e)
                        if (!slide || typeof slide !== "object") {
                            hashValue(state, slide, 3)
                        } else {
                            feedCode(state, 8)
                            const slideKeys = Object.keys(slide)
                            for (let sk = 0; sk < slideKeys.length; sk++) {
                                const slideKey = slideKeys[sk]
                                if (slideKey === "id") continue
                                const sv = slide[slideKey]
                                if (sv === undefined || typeof sv === "function") continue
                                feedStr(state, slideKey)
                                feedCode(state, 0x1e)
                                hashValue(state, sv, 4)
                                feedCode(state, 0x1f)
                            }
                        }
                        feedCode(state, 0x1f)
                    }
                } else {
                    hashValue(state, val, 2)
                }
                feedCode(state, 0x1f)
            }
        }
        feedCode(state, 0x1f)
    }

    return finishHash(state)
}

/**
 * Zero-clone, single-pass semantic fingerprint for `projects` used by `save.ts` unsaved tracking.
 * Matches legacy `customSavedListener.projects` semantics (ignores `show.layout` on non-deleted projects)
 * without allocating cloned project trees or retaining large JSON strings.
 */
export function fingerprintProjects(data: Record<string, any> | null | undefined): string {
    const state = createHashState()
    if (!data || typeof data !== "object") {
        hashValue(state, data)
        return finishHash(state)
    }

    feedCode(state, 0x50) // projects tag
    const projIds = Object.keys(data)
    for (let i = 0; i < projIds.length; i++) {
        const projId = projIds[i]
        const proj = data[projId]
        if (proj === undefined) continue
        feedStr(state, projId)
        feedCode(state, 0x1e)
        if (!proj || typeof proj !== "object" || proj.deleted) {
            hashValue(state, proj, 1)
        } else {
            feedCode(state, 8)
            const keys = Object.keys(proj)
            for (let j = 0; j < keys.length; j++) {
                const key = keys[j]
                const val = proj[key]
                if (val === undefined || typeof val === "function") continue
                feedStr(state, key)
                feedCode(state, 0x1e)
                if (key === "shows" && Array.isArray(val)) {
                    feedCode(state, 7)
                    feedCode(state, val.length)
                    for (let k = 0; k < val.length; k++) {
                        const item = val[k]
                        if (!item || typeof item !== "object") {
                            hashValue(state, item, 3)
                        } else {
                            feedCode(state, 8)
                            const itemKeys = Object.keys(item)
                            for (let ik = 0; ik < itemKeys.length; ik++) {
                                const itemKey = itemKeys[ik]
                                if (itemKey === "layout") continue
                                const iv = item[itemKey]
                                if (iv === undefined || typeof iv === "function") continue
                                feedStr(state, itemKey)
                                feedCode(state, 0x1e)
                                hashValue(state, iv, 4)
                                feedCode(state, 0x1f)
                            }
                        }
                        feedCode(state, 0x1d)
                    }
                } else {
                    hashValue(state, val, 2)
                }
                feedCode(state, 0x1f)
            }
        }
        feedCode(state, 0x1f)
    }

    return finishHash(state)
}

// Coalesced 1Hz shared clock for dynamic TextboxLines components:
// Replaces N independent setInterval() timers with a single timer that auto-stops at 0 subscribers.
const sharedTickListeners = new Set<() => void>()
let sharedTickInterval: ReturnType<typeof setInterval> | null = null

export function subscribeSharedSecondTick(listener: () => void): () => void {
    sharedTickListeners.add(listener)
    if (!sharedTickInterval) {
        sharedTickInterval = setInterval(() => {
            sharedTickListeners.forEach((cb) => {
                try {
                    cb()
                } catch {
                    // isolate listener errors so other dynamic text boxes keep ticking
                }
            })
        }, 1000)
    }

    let active = true
    return () => {
        if (!active) return
        active = false
        sharedTickListeners.delete(listener)
        if (sharedTickListeners.size === 0 && sharedTickInterval) {
            clearInterval(sharedTickInterval)
            sharedTickInterval = null
        }
    }
}

export function getSharedTickSubscriberCount(): number {
    return sharedTickListeners.size
}

/**
 * Safely prune inactive showsCache entries, excess undo/redo history, and stale thumbnail URLs
 * WITHOUT ever evicting the currently open show, any show in the active project playlist,
 * or any show currently live on an output (slide or announcement layer).
 */
export function pruneFrontendCaches(
    maxCachedShows = 30,
    maxHistory = 50,
    maxThumbnails = 60
): {
    evictedShows: number
    trimmedHistory: number
    clearedThumbnails: number
} {
    const protectedShowIds = new Set<string>()

    const openShow = get(activeShow)
    if (openShow?.id) protectedShowIds.add(openShow.id)

    const projId = get(activeProject)
    const proj = projId ? get(projects)[projId] : null
    ;(proj?.shows || []).forEach((item) => {
        if (item?.id) protectedShowIds.add(item.id)
    })

    Object.values(get(outputs) || {}).forEach((out) => {
        if (out?.out?.slide?.id) protectedShowIds.add(out.out.slide.id)
        if (out?.out?.announcement?.id) protectedShowIds.add(out.out.announcement.id)
    })

    let evictedShows = 0
    showsCache.update((cache) => {
        const keys = Object.keys(cache || {})
        if (keys.length <= maxCachedShows) return cache

        const removable = keys.filter((id) => !protectedShowIds.has(id))
        const targetEvictions = Math.max(0, keys.length - maxCachedShows)
        const toRemove = removable.slice(0, targetEvictions)

        if (!toRemove.length) return cache
        const next = { ...cache }
        toRemove.forEach((id) => {
            delete next[id]
            evictedShows++
        })
        return next
    })

    let trimmedHistory = 0
    undoHistory.update((h) => {
        if (h.length <= maxHistory) return h
        trimmedHistory += h.length - maxHistory
        return h.slice(-maxHistory)
    })
    redoHistory.update((h) => {
        if (h.length <= maxHistory) return h
        trimmedHistory += h.length - maxHistory
        return h.slice(-maxHistory)
    })

    // Evict only oldest thumbnail entries above maxThumbnails instead of nuking the entire cache
    let clearedThumbnails = 0
    loadedMediaThumbnails.update((thumbs) => {
        const keys = Object.keys(thumbs || {})
        if (keys.length <= maxThumbnails) return thumbs
        const excess = keys.length - maxThumbnails
        const next: Record<string, any> = {}
        for (let i = excess; i < keys.length; i++) {
            next[keys[i]] = thumbs[keys[i]]
        }
        clearedThumbnails = excess
        return next
    })

    return { evictedShows, trimmedHistory, clearedThumbnails }
}

export function applyPerformanceProfile(profileId: PerformanceProfileId): {
    profile: PerformanceProfileSpec
    pruneStats: { evictedShows: number; trimmedHistory: number; clearedThumbnails: number }
} {
    const profile = PERFORMANCE_PROFILES[profileId] || PERFORMANCE_PROFILES.balanced
    activePerformanceProfile.set(profile.id)
    isOptimizedMode.set(profile.optimizedUi)
    historyCacheCount.set(profile.maxUndoHistory)

    if (profile.id === "eco") {
        showTextAnimation.update((a) => ({ ...a, mode: "none" }))
    }

    const pruneStats = pruneFrontendCaches(profile.maxCachedShows, profile.maxUndoHistory)
    return { profile, pruneStats }
}
