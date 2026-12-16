import { beforeEach, describe, expect, it, vi } from "vitest"
import { get } from "svelte/store"
import { decodeCrdtPacket, encodeCrdtPacket } from "../../electron/pro/crdtTransport"
import { activeAudienceLook, audienceLooks, audioEffects, audioRouting, failoverConfig, outputs } from "../stores"
import { applyAudioProPreset } from "./audioPresetsPro"
import {
    attachPrimaryFailoverAutoPush,
    commitLocalCrdtField,
    crdtLiveDocument,
    detachPrimaryFailoverAutoPush,
    handleIncomingCrdtOps,
    handleIncomingFailoverEvent,
    initCrdtPeer
} from "./liveSyncBridge"
import { createCrdtDocument } from "./crdtCollab"
import { buildRemoteProState, parseRemoteProAction, shouldPushProStateToRemote } from "./remoteProProtocol"

describe("FreeShowPro Phase 5 (CRDT LAN Transport, Auto-Failover Bridge, Audio Stem/Ducking Presets)", () => {
    beforeEach(() => {
        detachPrimaryFailoverAutoPush()
        crdtLiveDocument.set(createCrdtDocument("console_main"))
        activeAudienceLook.set("")
        audienceLooks.set({})
        outputs.set({
            main: {
                id: "main",
                enabled: true,
                active: true,
                name: "Main",
                color: "#3b82f6",
                bounds: { x: 0, y: 0, width: 1920, height: 1080 },
                screen: null,
                out: {}
            }
        })
        failoverConfig.set({
            role: "off",
            port: 5525,
            targetHost: "255.255.255.255",
            heartbeatMs: 500,
            timeoutMs: 2000,
            autoTakeover: true
        })
        audioRouting.set(null)
        audioEffects.set({})
    })

    describe("CRDT LAN Binary Packet & Live Sync Bridge", () => {
        it("encodes/decodes CRDT network packets and applies incoming remote ops to live stores", () => {
            initCrdtPeer("console_main")
            const op = commitLocalCrdtField("activeAudienceLook", "look_livestream_lt")
            const buf = encodeCrdtPacket("peer_remote", [op])
            const decoded = decodeCrdtPacket(buf)

            expect(decoded).not.toBeNull()
            expect(decoded!.magic).toBe("FREESHOWPRO_CRDT_V1")
            expect(decoded!.ops).toHaveLength(1)

            // Apply remote higher-clock op to local live bridge
            const applied = handleIncomingCrdtOps(
                [
                    {
                        key: "activeAudienceLook",
                        value: "look_announcements",
                        clock: 5,
                        peerId: "peer_remote",
                        timestamp: Date.now()
                    },
                    {
                        key: "audienceLook:look_remote",
                        value: { id: "look_remote", name: "Remote Look", outputs: {} },
                        clock: 6,
                        peerId: "peer_remote",
                        timestamp: Date.now()
                    }
                ],
                "192.168.1.40",
                "peer_remote"
            )

            expect(applied).toContain("activeAudienceLook")
            expect(applied).toContain("audienceLook:look_remote")
            expect(get(activeAudienceLook)).toBe("look_announcements")
            expect(get(audienceLooks).look_remote?.name).toBe("Remote Look")
            expect(decodeCrdtPacket(Buffer.from("corrupt"))).toBeNull()
        })
    })

    describe("Automatic Failover Push & Backup Takeover", () => {
        it("debounces Primary auto-push on live output changes and executes automatic Backup takeover", () => {
            vi.useFakeTimers()
            const pushed: any[] = []
            failoverConfig.update((c) => ({ ...c, role: "primary" }))
            attachPrimaryFailoverAutoPush((snap) => pushed.push(snap))

            // Trigger output update
            outputs.update((all) => {
                all.main.out = { slide: { id: "song_live", layout: "default", index: 2 } }
                return { ...all }
            })
            vi.advanceTimersByTime(150)
            expect(pushed.length).toBeGreaterThanOrEqual(1)
            expect(pushed[pushed.length - 1].outputs.main.out.slide.id).toBe("song_live")
            detachPrimaryFailoverAutoPush()
            vi.useRealTimers()

            // Simulate Backup receiving failoverTriggered event with autoTakeover enabled
            outputs.set({ main: { id: "main", enabled: true, active: true, name: "Main", color: "#3b82f6", bounds: { x: 0, y: 0, width: 1920, height: 1080 }, screen: null, out: {} } })
            failoverConfig.update((c) => ({ ...c, role: "backup", autoTakeover: true }))

            const tookOver = handleIncomingFailoverEvent({
                role: "backup",
                active: true,
                peerAlive: false,
                lastHeartbeatAt: Date.now() - 3000,
                packetsSent: 0,
                packetsReceived: 12,
                failoverTriggered: true,
                lastSnapshot: {
                    activeAudienceLook: "look_main_service",
                    outputs: pushed[pushed.length - 1].outputs
                }
            })

            expect(tookOver).toBe(true)
            expect(get(outputs).main.out?.slide?.id).toBe("song_live")
            expect(get(activeAudienceLook)).toBe("look_main_service")
        })
    })

    describe("Quick Audio Stem & Auto-Ducking Pro Presets", () => {
        it("applies Speech Auto-Ducking, Worship Split Stems, and Broadcast Master Safety Chain", () => {
            const r1 = applyAudioProPreset("speech_ducking")
            expect(r1.applied).toBe(true)
            const routing1: any = get(audioRouting)
            expect(routing1.connections.some((c: any) => c.type === "sidechain" && c.to === "music_bus")).toBe(true)

            const r2 = applyAudioProPreset("worship_split_stems")
            expect(r2.applied).toBe(true)
            const routing2: any = get(audioRouting)
            expect(routing2.channels.some((c: any) => c.id === "stem_click_guide")).toBe(true)

            const r3 = applyAudioProPreset("broadcast_safety_chain")
            expect(r3.applied).toBe(true)
            const fx = get(audioEffects)
            expect(fx.main?.stack?.map((s) => s.type)).toEqual(["equalizer", "compressor", "limiter"])
        })
    })

    describe("RemoteShowPro Protocol Mapping & Zero-Idle Guard", () => {
        it("gates remote pushes strictly on active connections and serializes compact Pro state", () => {
            expect(shouldPushProStateToRemote(null)).toBe(false)
            expect(shouldPushProStateToRemote({})).toBe(false)
            expect(shouldPushProStateToRemote({ sock_1: { entered: true } })).toBe(true)

            const state = buildRemoteProState({
                broadcastMode: { enabled: true, stagedSlide: { id: "s1", index: 0 }, transitionType: "fade", transitionDuration: 750 },
                audienceLooks: {
                    look_b: { id: "look_b", name: "Worship Full", color: "#3b82f6", description: "Main screen" },
                    look_a: { id: "look_a", name: "Announcements", color: "#38bdf8" }
                },
                activeAudienceLook: "look_b",
                outputs: {
                    stage1: { id: "stage1", enabled: true, active: true, stageOutput: "st1", out: {} },
                    main: {
                        id: "main",
                        enabled: true,
                        active: true,
                        out: {
                            message: { text: "Nursery #104", position: "top", ticker: true },
                            props: ["prop_1", "prop_2"],
                            mask: { shape: "circle" },
                            announcement: { id: "ann_1", index: 0 }
                        }
                    }
                },
                dmxScenes: {
                    dmx_2: { id: "dmx_2", name: "Worship Warm", universe: 0, color: "#f59e0b" },
                    dmx_1: { id: "dmx_1", name: "Blackout", universe: 1, color: "#64748b" }
                }
            })

            expect(state.broadcastMode).toEqual({ enabled: true, hasStaged: true, transitionType: "fade", transitionDuration: 750 })
            expect(state.audienceLooks.map((l) => l.name)).toEqual(["Announcements", "Worship Full"])
            expect(state.activeAudienceLook).toBe("look_b")
            expect(state.liveMessage).toEqual({ text: "Nursery #104", position: "top", ticker: true })
            expect(state.activePropsCount).toBe(2)
            expect(state.hasActiveMask).toBe(true)
            expect(state.hasActiveAnnouncement).toBe(true)
            expect(state.dmxScenes.map((d) => d.id)).toEqual(["dmx_1", "dmx_2"])
        })

        it("validates and normalizes RemoteShowPro PRO_ACTION commands and rejects invalid payloads", () => {
            expect(parseRemoteProAction("toggle_broadcast_mode", { enabled: true })).toEqual({ action: "toggle_broadcast_mode", enabled: true })
            expect(parseRemoteProAction("broadcast_take_cut")).toEqual({ action: "broadcast_take_cut" })
            expect(parseRemoteProAction("broadcast_take_auto")).toEqual({ action: "broadcast_take_auto" })
            expect(parseRemoteProAction("apply_audience_look", { id: "look_1" })).toEqual({ action: "apply_audience_look", id: "look_1" })
            expect(parseRemoteProAction("apply_audience_look", { id: "   " })).toBeNull()
            expect(parseRemoteProAction("set_live_message", { text: "  Welcome!  ", position: "invalid", ticker: 1 })).toEqual({
                action: "set_live_message",
                text: "Welcome!",
                position: "bottom",
                ticker: true
            })
            expect(parseRemoteProAction("set_live_message", { text: "   " })).toBeNull()
            expect(parseRemoteProAction("clear_live_message")).toEqual({ action: "clear_live_message" })
            expect(parseRemoteProAction("clear_props")).toEqual({ action: "clear_props" })
            expect(parseRemoteProAction("clear_output_mask")).toEqual({ action: "clear_output_mask" })
            expect(parseRemoteProAction("clear_announcement")).toEqual({ action: "clear_announcement" })
            expect(parseRemoteProAction("clear_all")).toEqual({ action: "clear_all" })
            expect(parseRemoteProAction("send_dmx_scene", { id: "dmx_worship" })).toEqual({ action: "send_dmx_scene", id: "dmx_worship" })
            expect(parseRemoteProAction("send_dmx_scene", {})).toBeNull()
            expect(parseRemoteProAction("unknown_action")).toBeNull()
        })
    })
})
