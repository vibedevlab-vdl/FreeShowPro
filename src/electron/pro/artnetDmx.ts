import dgram from "dgram"
import type { ArtNetConfig } from "../../types/ProFeatures"

const ARTNET_HEADER = Buffer.from([0x41, 0x72, 0x74, 0x2d, 0x4e, 0x65, 0x74, 0x00]) // "Art-Net\0"
const OPCODE_DMX = 0x5000 // OpDmx (little-endian: 0x00, 0x50)
const PROT_VER = 14 // Art-Net 4 protocol version

let txSocket: dgram.Socket | null = null
let rxSocket: dgram.Socket | null = null
let sequenceCounter = 1
let lastReceivedDmx: { universe: number; channels: number[]; timestamp: number; from: string } | null = null

/**
 * Build a spec-compliant Art-Net 4 OpDmx (0x5000) UDP packet.
 * Channels map is 1-based DMX channels (1..512) -> value (0..255).
 */
export function buildArtNetDmxPacket(universe: number, channels: { [ch: number]: number }, sequence = 0, physical = 0): Buffer {
    const dmxData = Buffer.alloc(512, 0)
    Object.entries(channels || {}).forEach(([chStr, val]) => {
        const ch = Number(chStr)
        if (Number.isInteger(ch) && ch >= 1 && ch <= 512) {
            dmxData[ch - 1] = Math.max(0, Math.min(255, Math.round(Number(val) || 0)))
        }
    })

    const header = Buffer.alloc(18)
    ARTNET_HEADER.copy(header, 0) // 0..7: "Art-Net\0"
    header.writeUInt16LE(OPCODE_DMX, 8) // 8..9: OpDmx little-endian
    header.writeUInt16BE(PROT_VER, 10) // 10..11: Protocol version 14 big-endian
    header.writeUInt8(sequence & 0xff, 12) // 12: Sequence
    header.writeUInt8(physical & 0xff, 13) // 13: Physical port
    header.writeUInt16LE(universe & 0x7fff, 14) // 14..15: SubUni / Net (15-bit port-address LE)
    header.writeUInt16BE(512, 16) // 16..17: DMX length big-endian (even 2..512)

    return Buffer.concat([header, dmxData])
}

/**
 * Parse an incoming Art-Net OpDmx UDP packet for bi-directional lighting feedback.
 */
export function parseArtNetDmxPacket(buf: Buffer): { universe: number; sequence: number; channels: number[] } | null {
    if (!buf || buf.length < 20) return null
    if (!buf.subarray(0, 8).equals(ARTNET_HEADER)) return null
    const opCode = buf.readUInt16LE(8)
    if (opCode !== OPCODE_DMX) return null

    const sequence = buf.readUInt8(12)
    const universe = buf.readUInt16LE(14) & 0x7fff
    const length = Math.min(512, buf.readUInt16BE(16))
    const payload = buf.subarray(18, 18 + length)
    const channels = Array.from(payload)

    return { universe, sequence, channels }
}

function getTxSocket(): dgram.Socket {
    if (!txSocket) {
        txSocket = dgram.createSocket({ type: "udp4", reuseAddr: true })
        txSocket.bind(() => {
            try {
                txSocket?.setBroadcast(true)
            } catch {
                // ignore if platform disallows broadcast on bound socket
            }
        })
    }
    return txSocket
}

export function sendArtNetDmx(config: ArtNetConfig, channels: { [ch: number]: number }): Promise<{ success: boolean; error?: string; bytesSent?: number }> {
    return new Promise((resolve) => {
        try {
            const seq = sequenceCounter
            sequenceCounter = sequenceCounter >= 255 ? 1 : sequenceCounter + 1

            const packet = buildArtNetDmxPacket(config.universe ?? 0, channels, seq)
            const sock = getTxSocket()
            const port = config.port || 6454
            const targetIp = config.targetIp?.trim() || "255.255.255.255"

            sock.send(packet, port, targetIp, (err, bytes) => {
                if (err) {
                    resolve({ success: false, error: err.message })
                } else {
                    resolve({ success: true, bytesSent: bytes })
                }
            })
        } catch (error: any) {
            resolve({ success: false, error: error?.message || "Art-Net send failed" })
        }
    })
}

export function startArtNetListener(port = 6454): { listening: boolean; error?: string } {
    if (rxSocket) return { listening: true }
    try {
        rxSocket = dgram.createSocket({ type: "udp4", reuseAddr: true })
        rxSocket.on("message", (msg, rinfo) => {
            const parsed = parseArtNetDmxPacket(msg)
            if (parsed) {
                lastReceivedDmx = {
                    universe: parsed.universe,
                    channels: parsed.channels,
                    timestamp: Date.now(),
                    from: rinfo.address
                }
            }
        })
        rxSocket.on("error", () => {
            stopArtNetListener()
        })
        rxSocket.bind(port)
        return { listening: true }
    } catch (error: any) {
        rxSocket = null
        return { listening: false, error: error?.message || "Could not bind Art-Net UDP port" }
    }
}

export function stopArtNetListener() {
    if (rxSocket) {
        try {
            rxSocket.close()
        } catch {
            // ignore
        }
        rxSocket = null
    }
}

export function getArtNetStatus() {
    return {
        listening: !!rxSocket,
        lastReceived: lastReceivedDmx
    }
}
