// Chromium command-line switches applied before app "ready"
import { app } from "electron"
import os from "os"
import { config } from "../data/store"

function appendEnableFeatures(features: string) {
    const existing = app.commandLine.getSwitchValue("enable-features")
    const merged = [...new Set([...existing.split(","), ...features.split(",")].filter(Boolean))].join(",")
    app.commandLine.appendSwitch("enable-features", merged)
}

function appendDisableFeatures(features: string) {
    const existing = app.commandLine.getSwitchValue("disable-features")
    const merged = [...new Set([...existing.split(","), ...features.split(",")].filter(Boolean))].join(",")
    app.commandLine.appendSwitch("disable-features", merged)
}

function appendJsFlags(flags: string[]) {
    const existing = app.commandLine.getSwitchValue("js-flags").trim()
    const parts = existing ? existing.split(/\s+/) : []
    for (const flag of flags) {
        const prefix = flag.split("=")[0]
        if (!parts.some((p) => p === flag || p.startsWith(`${prefix}=`))) parts.push(flag)
    }
    if (parts.length) app.commandLine.appendSwitch("js-flags", parts.join(" "))
}

export function applyCommandLineSwitches() {
    // Prevent Chromium from suspending muted background media in offscreen capture windows
    app.commandLine.appendSwitch("disable-background-media-suspend")

    // Cap Chromium HTTP & media disk caches (100 MB each) to prevent unbounded disk/RAM bloat on long runs
    app.commandLine.appendSwitch("disk-cache-size", String(100 * 1024 * 1024))
    app.commandLine.appendSwitch("media-cache-size", String(100 * 1024 * 1024))

    // Disable unused Chromium background services (component updater, domain reliability telemetry, link pings, Chromecast mDNS MediaRouter, Autofill/Translate)
    app.commandLine.appendSwitch("disable-component-update")
    app.commandLine.appendSwitch("disable-domain-reliability")
    app.commandLine.appendSwitch("no-pings")
    appendDisableFeatures("AutofillServerCommunication,MediaRouter,OptimizationHints,Translate")

    // Expose V8 GC for explicit memory trimming + adaptive renderer heap ceiling scaled to system RAM
    const totalMemGB = os.totalmem() / (1024 * 1024 * 1024)
    const maxOldSpaceMB = totalMemGB <= 8 ? 1536 : 2560
    appendJsFlags(["--expose-gc", `--max-old-space-size=${maxOldSpaceMB}`])

    // Enable hardware GPU rasterization & zero-copy textures when hardware acceleration is active
    if (config.get("disableHardwareAcceleration") !== true) {
        app.commandLine.appendSwitch("enable-gpu-rasterization")
        app.commandLine.appendSwitch("enable-zero-copy")
        if (process.platform === "darwin" || process.platform === "win32") {
            appendEnableFeatures("CanvasOopRasterization")
        }
    }

    if (process.platform === "linux") applyLinuxSwitches()
}

function applyLinuxSwitches() {
    // Electron 38+ defaults --ozone-platform-hint to "auto", which selects native Wayland when
    // WAYLAND_DISPLAY is set. Default to XWayland (x11) when an X11/XWayland DISPLAY is available
    // and the user did not explicitly pass --ozone-platform.
    // Pros:
    //  - Multi-monitor output window positioning (setPosition/setBounds) works; native Wayland
    //    intentionally forbids clients from setting global window coordinates, stacking all outputs.
    //  - Ctrl+click window dragging and fullscreen/kiosk placement work reliably.
    //  - Avoids native Wayland multi-GPU DMA-BUF quirks (scrambled AMD output, NVIDIA error 7).
    // Cons:
    //  - Fractional HiDPI scaling (e.g. 125%/150%) can look slightly softer than native Wayland.
    //  - Users on pure Wayland without XWayland (no DISPLAY) or who want native Wayland can still
    //    opt in explicitly via --ozone-platform=wayland.
    if (process.env.DISPLAY && !app.commandLine.hasSwitch("ozone-platform")) {
        app.commandLine.appendSwitch("ozone-platform", "x11")
    }

    // Keep vsync enabled by default for smooth frame pacing on visible output windows;
    // updateOsrPaintDrive() already drives offscreen paints on Linux. Headless/compositor-less
    // setups where BeginFrame stalls can opt in with FS_LINUX_DISABLE_VSYNC=1.
    if (process.env.FS_LINUX_DISABLE_VSYNC === "1") {
        app.commandLine.appendSwitch("disable-gpu-vsync")
        app.commandLine.appendSwitch("disable-frame-rate-limit")
        console.info("[LINUX] FS_LINUX_DISABLE_VSYNC=1: GPU vsync and frame rate limit DISABLED")
    }

    // Offscreen/background windows on Linux need throttling disabled so paint events keep arriving
    appendDisableFeatures("CalculateNativeWinOcclusion")
    app.commandLine.appendSwitch("disable-renderer-backgrounding")
    app.commandLine.appendSwitch("disable-background-timer-throttling")
    app.commandLine.appendSwitch("disable-backgrounding-occluded-windows")

    // VA-API hardware video decode/encode
    const linuxVaapi = process.env.FS_LINUX_VAAPI
    const renderNodePinned = app.commandLine.hasSwitch("render-node-override")
    if (linuxVaapi === "0") {
        console.info("[LINUX] FS_LINUX_VAAPI=0: VA-API hardware video decode DISABLED")
    } else if (renderNodePinned && !linuxVaapi) {
        // On multi-GPU Linux with --render-node-override, VA-API can decode on a different
        // DRM node than Chromium's pinned GBM device, causing gbm_bo_import to fail and
        // crash the GPU process (exit_code=8704). Users can still opt in with FS_LINUX_VAAPI=1.
        console.info("[LINUX] VA-API hardware video decode skipped (--render-node-override is active; set FS_LINUX_VAAPI=1 to force)")
    } else if (config.get("disableHardwareAcceleration") !== true) {
        let vaapiFeatures = "AcceleratedVideoDecodeLinuxGL,AcceleratedVideoEncoder,VaapiIgnoreDriverChecks"
        if (linuxVaapi === "zero") vaapiFeatures += ",AcceleratedVideoDecodeLinuxZeroCopyGL"
        appendEnableFeatures(vaapiFeatures)
        console.info(`[LINUX] VA-API hardware video decode enabled by default (--enable-features=${app.commandLine.getSwitchValue("enable-features")})`)
    }

    if (process.env.FS_LINUX_MEDIA_LOG === "1") {
        app.commandLine.appendSwitch("enable-logging", "stderr")
        app.commandLine.appendSwitch("vmodule", "*vaapi*=2,*video_decoder*=2")
    }
}
