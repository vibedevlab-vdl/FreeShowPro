import dgram from "dgram"
import type { CrdtOperation } from "../../frontend/utils/crdtCollab"

export interface CrdtNetworkPacket {
    magic: "FREESHOWPRO_CRDT_V1"
    peerId: string
    ts: number
    ops: CrdtOperation[]
}

export interface CrdtTransportConfig {
    port: number // default 5526
    targetHost: string // default "255.255.255.255"
    peerId: string
}

export interface CrdtTransportStatus {
    active: boolean
    port: number
    targetHost: string
    peerId: string
    packetsSent: number
    packetsReceived: number
    knownPeers: string[]
}

let socket: dgram.Socket | null = null
let config: CrdtTransportConfig = {
    port: 5526,
    targetHost: "255.255.255.255",
    peerId: "peer_local"
}
let status: CrdtTransportStatus = {
    active: false,
    port: 5526,
    targetHost: "255.255.255.255",
    peerId: "peer_local",
    packetsSent: 0,
    packetsReceived: 0,
    knownPeers: []
}

let onOpsCallback: ((ops: CrdtOperation[], from: string, peerId: string) => void) | null = null

export function setCrdtOpsListener(cb: ((ops: CrdtOperation[], from: string, peerId: string) => void) | null) {
    onOpsCallback = cb
}

export function encodeCrdtPacket(peerId: string, ops: CrdtOperation[]): Buffer {
    const packet: CrdtNetworkPacket = {
        magic: "FREESHOWPRO_CRDT_V1",
        peerId,
        ts: Date.now(),
        ops
    }
    return Buffer.from(JSON.stringify(packet), "utf8")
}

export function decodeCrdtPacket(buf: Buffer): CrdtNetworkPacket | null {
    try {
        const parsed = JSON.parse(buf.toString("utf8"))
        if (parsed?.magic !== "FREESHOWPRO_CRDT_V1") return null
        if (!parsed.peerId || !Array.isArray(parsed.ops)) return null
        return parsed as CrdtNetworkPacket
    } catch {
        return null
    }
}

export function stopCrdtTransport(): CrdtTransportStatus {
    if (socket) {
        try {
            socket.close()
        } catch {
            // ignore
        }
        socket = null
    }
    status = {
        ...status,
        active: false
    }
    return { ...status }
}

export function startCrdtTransport(nextConfig: Partial<CrdtTransportConfig>): CrdtTransportStatus {
    stopCrdtTransport()
    config = {
        port: nextConfig.port || 5526,
        targetHost: nextConfig.targetHost?.trim() || "255.255.255.255",
        peerId: nextConfig.peerId?.trim() || "peer_local"
    }

    status = {
        active: true,
        port: config.port,
        targetHost: config.targetHost,
        peerId: config.peerId,
        packetsSent: 0,
        packetsReceived: 0,
        knownPeers: []
    }

    try {
        socket = dgram.createSocket({ type: "udp4", reuseAddr: true })
        socket.on("message", (msg, rinfo) => {
            const decoded = decodeCrdtPacket(msg)
            if (!decoded) return
            // Ignore our own looped broadcast packets
            if (decoded.peerId === config.peerId) return

            status.packetsReceived++
            if (!status.knownPeers.includes(decoded.peerId)) {
                status.knownPeers = [...status.knownPeers, decoded.peerId].slice(-32)
            }
            onOpsCallback?.(decoded.ops, rinfo.address, decoded.peerId)
        })
        socket.on("error", () => {
            stopCrdtTransport()
        })
        socket.bind(config.port, () => {
            try {
                socket?.setBroadcast(true)
            } catch {
                // ignore
            }
        })
    } catch {
        status.active = false
    }

    return { ...status }
}

export function broadcastCrdtOps(ops: CrdtOperation[]): boolean {
    if (!socket || !status.active || !ops?.length) return false
    try {
        const buf = encodeCrdtPacket(config.peerId, ops)
        socket.send(buf, config.port, config.targetHost)
        status.packetsSent++
        return true
    } catch {
        return false
    }
}

export function getCrdtTransportStatus(): CrdtTransportStatus {
    return { ...status }
}
