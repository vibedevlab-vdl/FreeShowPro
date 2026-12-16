const fs = require("fs")
const path = require("path")

// electron-builder Arch enum: ia32 = 0, x64 = 1, armv7l = 2, arm64 = 3
const ARCH_NAMES = { 0: "ia32", 1: "x64", 2: "arm", 3: "arm64" }

function keepMatching(dir, shouldKeep) {
    if (!fs.existsSync(dir)) return
    for (const entry of fs.readdirSync(dir)) {
        if (!shouldKeep(entry)) fs.rmSync(path.join(dir, entry), { recursive: true, force: true })
    }
}

function stripBuildJunk(dir) {
    if (!fs.existsSync(dir)) return
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) {
            if (entry.name === ".deps" || entry.name === "obj.target") {
                fs.rmSync(full, { recursive: true, force: true })
            } else {
                stripBuildJunk(full)
            }
        } else if (entry.name.endsWith(".d") || entry.name.endsWith(".target.mk") || entry.name === "Makefile" || entry.name === "config.gypi") {
            fs.rmSync(full, { force: true })
        }
    }
}

exports.default = async function afterPack(context) {
    const platform = context.electronPlatformName // "win32" | "darwin" | "linux"
    const arch = ARCH_NAMES[context.arch] || "x64"

    const resourcesDir = platform === "darwin" ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`, "Contents", "Resources") : path.join(context.appOutDir, "resources")
    const unpackedModules = path.join(resourcesDir, "app.asar.unpacked", "node_modules")

    // For macOS Universal builds, strip arch-dependent compiler metadata (.d / .deps / Makefile / config.gypi)
    // and keep both x64 and arm64 prebuilds so @electron/universal merges cleanly.
    if (platform === "darwin" && String(context.appOutDir || "").includes("universal")) {
        stripBuildJunk(unpackedModules)
        return
    }
    if (!fs.existsSync(unpackedModules)) return

    // strip redundant unpacked native prebuilds that don't match the exact target OS and arch
    keepMatching(path.join(unpackedModules, "better-sqlite3", "prebuilds"), (e) => e.startsWith(`${platform}-${arch}`))
    keepMatching(path.join(unpackedModules, "koffi", "build", "koffi"), (e) => e === `${platform}_${arch}`)
    keepMatching(path.join(unpackedModules, "@julusian", "jpeg-turbo", "prebuilds"), (e) => e === `jpeg-turbo-${platform}-${arch}`)
    keepMatching(path.join(unpackedModules, "node-hid", "prebuilds"), (e) => e.endsWith(`-${platform}-${arch}`))
    const jazzTarget = platform === "win32" ? "win64" : platform === "linux" ? "linux64" : arch === "arm64" ? "macosa64" : "macos64"
    keepMatching(path.join(unpackedModules, "jazz-midi", "bin"), (e) => e === jazzTarget)
}
