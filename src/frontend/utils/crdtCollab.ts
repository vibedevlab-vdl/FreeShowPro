/**
 * Zero-Conflict Real-Time Collaboration CRDT (LWW-Element-Map with Lamport Clock).
 * Guarantees commutative, associative, and idempotent state convergence across
 * concurrent multi-user edits (lyrics, playlist order, stage notes, audience looks)
 * with deterministic peerId tie-breaking.
 */

export interface CrdtOperation<T = any> {
    key: string
    value: T
    clock: number
    peerId: string
    timestamp: number
    deleted?: boolean
}

export interface CrdtDocument {
    peerId: string
    clock: number
    registers: Record<string, CrdtOperation>
    opLog: CrdtOperation[]
}

export function createCrdtDocument(peerId: string): CrdtDocument {
    return {
        peerId: peerId || "peer_local",
        clock: 0,
        registers: {},
        opLog: []
    }
}

/**
 * Compare two CRDT operations deterministically.
 * Returns true if `incoming` wins over `existing`.
 */
export function doesOperationWin(incoming: CrdtOperation, existing?: CrdtOperation): boolean {
    if (!existing) return true
    if (incoming.clock !== existing.clock) return incoming.clock > existing.clock
    if (incoming.timestamp !== existing.timestamp) return incoming.timestamp > existing.timestamp
    // Deterministic lexicographical tie-breaker so all peers converge identically
    return incoming.peerId > existing.peerId
}

/**
 * Local write: increments Lamport clock and records a conflict-free LWW operation.
 */
export function crdtSet<T = any>(doc: CrdtDocument, key: string, value: T, timestamp = Date.now()): { doc: CrdtDocument; op: CrdtOperation<T> } {
    const nextClock = doc.clock + 1
    const op: CrdtOperation<T> = {
        key,
        value,
        clock: nextClock,
        peerId: doc.peerId,
        timestamp,
        deleted: false
    }

    const nextDoc: CrdtDocument = {
        peerId: doc.peerId,
        clock: nextClock,
        registers: { ...doc.registers, [key]: op },
        opLog: [...doc.opLog.slice(-199), op]
    }

    return { doc: nextDoc, op }
}

export function crdtDelete(doc: CrdtDocument, key: string, timestamp = Date.now()): { doc: CrdtDocument; op: CrdtOperation<null> } {
    const nextClock = doc.clock + 1
    const op: CrdtOperation<null> = {
        key,
        value: null,
        clock: nextClock,
        peerId: doc.peerId,
        timestamp,
        deleted: true
    }

    const nextDoc: CrdtDocument = {
        peerId: doc.peerId,
        clock: nextClock,
        registers: { ...doc.registers, [key]: op },
        opLog: [...doc.opLog.slice(-199), op]
    }

    return { doc: nextDoc, op }
}

/**
 * Merge one or more remote operations into a local CRDT document.
 * Commutative, associative, and idempotent — safe for out-of-order or duplicate delivery.
 */
export function crdtMerge(doc: CrdtDocument, remoteOps: CrdtOperation[]): { doc: CrdtDocument; appliedKeys: string[] } {
    let maxClock = doc.clock
    const registers = { ...doc.registers }
    const opLog = [...doc.opLog]
    const appliedKeys: string[] = []

    remoteOps.forEach((op) => {
        if (!op || !op.key) return
        maxClock = Math.max(maxClock, op.clock)

        if (doesOperationWin(op, registers[op.key])) {
            registers[op.key] = op
            appliedKeys.push(op.key)
            opLog.push(op)
        }
    })

    return {
        doc: {
            peerId: doc.peerId,
            clock: maxClock,
            registers,
            opLog: opLog.slice(-200)
        },
        appliedKeys
    }
}

/**
 * Materialize the live non-deleted key-value state from a CRDT document.
 */
export function crdtMaterialize(doc: CrdtDocument): Record<string, any> {
    const result: Record<string, any> = {}
    Object.entries(doc.registers).forEach(([key, op]) => {
        if (!op.deleted) result[key] = op.value
    })
    return result
}
