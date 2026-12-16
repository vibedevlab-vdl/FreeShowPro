const { execSync } = require("child_process")
const fs = require("fs")
const path = require("path")
const os = require("os")

const projectRoot = path.resolve(__dirname, "..")
const pkgJson = JSON.parse(fs.readFileSync(path.join(projectRoot, "package.json"), "utf8"))
const electronVersion = (pkgJson.devDependencies?.electron || "45.6.1").replace(/^[^\d]*/, "")
const stageRoot = path.join(os.tmpdir(), "freeshowpro-native-stage")
const nodeGypBin = path.join(projectRoot, "node_modules", ".bin", "node-gyp")

const pythonBin = fs.existsSync("/usr/local/opt/python@3.13/bin/python3.13")
    ? "/usr/local/opt/python@3.13/bin/python3.13"
    : fs.existsSync("/usr/local/bin/python3.12")
      ? "/usr/local/bin/python3.12"
      : process.env.PYTHON || "python3"

function run(cmd, cwd) {
    console.log(`\n[FreeShowPro Native] > ${cmd}`)
    execSync(cmd, {
        cwd,
        stdio: "inherit",
        env: {
            ...process.env,
            PYTHON: pythonBin,
            npm_config_runtime: "electron",
            npm_config_target: electronVersion,
            npm_config_disturl: "https://electronjs.org/headers",
            npm_config_arch: process.arch
        }
    })
}

function copyDir(src, dst) {
    fs.cpSync(src, dst, { recursive: true, force: true })
}

function prepareStage() {
    fs.rmSync(stageRoot, { recursive: true, force: true })
    fs.mkdirSync(path.join(stageRoot, "node_modules"), { recursive: true })
    // Copy node-addon-api & nan headers into space-free stage so realpathSync has zero spaces
    for (const dep of ["node-addon-api", "nan"]) {
        const src = path.join(projectRoot, "node_modules", dep)
        if (fs.existsSync(src)) {
            copyDir(src, path.join(stageRoot, "node_modules", dep))
        }
    }
}

function buildModuleInStage(moduleName, extraPrepare) {
    const srcMod = path.join(projectRoot, "node_modules", moduleName)
    if (!fs.existsSync(srcMod)) {
        console.warn(`[FreeShowPro Native] Skipping missing module: ${moduleName}`)
        return false
    }

    const stageMod = path.join(stageRoot, "node_modules", moduleName)
    fs.rmSync(stageMod, { recursive: true, force: true })
    copyDir(srcMod, stageMod)

    try {
        if (extraPrepare) extraPrepare(stageMod)

        run(
            `"${nodeGypBin}" rebuild --target=${electronVersion} --arch=${process.arch} --dist-url=https://electronjs.org/headers --runtime=electron`,
            stageMod
        )

        const builtRelease = path.join(stageMod, "build", "Release")
        if (fs.existsSync(builtRelease)) {
            const targetRelease = path.join(srcMod, "build", "Release")
            fs.mkdirSync(targetRelease, { recursive: true })
            copyDir(builtRelease, targetRelease)

            // Copy assembled ndi/ SDK folder if present (for grandiose)
            const stageNdi = path.join(stageMod, "ndi")
            if (fs.existsSync(stageNdi)) {
                copyDir(stageNdi, path.join(srcMod, "ndi"))
            }
            console.log(`[FreeShowPro Native] Built & installed: ${moduleName}`)
            return true
        }
        return false
    } catch (err) {
        console.warn(`[FreeShowPro Native] Failed building ${moduleName}: ${err.message}`)
        return false
    }
}

function prepareGrandioseNdiMac(stageMod) {
    if (process.platform !== "darwin") return
    const ndiInclude = path.join(stageMod, "ndi", "include")
    if (fs.existsSync(ndiInclude)) {
        console.log("[FreeShowPro Native] NDI SDK headers already present.")
        return
    }

    const pkgCache = path.join(os.tmpdir(), "Install_NDI_SDK_v6_Apple.pkg")
    const extractDir = path.join(stageRoot, "ndi_extract")
    fs.rmSync(extractDir, { recursive: true, force: true })

    // Resilient curl download with resume & retries
    run(
        `curl -fSL --retry 3 --retry-delay 3 -C - --max-time 600 -o "${pkgCache}" "https://downloads.ndi.tv/SDK/NDI_SDK_Mac/Install_NDI_SDK_v6_Apple.pkg"`,
        stageRoot
    )
    run(`pkgutil --expand "${pkgCache}" "${extractDir}"`, stageRoot)
    run(`cpio -idmu -F "${path.join(extractDir, "NDI_SDK_Component.pkg", "Payload")}"`, extractDir)

    const ndiDir = path.join(stageMod, "ndi")
    fs.rmSync(ndiDir, { recursive: true, force: true })
    fs.mkdirSync(path.join(ndiDir, "include"), { recursive: true })
    fs.mkdirSync(path.join(ndiDir, "lib", "mac-a64"), { recursive: true })
    fs.mkdirSync(path.join(ndiDir, "lib", "mac-x64"), { recursive: true })

    copyDir(path.join(extractDir, "NDI SDK for Apple", "include"), path.join(ndiDir, "include"))
    const dylib = path.join(extractDir, "NDI SDK for Apple", "lib", "macOS", "libndi.dylib")
    if (fs.existsSync(dylib)) {
        fs.copyFileSync(dylib, path.join(ndiDir, "lib", "mac-a64", "libndi.dylib"))
        fs.copyFileSync(dylib, path.join(ndiDir, "lib", "mac-x64", "libndi.dylib"))
    }
}

function main() {
    const skipNdiDownload = process.argv.includes("--skip-ndi")
    console.log(`[FreeShowPro Native] Electron target: v${electronVersion} (${process.platform}/${process.arch})`)
    prepareStage()

    const results = []
    try {
        results.push({ name: "osr-capture (GPU Readback)", ok: buildModuleInStage("osr-capture") })
        results.push({ name: "better-sqlite3 (SQLite)", ok: buildModuleInStage("better-sqlite3") })
        results.push({ name: "macadam (Blackmagic SDI)", ok: buildModuleInStage("macadam") })
        if (!skipNdiDownload) {
            results.push({ name: "grandiose (NDI SDK)", ok: buildModuleInStage("grandiose", prepareGrandioseNdiMac) })
        } else {
            results.push({ name: "grandiose (NDI SDK)", ok: fs.existsSync(path.join(projectRoot, "node_modules/grandiose/build/Release/grandiose.node")) })
        }

        console.log("\n=== FreeShowPro Native Addon Build Summary ===")
        results.forEach((r) => console.log(`  ${r.ok ? "[OK]" : "[--]"} ${r.name}`))
    } finally {
        fs.rmSync(stageRoot, { recursive: true, force: true })
        console.log(`[FreeShowPro Native] Cleaned up staging dir: ${stageRoot}`)
    }
}

main()
