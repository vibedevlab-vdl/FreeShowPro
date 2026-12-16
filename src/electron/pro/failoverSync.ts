import dgram from "dgram"
import type { FailoverConfig, FailoverStatus } from "../../types/ProFeatures"

interface FailoverPacket {
    magic: "FREESHOW_FAILOVER_V1"
    type: "heartbeat" | "snapshot"
    ts: number
    payload?: any
}

let socket: dgram.Socket | null = null
let heartbeatTimer: NodeJS.Timeout | null = null
let watchdogTimer: NodeJS.Timeout | null = null
let onFailoverEventCallback: ((nextStatus: FailoverStatus) => void) | null = null

export function setFailoverEventListener(cb: ((nextStatus: FailoverStatus) => void) | null) {
    onFailoverEventCallback = cb
}

let currentConfig: FailoverConfig = {
    role: "off",
    port: 5525,
    targetHost: "255.255.255.255",
    heartbeatMs: 500,
    timeoutMs: 2000,
    autoTakeover: true
}

let status: FailoverStatus = {
    role: "off",
    active: false,
    peerAlive: false,
    lastHeartbeatAt: 0,
    packetsSent: 0,
    packetsReceived: 0,
    failoverTriggered: false
}

export function encodeFailoverPacket(type: "heartbeat" | "snapshot", payload?: any): Buffer {
    const packet: FailoverPacket = {
        magic: "FREESHOW_FAILOVER_V1",
        type,
        ts: Date.now(),
        payload
    }
    return Buffer.from(JSON.stringify(packet), "utf8")
}

export function decodeFailoverPacket(buf: Buffer): FailoverPacket | null {
    try {
        const parsed = JSON.parse(buf.toString("utf8"))
        if (parsed?.magic !== "FREESHOW_FAILOVER_V1") return null
        if (parsed.type !== "heartbeat" && parsed.type !== "snapshot") return null
        return parsed as FailoverPacket
    } catch {
        return null
    }
}

export function stopFailoverEngine(): FailoverStatus {
    if (heartbeatTimer) {
        clearInterval(heartbeatTimer)
        heartbeatTimer = null
    }
    if (watchdogTimer) {
        clearInterval(watchdogTimer)
        watchdogTimer = null
    }
    if (socket) {
        try {
            socket.close()
        } catch {
            // ignore
        }
        socket = null
    }

    currentConfig = { ...currentConfig, role: "off" }
    status = {
        role: "off",
        active: false,
        peerAlive: false,
        lastHeartbeatAt: 0,
        packetsSent: 0,
        packetsReceived: 0,
        failoverTriggered: false
    }
    return { ...status }
}

export function configureFailoverEngine(config: FailoverConfig): FailoverStatus {
    stopFailoverEngine()
    currentConfig = { ...currentConfig, ...config }

    if (currentConfig.role === "off") {
        return { ...status }
    }

    status = {
        role: currentConfig.role,
        active: true,
        peerAlive: false,
        lastHeartbeatAt: 0,
        packetsSent: 0,
        packetsReceived: 0,
        failoverTriggered: false
    }

    try {
        socket = dgram.createSocket({ type: "udp4", reuseAddr: true })

        if (currentConfig.role === "primary") {
            socket.bind(() => {
                try {
                    socket?.setBroadcast(true)
                } catch {
                    // ignore
                }
            })

            const interval = Math.max(200, currentConfig.heartbeatMs || 500)
            heartbeatTimer = setInterval(() => {
                sendFailoverPacket("heartbeat")
            }, interval)
        } else if (currentConfig.role === "backup") {
            socket.on("message", (msg) => {
                const decoded = decodeFailoverPacket(msg)
                if (!decoded) return
                status.packetsReceived++
                status.lastHeartbeatAt = Date.now()
                status.peerAlive = true
                status.failoverTriggered = false
                if (decoded.type === "snapshot" && decoded.payload) {
                    status.lastSnapshot = decoded.payload
                    onFailoverEventCallback?.({ ...status })
                }
            })

            socket.bind(currentConfig.port || 5525)

            const timeoutMs = Math.max(800, currentConfig.timeoutMs || 2000)
            watchdogTimer = setInterval(() => {
                if (status.lastHeartbeatAt > 0 && Date.now() - status.lastHeartbeatAt > timeoutMs) {
                    const wasTriggered = status.failoverTriggered
                    status.peerAlive = false
                    if (currentConfig.autoTakeover) {
                        status.failoverTriggered = true
                        if (!wasTriggered) {
                            onFailoverEventCallback?.({ ...status })
                        }
                    }
                }
            }, 300)
        }
    } catch {
        status.active = false
    }

    return { ...status }
}

export function sendFailoverPacket(type: "heartbeat" | "snapshot", payload?: any): boolean {
    if (!socket || currentConfig.role !== "primary") return false
    try {
        const buf = encodeFailoverPacket(type, payload)
        socket.send(buf, currentConfig.port || 5525, currentConfig.targetHost || "255.255.255.255")
        status.packetsSent++
        return true
    } catch {
        return false
    }
}

export function getFailoverStatus(): FailoverStatus {
    return { ...status }
}
