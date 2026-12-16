import { get, writable, type Writable } from "svelte/store"
import type { FailoverStatus } from "../../types/ProFeatures"
import { activeAudienceLook, audienceLooks, failoverConfig, outputs, toastMessages } from "../stores"
import { crdtMerge, crdtSet, createCrdtDocument, type CrdtDocument, type CrdtOperation } from "./crdtCollab"

/**
 * FreeShowPro Live Sync Bridge:
 * - Coordinates real-time LAN CRDT state convergence across peers
 * - Executes automatic Backup Failover Takeover when Primary heartbeat drops
 * - Debounces Primary snapshot broadcasting on live output/look changes
 */

export const crdtLiveDocument: Writable<CrdtDocument> = writable(createCrdtDocument("local_console"))
export const latestFailoverEvent: Writable<FailoverStatus | null> = writable(null)

let autoPushTimer: ReturnType<typeof setTimeout> | null = null
let pushFnRef: ((snapshot: any) => void) | null = null
let autoPushUnsubscribers: (() => void)[] = []

function notify(msg: string) {
    toastMessages.update((list) => [...list, msg])
}

/**
 * Initialize local CRDT peer identity (preserves existing registers if already populated).
 */
export function initCrdtPeer(peerId: string) {
    if (!peerId) return
    crdtLiveDocument.update((doc) => ({
        ...doc,
        peerId
    }))
}

/**
 * Commit a local CRDT key-value update and return the generated operation for LAN broadcast.
 */
export function commitLocalCrdtField(key: string, value: any): CrdtOperation {
    let emitted!: CrdtOperation
    crdtLiveDocument.update((doc) => {
        const res = crdtSet(doc, key, value)
        emitted = res.op
        return res.doc
    })
    return emitted
}

/**
 * Merge remote CRDT operations received over LAN UDP and apply known live keys
 * (e.g. `look:<id>` or `activeLook`) directly to FreeShowPro stores cleanly.
 */
export function handleIncomingCrdtOps(ops: CrdtOperation[], _from = "", peerId = ""): string[] {
    if (!Array.isArray(ops) || !ops.length) return []

    let applied: string[] = []
    let latestRegisters: Record<string, CrdtOperation> = {}

    crdtLiveDocument.update((doc) => {
        const merged = crdtMerge(doc, ops)
        applied = merged.appliedKeys
        latestRegisters = merged.doc.registers
        return merged.doc
    })

    // Apply recognized live shared keys into app stores
    applied.forEach((key) => {
        const op = latestRegisters[key]
        if (!op || op.deleted) return

        if (key === "activeAudienceLook" && typeof op.value === "string") {
            activeAudienceLook.set(op.value)
        } else if (key.startsWith("audienceLook:") && op.value && typeof op.value === "object") {
            const lookId = key.slice("audienceLook:".length)
            audienceLooks.update((all) => ({ ...all, [lookId]: op.value }))
        }
    })

    if (applied.length > 0 && peerId) {
        notify(`CRDT synced ${applied.length} change(s) from ${peerId}`)
    }

    return applied
}

/**
 * Handle push events from the Electron Hot-Standby Failover engine.
 * When `failoverTriggered` fires on a Backup node with `autoTakeover: true`,
 * automatically restores the latest Primary live output snapshot.
 */
export function handleIncomingFailoverEvent(status: FailoverStatus): boolean {
    if (!status) return false
    latestFailoverEvent.set(status)

    const cfg = get(failoverConfig)
    if (status.role === "backup" && status.failoverTriggered && cfg.autoTakeover && status.lastSnapshot?.outputs) {
        outputs.set(status.lastSnapshot.outputs)
        if (typeof status.lastSnapshot.activeAudienceLook === "string") {
            activeAudienceLook.set(status.lastSnapshot.activeAudienceLook)
        }
        notify("AUTO-FAILOVER ACTIVATED: Backup took over Primary live outputs!")
        return true
    }

    return false
}

/**
 * Enable automatic debounced snapshot pushing from Primary node whenever
 * live `$outputs` or `$activeAudienceLook` changes.
 */
export function attachPrimaryFailoverAutoPush(pushFn: (snapshot: any) => void) {
    detachPrimaryFailoverAutoPush()
    pushFnRef = pushFn

    const schedulePush = () => {
        if (get(failoverConfig).role !== "primary" || !pushFnRef) return
        if (autoPushTimer) clearTimeout(autoPushTimer)
        autoPushTimer = setTimeout(() => {
            autoPushTimer = null
            if (get(failoverConfig).role !== "primary" || !pushFnRef) return
            pushFnRef({
                activeAudienceLook: get(activeAudienceLook),
                outputs: get(outputs),
                sentAt: Date.now()
            })
        }, 120)
    }

    autoPushUnsubscribers = [outputs.subscribe(schedulePush), activeAudienceLook.subscribe(schedulePush)]
}

export function detachPrimaryFailoverAutoPush() {
    if (autoPushTimer) {
        clearTimeout(autoPushTimer)
        autoPushTimer = null
    }
    autoPushUnsubscribers.forEach((unsub) => unsub())
    autoPushUnsubscribers = []
    pushFnRef = null
}
