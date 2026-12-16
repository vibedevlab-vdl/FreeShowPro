import { get } from "svelte/store"
import { audioEffects, audioRouting, toastMessages } from "../stores"

export type AudioProPresetId = "speech_ducking" | "worship_split_stems" | "broadcast_safety_chain"

export interface AudioProPreset {
    id: AudioProPresetId
    name: string
    summary: string
    badge: string
}

export const AUDIO_PRO_PRESETS: AudioProPreset[] = [
    {
        id: "speech_ducking",
        name: "Speech Auto-Ducking (Mic → Music)",
        summary: "Automatically attenuates music/backing bus when Pastor/Speaker microphone is active using FreeShow's live sidechain engine.",
        badge: "Auto-Duck"
    },
    {
        id: "worship_split_stems",
        name: "Worship Split Stems (Click/Guide + Backing)",
        summary: "Creates isolated Stage Click/Guide bus and FOH/Stream Backing bus for clean band monitoring without leaking click to livestream.",
        badge: "Multi-Track"
    },
    {
        id: "broadcast_safety_chain",
        name: "Broadcast Master Safety Chain (EQ + Comp + Limiter)",
        summary: "Applies broadcast-ready High-Pass/EQ, smooth vocal/music compression, and brickwall -1dB ceiling limiter on the main output bus.",
        badge: "Broadcast DSP"
    }
]

/**
 * Apply a 1-click Pro Audio Routing / Sidechain / DSP Preset cleanly onto FreeShow's
 * native `audioRouting` and `audioEffects` stores.
 */
export function applyAudioProPreset(presetId: AudioProPresetId): { applied: boolean; presetName: string } {
    const preset = AUDIO_PRO_PRESETS.find((p) => p.id === presetId)
    if (!preset) return { applied: false, presetName: "" }

    if (presetId === "speech_ducking") {
        audioRouting.update((cfg) => {
            const next: any = cfg ? JSON.parse(JSON.stringify(cfg)) : { inputs: [], channels: [], outputs: [], connections: [] }
            next.inputs = Array.isArray(next.inputs) ? next.inputs : []
            next.channels = Array.isArray(next.channels) ? next.channels : []
            next.connections = Array.isArray(next.connections) ? next.connections : []

            if (!next.inputs.some((i: any) => i.id === "pro_mic_speech")) {
                next.inputs.push({ id: "pro_mic_speech", name: "Speaker Mic (Duck Trigger)", type: "mic" })
            }
            if (!next.channels.some((c: any) => c.id === "music_bus")) {
                next.channels.push({ id: "music_bus", name: "Music / Backing Bus", volume: 1 })
            }
            const hasConn = next.connections.some((c: any) => c.from === "pro_mic_speech" && c.to === "music_bus" && c.type === "sidechain")
            if (!hasConn) {
                next.connections.push({
                    id: "conn_pro_speech_duck",
                    from: "pro_mic_speech",
                    to: "music_bus",
                    type: "sidechain"
                })
            }
            return next
        })
    } else if (presetId === "worship_split_stems") {
        audioRouting.update((cfg) => {
            const next: any = cfg ? JSON.parse(JSON.stringify(cfg)) : { inputs: [], channels: [], outputs: [], connections: [] }
            next.channels = Array.isArray(next.channels) ? next.channels : []
            const required = [
                { id: "stem_backing", name: "Stem: Backing Tracks (FOH + Stream)", volume: 1 },
                { id: "stem_click_guide", name: "Stem: Click & Guide (Stage IEM Only)", volume: 0.85 },
                { id: "stem_pads", name: "Stem: Ambient Worship Pads", volume: 0.75 }
            ]
            required.forEach((ch) => {
                if (!next.channels.some((existing: any) => existing.id === ch.id)) {
                    next.channels.push(ch)
                }
            })
            return next
        })
    } else if (presetId === "broadcast_safety_chain") {
        const current = get(audioEffects) || {}
        audioEffects.set({
            ...current,
            main: {
                stack: [
                    { id: "pro_eq_1", type: "equalizer", enabled: true, config: { low: -1.5, mid: 0.5, high: 1.0 } },
                    { id: "pro_comp_1", type: "compressor", enabled: true, config: { threshold: -18, ratio: 3.2, attack: 0.015, release: 0.22 } },
                    { id: "pro_lim_1", type: "limiter", enabled: true, config: { threshold: -1.0, release: 0.1 } }
                ]
            }
        })
    }

    toastMessages.update((list) => [...list, `Audio Preset Applied: ${preset.name}`])
    return { applied: true, presetName: preset.name }
}
