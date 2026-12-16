import { loadOsrCapture, frameTimestamp, type FrameSize, type SenderAdapter, type VideoFrameOpts } from "../capture/senderWorker"

// NDI adapter for the shared sender engine (../capture/senderWorker): everything grandiose-specific.
//
// Resources:
// https://www.npmjs.com/package/grandiose-mac
// https://github.com/Streampunk/grandiose
// https://github.com/rse/grandiose
// https://github.com/rse/vingester

const BYTES_PER_FLOAT32 = 4

// grandiose (native NDI addon), loaded inside the worker
let grandioseModule: any | null = null
let grandiosePromise: Promise<any | null> | null = null
let warned = false
const loadGrandiose = async (): Promise<any | null> => {
    if (grandioseModule) return grandioseModule
    if (!grandiosePromise) {
        grandiosePromise = import("grandiose")
            .then((m: any) => {
                grandioseModule = m.default || m
                return grandioseModule
            })
            .catch((err) => {
                if (!warned) console.error("Could not load NDI module:", err)
                warned = true
                grandiosePromise = null
                return null
            })
    }
    return grandiosePromise
}

// Reusable 3-slot ring buffer pool (matches MAX_INFLIGHT_SENDS) to avoid allocating
// 4MB–25MB per frame at 60fps during software BGRA->UYVY/UYVA NDI conversion (~95% less GC churn).
const NDI_POOL_SLOTS = 3
let uyvyPoolSize = 0
let uyvyPoolIdx = 0
let uyvyPool: Buffer[] = []

let uyvaPoolSize = 0
let uyvaPoolIdx = 0
let uyvaPool: Buffer[] = []
let activeNdiSenders = 0

function releaseNdiPools() {
    uyvyPool = []
    uyvyPoolSize = 0
    uyvyPoolIdx = 0
    uyvaPool = []
    uyvaPoolSize = 0
    uyvaPoolIdx = 0
}

function acquirePooledBuffer(kind: "uyvy" | "uyva", byteLength: number): Buffer {
    if (kind === "uyvy") {
        if (uyvyPoolSize !== byteLength || uyvyPool.length !== NDI_POOL_SLOTS) {
            uyvyPoolSize = byteLength
            uyvyPoolIdx = 0
            uyvyPool = Array.from({ length: NDI_POOL_SLOTS }, () => Buffer.allocUnsafe(byteLength))
        }
        const buf = uyvyPool[uyvyPoolIdx]
        uyvyPoolIdx = (uyvyPoolIdx + 1) % NDI_POOL_SLOTS
        return buf
    }
    if (uyvaPoolSize !== byteLength || uyvaPool.length !== NDI_POOL_SLOTS) {
        uyvaPoolSize = byteLength
        uyvaPoolIdx = 0
        uyvaPool = Array.from({ length: NDI_POOL_SLOTS }, () => Buffer.allocUnsafe(byteLength))
    }
    const buf = uyvaPool[uyvaPoolIdx]
    uyvaPoolIdx = (uyvaPoolIdx + 1) % NDI_POOL_SLOTS
    return buf
}

// integer/fixed-point BGRA -> UYVY packed 4:2:2 (BT.601 full range, coefficients scaled by 256);
// the fallback for platforms without osr-capture's native converter
export function bgraToUyvy(bgra: Buffer, width: number, height: number): Buffer {
    const out = acquirePooledBuffer("uyvy", width * 2 * height)
    const rowIn = width * 4
    const rowOut = width * 2
    for (let y = 0; y < height; y++) {
        let si = y * rowIn
        let di = y * rowOut
        const siEnd = si + rowIn
        while (si < siEnd) {
            const b0 = bgra[si]
            const g0 = bgra[si + 1]
            const r0 = bgra[si + 2]
            const b1 = bgra[si + 4]
            const g1 = bgra[si + 5]
            const r1 = bgra[si + 6]
            const u = ((-43 * r0 - 85 * g0 + 128 * b0) >> 8) + 128
            const v = ((128 * r0 - 107 * g0 - 21 * b0) >> 8) + 128
            out[di] = u < 0 ? 0 : u > 255 ? 255 : u // U
            out[di + 1] = (77 * r0 + 150 * g0 + 29 * b0) >> 8 // Y0 (0..255, no clamp needed)
            out[di + 2] = v < 0 ? 0 : v > 255 ? 255 : v // V
            out[di + 3] = (77 * r1 + 150 * g1 + 29 * b1) >> 8 // Y1
            si += 8
            di += 4
        }
    }
    return out
}

// BGRA -> UYVA: a UYVY colour plane (width*2*height) followed by a full-res alpha plane (width*height)
export function bgraToUyva(bgra: Buffer, width: number, height: number): Buffer {
    const uyvySize = width * 2 * height
    const out = acquirePooledBuffer("uyva", uyvySize + width * height)
    const rowIn = width * 4
    const rowUyvy = width * 2
    for (let y = 0; y < height; y++) {
        let si = y * rowIn
        let di = y * rowUyvy
        let ai = uyvySize + y * width
        const siEnd = si + rowIn
        while (si < siEnd) {
            const b0 = bgra[si]
            const g0 = bgra[si + 1]
            const r0 = bgra[si + 2]
            const a0 = bgra[si + 3]
            const b1 = bgra[si + 4]
            const g1 = bgra[si + 5]
            const r1 = bgra[si + 6]
            const a1 = bgra[si + 7]
            const u = ((-43 * r0 - 85 * g0 + 128 * b0) >> 8) + 128
            const v = ((128 * r0 - 107 * g0 - 21 * b0) >> 8) + 128
            out[di] = u < 0 ? 0 : u > 255 ? 255 : u // U
            out[di + 1] = (77 * r0 + 150 * g0 + 29 * b0) >> 8 // Y0
            out[di + 2] = v < 0 ? 0 : v > 255 ? 255 : v // V
            out[di + 3] = (77 * r1 + 150 * g1 + 29 * b1) >> 8 // Y1
            out[ai] = a0 // alpha px0
            out[ai + 1] = a1 // alpha px1
            si += 8
            di += 4
            ai += 2
        }
    }
    return out
}

export const ndiAdapter: SenderAdapter = {
    tag: "ndi",
    label: "NDI",
    load: loadGrandiose,
    describe: (msg) => (msg.groups ? `; In group: ${msg.groups}` : ""),
    recreateDelayMs: 500,

    async create(grandiose: any, _id: string, msg: any) {
        /* eslint @typescript-eslint/await-thenable: 0 */
        const sender = await grandiose.send({ name: msg.name, groups: msg.groups, clockVideo: false, clockAudio: false })
        if (!sender) return null
        activeNdiSenders++
        return { sender, sendFrame: (frame: any) => sender.video(frame), sendAudio: (frame: any) => sender.audio(frame), tsKey: "timecode" }
    },
    connections: (sender: any) => {
        try {
            return sender?.connections?.() || 0
        } catch {
            return 0
        }
    },
    destroy: (sender: any) => {
        try {
            sender?.destroy?.()
        } catch {
            // sender already destroyed
        } finally {
            activeNdiSenders = Math.max(0, activeNdiSenders - 1)
            if (activeNdiSenders === 0) releaseNdiPools()
        }
    },

    // NDI's wire format is UYVY 4:2:2, so sending it directly skips the SDK's own conversion: a frame
    // osr-capture converted on the GPU (format 1/2) goes as it is, BGRA is converted here
    prepareVideo(_grandiose: any, buffer: Buffer, size: FrameSize, format: number, transparent: boolean) {
        if (format === 1 || format === 2) return { data: buffer, format }

        const osr = loadOsrCapture()
        if (transparent) return { data: osr ? osr.convertBgraToUyva(buffer, size.width, size.height) : bgraToUyva(buffer, size.width, size.height), format: 2 }
        return { data: osr ? osr.convertBgraToUyvy(buffer, size.width, size.height) : bgraToUyvy(buffer, size.width, size.height), format: 1 }
    },

    videoFrame(grandiose: any, data: Buffer, { size, ratio, framerate, format }: VideoFrameOpts) {
        return {
            timecode: frameTimestamp(),
            xres: size.width,
            yres: size.height,
            frameRateN: Math.round(framerate * 1000),
            frameRateD: 1000,
            pictureAspectRatio: ratio,
            frameFormatType: grandiose.FORMAT_TYPE_PROGRESSIVE,
            lineStrideBytes: size.width * 2,
            fourCC: format === 2 ? grandiose.FOURCC_UYVA : grandiose.FOURCC_UYVY,
            data
        }
    },

    audioFrame(grandiose: any, buffer: Buffer, sampleRate: number, channelCount: number) {
        const noSamples = Math.trunc(buffer.length / (channelCount * BYTES_PER_FLOAT32))
        if (noSamples <= 0) return null

        return {
            sampleRate,
            noChannels: channelCount,
            noSamples,
            channelStrideBytes: noSamples * BYTES_PER_FLOAT32,
            fourCC: grandiose.FOURCC_FLTp,
            data: buffer
        }
    }
}
