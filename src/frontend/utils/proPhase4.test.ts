import { describe, expect, it } from "vitest"
import type { Show } from "../../types/Show"
import {
    CANONICAL_BIBLE_BOOKS,
    DEFAULT_SCRIPTURE_LISTENER_STATE,
    detectScriptureReferences,
    formatLiveCaption,
    matchLyricsToSlide,
    resolveVerseFromScripturesCache,
    shouldTriggerScriptureDetection
} from "./aiLiveCopilot"
import { crdtDelete, crdtMaterialize, crdtMerge, crdtSet, createCrdtDocument } from "./crdtCollab"
import { evaluateSignalWatchdog, runOfflineCueSimulation } from "./cueSimulatorAndWatchdog"
import { formatAnimatedTextHtml } from "./proAuthoring"

function makeWorshipShow(): Show {
    return {
        name: "Amazing Grace",
        category: "song",
        settings: { activeLayout: "default", template: null },
        timestamps: { created: 1000, modified: null, used: null },
        meta: {},
        slides: {
            s1: {
                group: "Verse 1",
                color: null,
                settings: {},
                notes: "",
                items: [{ type: "text", style: "", lines: [{ align: "", text: [{ value: "Amazing grace how sweet the sound", style: "" }] }] }]
            },
            s2: {
                group: "Verse 1",
                color: null,
                settings: {},
                notes: "",
                items: [{ type: "text", style: "", lines: [{ align: "", text: [{ value: "That saved a wretch like me", style: "" }] }] }]
            },
            s3: {
                group: "Chorus",
                color: null,
                settings: {},
                notes: "",
                items: [{ type: "text", style: "", lines: [{ align: "", text: [{ value: "My chains are gone I have been set free", style: "" }] }] }]
            },
            s4: {
                group: "Chorus",
                color: null,
                settings: {},
                notes: "",
                items: [{ type: "text", style: "", lines: [{ align: "", text: [{ value: "My chains are gone I have been set free", style: "" }] }] }]
            }
        },
        layouts: {
            default: { name: "Default", notes: "", slides: [{ id: "s1" }, { id: "s2" }, { id: "s3" }, { id: "s4" }] }
        },
        media: {}
    }
}

describe("FreeShow Pro Phase 4 (AI Lyrics Follow, Captions, Live Text Anim, Cue Simulator, Watchdog, CRDT)", () => {
    describe("AI Lyrics Auto-Follow & Live Closed Captions", () => {
        it("matches sung lyrics to the correct upcoming slide with progression bias", () => {
            const show = makeWorshipShow()
            const m1 = matchLyricsToSlide("that saved a wretch like me", show, 0, 60)
            expect(m1).not.toBeNull()
            expect(m1!.slideIndex).toBe(1)
            expect(m1!.confidence).toBeGreaterThanOrEqual(75)
            expect(m1!.shouldAdvance).toBe(true)

            // When on slide index 2 (first Chorus) and chorus repeats, progression bias favors index 3
            const mRepeat = matchLyricsToSlide("my chains are gone i have been set free", show, 2, 60)
            expect(mRepeat!.slideIndex).toBe(3)
            expect(mRepeat!.shouldAdvance).toBe(true)
        })

        it("formats rolling speech transcripts into broadcast-safe 2-line captions", () => {
            const longSpeech = "Welcome everyone to our Sunday morning worship service here at the main auditorium today"
            const caption = formatLiveCaption(longSpeech, 36, 2)
            const lines = caption.split("\n")
            expect(lines.length).toBeLessThanOrEqual(2)
            lines.forEach((l) => expect(l.length).toBeLessThanOrEqual(36))
            expect(caption).toContain("auditorium today")
        })
    })

    describe("Live Per-Character / Per-Word / Per-Line Text Animation HTML", () => {
        it("passes through unchanged when mode is none and wraps staggered spans when enabled", () => {
            expect(formatAnimatedTextHtml("Hello World", { mode: "none", effect: "fade_up", staggerMs: 40, durationMs: 400 }, 0)).toBe("Hello World")

            const byWord = formatAnimatedTextHtml("Amazing Grace", { mode: "word", effect: "scale_pop", staggerMs: 50, durationMs: 300 }, 0)
            expect(byWord).toContain('class="pro-anim-tok pro-eff-scale_pop"')
            expect(byWord).toContain("--pro-delay:0ms;")
            expect(byWord).toContain("--pro-delay:50ms;")

            const byChar = formatAnimatedTextHtml("Hi", { mode: "character", effect: "typewriter", staggerMs: 30, durationMs: 200 }, 0)
            expect(byChar).toContain(">H</span>")
            expect(byChar).toContain(">i</span>")

            const byLine = formatAnimatedTextHtml("Line Two", { mode: "line", effect: "blur_reveal", staggerMs: 60, durationMs: 500 }, 1)
            expect(byLine).toContain("--pro-delay:120ms;")
        })
    })

    describe("Offline Cue Simulator & Signal Watchdog", () => {
        it("dry-runs an active project playlist and catches missing shows accurately", () => {
            const show = makeWorshipShow()
            const sim = runOfflineCueSimulation({
                project: {
                    name: "Easter Sunday",
                    created: Date.now(),
                    parent: "default",
                    shows: [
                        { id: "s_ok", type: "show" },
                        { id: "s_missing", type: "show" }
                    ]
                },
                shows: { s_ok: { name: show.name, category: "song", timestamps: { created: 1000, modified: null, used: null } } },
                showsCache: { s_ok: show },
                audienceLooks: { look1: { id: "look1", name: "Main", outputs: {} } },
                dmxScenes: { d1: { id: "d1", name: "Worship", universe: 0, channels: { 1: 255 } } },
                defaultSlideDurationMs: 3000
            })

            expect(sim.projectName).toBe("Easter Sunday")
            expect(sim.errorCount).toBe(1) // s_missing
            expect(sim.okCount).toBeGreaterThanOrEqual(6) // look + dmx + show + 4 slides
            expect(sim.estimatedDurationMs).toBe(12000) // 4 slides * 3000ms
        })

        it("evaluates Signal Watchdog health across Display, NDI, Blackmagic, and RTMP", () => {
            const wd = evaluateSignalWatchdog(
                {
                    main: {
                        enabled: true,
                        active: true,
                        name: "Main",
                        color: "#fff",
                        bounds: { x: 0, y: 0, width: 1920, height: 1080 },
                        screen: null,
                        ndi: true,
                        blackmagic: true,
                        rtmp: true
                    }
                },
                {
                    main: {
                        yt_dest: { state: "reconnecting", restarts: 2, lastIssue: "Socket reset" }
                    }
                }
            )
            expect(wd.overall).toBe("degraded")
            expect(wd.channels.some((c) => c.type === "ndi")).toBe(true)
            expect(wd.channels.some((c) => c.type === "blackmagic")).toBe(true)
            expect(wd.channels.some((c) => c.type === "rtmp" && c.restarts === 2)).toBe(true)
        })
    })

    describe("Zero-Conflict CRDT Collaboration (LWW-Map + Lamport Clock)", () => {
        it("converges identically regardless of merge order (commutativity & idempotency)", () => {
            let peerA = createCrdtDocument("peer_A")
            let peerB = createCrdtDocument("peer_B")

            // Concurrent edits at same Lamport clock (clock = 1) & same timestamp
            const resA = crdtSet(peerA, "lyrics.verse1", "Edited by A", 5000)
            const resB = crdtSet(peerB, "lyrics.verse1", "Edited by B", 5000)
            peerA = resA.doc
            peerB = resB.doc

            const resA2 = crdtSet(peerA, "playlist.order", ["s1", "s2"], 5010)
            peerA = resA2.doc

            // Peer A receives B's ops; Peer B receives A's ops (and duplicates!)
            const mergedA = crdtMerge(peerA, [resB.op, resB.op]).doc
            const mergedB = crdtMerge(peerB, [resA2.op, resA.op]).doc

            expect(crdtMaterialize(mergedA)).toEqual(crdtMaterialize(mergedB))
            // peer_B > peer_A lexicographically on tie -> deterministic convergence
            expect(crdtMaterialize(mergedA)["lyrics.verse1"]).toBe("Edited by B")
            expect(crdtMaterialize(mergedA)["playlist.order"]).toEqual(["s1", "s2"])

            // Deletion tombstone sync
            const delOp = crdtDelete(mergedA, "playlist.order", 6000)
            const mergedBDel = crdtMerge(mergedB, [delOp.op]).doc
            expect(crdtMaterialize(mergedBDel)["playlist.order"]).toBeUndefined()
        })
    })

    describe("Offline Bilingual AI Scripture Detector / Listener (EN + ID)", () => {
        it("covers all 66 canonical Bible books in both English and Indonesian", () => {
            expect(CANONICAL_BIBLE_BOOKS).toHaveLength(66)
            expect(DEFAULT_SCRIPTURE_LISTENER_STATE.enabled).toBe(false)
            CANONICAL_BIBLE_BOOKS.forEach((b, idx) => {
                expect(b.number).toBe(idx + 1)
                expect(b.nameEn.length).toBeGreaterThan(0)
                expect(b.nameId.length).toBeGreaterThan(0)
            })
        })

        it("detects standard English and Indonesian numeric Bible citations including numbered books and ranges", () => {
            const samples: Array<{ input: string; bookNumber: number; chapter: number; start: number; end?: number; lang: "en" | "id" }> = [
                { input: "Let us read John 3:16 together", bookNumber: 43, chapter: 3, start: 16, lang: "en" },
                { input: "Mari kita buka Yohanes 3:16 hari ini", bookNumber: 43, chapter: 3, start: 16, lang: "id" },
                { input: "1 Corinthians 13:4-7 speaks about love", bookNumber: 46, chapter: 13, start: 4, end: 7, lang: "en" },
                { input: "Bacaan dari 1 Korintus 13:4-7", bookNumber: 46, chapter: 13, start: 4, end: 7, lang: "id" },
                { input: "In the beginning Genesis 1:1", bookNumber: 1, chapter: 1, start: 1, lang: "en" },
                { input: "Pada mulanya Kejadian 1:1", bookNumber: 1, chapter: 1, start: 1, lang: "id" },
                { input: "Psalm 23:1-4 is our comfort", bookNumber: 19, chapter: 23, start: 1, end: 4, lang: "en" },
                { input: "Kita baca Mazmur 23:1-4", bookNumber: 19, chapter: 23, start: 1, end: 4, lang: "id" },
                { input: "2 Timotius 3:16 dan Wahyu 21:4", bookNumber: 55, chapter: 3, start: 16, lang: "id" },
                { input: "2 Timothy 3:16 is God-breathed", bookNumber: 55, chapter: 3, start: 16, lang: "en" },
                { input: "Kisah Para Rasul 1:8 serta Hakim-hakim 6:12", bookNumber: 44, chapter: 1, start: 8, lang: "id" }
            ]

            for (const s of samples) {
                const refs = detectScriptureReferences(s.input)
                expect(refs.length, `Failed to detect in: ${s.input}`).toBeGreaterThanOrEqual(1)
                const first = refs[0]
                expect(first.bookNumber).toBe(s.bookNumber)
                expect(first.chapter).toBe(s.chapter)
                expect(first.startVerse).toBe(s.start)
                expect(first.endVerse).toBe(s.end)
                expect(first.language).toBe(s.lang)
            }

            // Multi-reference detection in one utterance
            const dual = detectScriptureReferences("Bandingkan 2 Timotius 3:16 dengan Wahyu 21:4")
            expect(dual).toHaveLength(2)
            expect(dual[0].referenceKey).toBe("55:3:16")
            expect(dual[1].referenceKey).toBe("66:21:4")
        })

        it("detects natural spoken English and Indonesian STT citations and verse ranges", () => {
            const en1 = detectScriptureReferences("Please open your Bible to John chapter 3 verse 16")
            expect(en1).toHaveLength(1)
            expect(en1[0].referenceKey).toBe("43:3:16")
            expect(en1[0].referenceLabel).toBe("John 3:16")

            const en2 = detectScriptureReferences("As written in Romans 8 verse 28")
            expect(en2).toHaveLength(1)
            expect(en2[0].referenceKey).toBe("45:8:28")

            const id1 = detectScriptureReferences("Buka Alkitab dari Yohanes pasal 3 ayat 16")
            expect(id1).toHaveLength(1)
            expect(id1[0].referenceKey).toBe("43:3:16")
            expect(id1[0].referenceLabel).toBe("Yohanes 3:16")
            expect(id1[0].language).toBe("id")

            const id2 = detectScriptureReferences("Kita membaca Mazmur 23 ayat 1 sampai 4")
            expect(id2).toHaveLength(1)
            expect(id2[0].referenceKey).toBe("19:23:1-4")
            expect(id2[0].startVerse).toBe(1)
            expect(id2[0].endVerse).toBe(4)

            const id3 = detectScriptureReferences("Lihat di Matius 5 ayat 3 hingga 5")
            expect(id3).toHaveLength(1)
            expect(id3[0].referenceKey).toBe("40:5:3-5")
            expect(id3[0].referenceLabel).toBe("Matius 5:3-5")

            const id4 = detectScriptureReferences("1 Korintus pasal 13 ayat 4 sampai dengan 7")
            expect(id4).toHaveLength(1)
            expect(id4[0].referenceKey).toBe("46:13:4-7")
        })

        it("resists false positives on normal speech, timestamps, and ambiguous words", () => {
            expect(detectScriptureReferences("")).toEqual([])
            expect(detectScriptureReferences("Good morning church, welcome to Sunday worship today")).toEqual([])
            expect(detectScriptureReferences("Selamat pagi jemaat yang dikasihi Tuhan, mari kita berdoa")).toEqual([])
            expect(detectScriptureReferences("The service starts at 10:30 AM and ends at 12:15 PM")).toEqual([])
            expect(detectScriptureReferences("It is 3:16 in the afternoon right now")).toEqual([])
            expect(detectScriptureReferences("Please format 3:16 cleanly on FreeShow Pro 2:1")).toEqual([])
            expect(detectScriptureReferences("My friend John has 3 apples and 16 oranges")).toEqual([])
            expect(detectScriptureReferences("Genesis 200:1 and John 3:999")).toEqual([])

            // Indonesian "dan" ("and") must never falsely trigger Daniel
            const noDaniel = detectScriptureReferences("Yohanes 3:15 dan 3:16")
            expect(noDaniel).toHaveLength(1)
            expect(noDaniel[0].bookNumber).toBe(43)
        })

        it("enforces deduplication and cooldown window on rolling transcripts", () => {
            expect(shouldTriggerScriptureDetection("", "", 0, 1000, 4000)).toBe(false)
            // First trigger
            expect(shouldTriggerScriptureDetection("43:3:16", "", 0, 1000, 4000)).toBe(true)
            // Same reference within 4000ms cooldown -> suppressed
            expect(shouldTriggerScriptureDetection("43:3:16", "43:3:16", 1000, 3500, 4000)).toBe(false)
            // Same reference after cooldown elapsed -> allowed
            expect(shouldTriggerScriptureDetection("43:3:16", "43:3:16", 1000, 5000, 4000)).toBe(true)
            // Different reference within cooldown -> allowed immediately
            expect(shouldTriggerScriptureDetection("45:8:28", "43:3:16", 1000, 1500, 4000)).toBe(true)
        })

        it("resolves single verses and verse ranges from FreeShow $scripturesCache safely", () => {
            const mockScripturesCache: Record<string, any> = {
                tb_id: {
                    name: "Alkitab Terjemahan Baru (TB)",
                    books: [
                        {
                            number: 43,
                            name: "Yohanes",
                            chapters: [
                                {
                                    number: 3,
                                    verses: [
                                        { number: 16, text: "Karena begitu besar kasih Allah akan dunia ini..." }
                                    ]
                                }
                            ]
                        },
                        {
                            number: 46,
                            name: "1 Korintus",
                            chapters: [
                                {
                                    number: 13,
                                    verses: [
                                        { number: 4, text: "Kasih itu sabar; kasih itu murah hati;" },
                                        { number: 5, text: "ia tidak melakukan yang tidak sopan;" },
                                        { number: 6, text: "ia tidak bersukacita karena ketidakadilan;" },
                                        { number: 7, text: "Ia menutupi segala sesuatu." }
                                    ]
                                }
                            ]
                        }
                    ]
                },
                kjv_en: {
                    name: "King James Version (KJV)",
                    books: [
                        {
                            number: 43,
                            name: "John",
                            chapters: [
                                {
                                    number: 3,
                                    verses: [
                                        { number: 16, text: "For God so loved the world, that he gave his only begotten Son." }
                                    ]
                                }
                            ]
                        }
                    ]
                }
            }

            const [johnRef] = detectScriptureReferences("Yohanes pasal 3 ayat 16")
            const resolvedTb = resolveVerseFromScripturesCache(johnRef, mockScripturesCache, "tb_id")
            expect(resolvedTb).not.toBeNull()
            expect(resolvedTb!.bibleId).toBe("tb_id")
            expect(resolvedTb!.referenceLabel).toBe("Yohanes 3:16")
            expect(resolvedTb!.text).toContain("Karena begitu besar kasih Allah")

            // Preferred Bible selection works cross-language via canonical bookNumber 43
            const resolvedKjv = resolveVerseFromScripturesCache(johnRef, mockScripturesCache, "kjv_en")
            expect(resolvedKjv).not.toBeNull()
            expect(resolvedKjv!.bibleId).toBe("kjv_en")
            expect(resolvedKjv!.referenceLabel).toBe("John 3:16")
            expect(resolvedKjv!.text).toContain("For God so loved the world")

            // Multi-verse range resolution
            const [corRef] = detectScriptureReferences("1 Corinthians 13:4-7")
            const resolvedRange = resolveVerseFromScripturesCache(corRef, mockScripturesCache, "kjv_en")
            // Fallback from kjv_en (missing book 46) to tb_id
            expect(resolvedRange).not.toBeNull()
            expect(resolvedRange!.bibleId).toBe("tb_id")
            expect(resolvedRange!.referenceLabel).toBe("1 Korintus 13:4-7")
            expect(resolvedRange!.text).toContain("4 Kasih itu sabar")
            expect(resolvedRange!.text).toContain("7 Ia menutupi segala sesuatu.")

            // Graceful null handling on missing/unloaded/malformed caches (never throws)
            expect(resolveVerseFromScripturesCache(johnRef, {})).toBeNull()
            expect(resolveVerseFromScripturesCache(johnRef, null)).toBeNull()
            expect(resolveVerseFromScripturesCache(johnRef, { broken: { name: "Broken", books: null } })).toBeNull()
            const [unloadedRef] = detectScriptureReferences("Wahyu 21:4")
            expect(resolveVerseFromScripturesCache(unloadedRef, mockScripturesCache)).toBeNull()
        })
    })
})
