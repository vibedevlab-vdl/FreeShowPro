/* ==========================================================================
   FreeShowPro Branding Site — Clean Interactive Script
   OS auto-detect, GitHub Releases sync, interactive workspace preview
   ========================================================================== */

(function () {
    "use strict";

    const REPO = "vibedevlab-vdl/FreeShowPro";
    const FALLBACK_VERSION = "v1.0.0-beta";
    const RELEASES_URL = `https://github.com/${REPO}/releases`;
    const RELEASES_API = `https://api.github.com/repos/${REPO}/releases?per_page=5`;

    const OS_INFO = {
        macos: { label: "Unduh untuk macOS Universal", key: "mac-dmg" },
        windows: { label: "Unduh untuk Windows (.exe)", key: "win-exe" },
        linux: { label: "Unduh untuk Linux (AppImage)", key: "linux-appimage" },
        android: { label: "Unduh RemoteShowPro (.apk)", key: "android-apk" }
    };

    const state = {
        detectedOS: "macos",
        selectedOS: "macos",
        version: FALLBACK_VERSION,
        releaseUrl: RELEASES_URL,
        assets: {}
    };

    function detectOS() {
        const plat = (navigator.userAgentData && navigator.userAgentData.platform) || "";
        const s = `${plat} ${navigator.userAgent || ""} ${navigator.platform || ""}`.toLowerCase();
        if (s.includes("android")) return "android";
        if (s.includes("win")) return "windows";
        if (s.includes("mac") || s.includes("darwin") || s.includes("iphone") || s.includes("ipad")) return "macos";
        if (s.includes("linux") || s.includes("x11")) return "linux";
        return "macos";
    }

    function fmtMB(bytes) {
        return typeof bytes === "number" && bytes > 0 ? `${(bytes / 1048576).toFixed(1)} MB` : "";
    }

    function mapAssets(list) {
        const out = {};
        if (!Array.isArray(list)) return out;
        const pick = (fn) => list.find((a) => a && a.name && a.browser_download_url && fn(a.name.toLowerCase()));
        out["mac-dmg"] = pick((n) => n.endsWith(".dmg") && n.includes("universal")) || pick((n) => n.endsWith(".dmg"));
        out["win-exe"] = pick((n) => n.endsWith(".exe") && !n.includes("blockmap"));
        out["win-msi"] = pick((n) => n.endsWith(".msi"));
        out["linux-appimage"] = pick((n) => n.endsWith(".appimage"));
        out["linux-deb"] = pick((n) => n.endsWith(".deb"));
        out["linux-rpm"] = pick((n) => n.endsWith(".rpm"));
        out["android-apk"] = pick((n) => n.endsWith(".apk") && n.includes("remote")) || pick((n) => n.endsWith(".apk"));
        return out;
    }

    function renderDownloads() {
        const info = OS_INFO[state.selectedOS] || OS_INFO.macos;
        const asset = state.assets[info.key];
        const href = (asset && asset.browser_download_url) || state.releaseUrl;
        const mb = asset ? fmtMB(asset.size) : "";

        const btn = document.getElementById("primary-dl-btn");
        const label = document.getElementById("primary-dl-label");
        const meta = document.getElementById("primary-dl-meta");
        const drawerBtn = document.getElementById("drawer-dl-btn");

        if (btn) btn.href = href;
        if (label) label.textContent = info.label;
        if (meta) meta.textContent = mb ? `${state.version} (${mb})` : state.version;
        if (drawerBtn) {
            drawerBtn.href = href;
            drawerBtn.textContent = info.label;
        }

        document.querySelectorAll("[data-select-os]").forEach((b) => {
            b.classList.toggle("active", b.getAttribute("data-select-os") === state.selectedOS);
        });

        document.querySelectorAll("[data-card-os]").forEach((row) => {
            row.classList.toggle("detected-os", row.getAttribute("data-card-os") === state.detectedOS);
        });

        document.querySelectorAll("[data-asset-key]").forEach((link) => {
            const a = state.assets[link.getAttribute("data-asset-key")];
            link.href = (a && a.browser_download_url) || state.releaseUrl;
        });

        document.querySelectorAll("[data-size-key]").forEach((el) => {
            const a = state.assets[el.getAttribute("data-size-key")];
            el.textContent = a ? `(${fmtMB(a.size)})` : "";
        });
    }

    async function loadRelease() {
        const statusEl = document.getElementById("release-status");
        try {
            const res = await fetch(RELEASES_API, { headers: { Accept: "application/vnd.github+json" } });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const releases = await res.json();
            const rel = Array.isArray(releases) ? releases.find((r) => !r.draft) || releases[0] : null;
            if (rel) {
                state.version = rel.tag_name || FALLBACK_VERSION;
                state.releaseUrl = rel.html_url || RELEASES_URL;
                state.assets = mapAssets(rel.assets);
                const count = Object.values(state.assets).filter(Boolean).length;
                if (statusEl) {
                    statusEl.textContent = `Rilis ${state.version} tersedia di GitHub (${count} file installer untuk macOS, Windows, Linux, dan Android).`;
                }
            }
        } catch (_err) {
            if (statusEl) {
                statusEl.textContent = `Seluruh installer tersedia di halaman GitHub Releases (${FALLBACK_VERSION}).`;
            }
        } finally {
            renderDownloads();
        }
    }

    function initDrawer() {
        const toggle = document.getElementById("menu-toggle");
        const close = document.getElementById("menu-close");
        const drawer = document.getElementById("mobile-menu");
        const scrim = document.getElementById("drawer-scrim");

        const setOpen = (open) => {
            if (!drawer || !scrim || !toggle) return;
            drawer.hidden = !open;
            scrim.hidden = !open;
            toggle.setAttribute("aria-expanded", String(open));
            document.body.style.overflow = open ? "hidden" : "";
        };

        if (toggle) toggle.addEventListener("click", () => setOpen(drawer.hidden));
        if (close) close.addEventListener("click", () => setOpen(false));
        if (scrim) scrim.addEventListener("click", () => setOpen(false));
        if (drawer) drawer.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setOpen(false)));
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && drawer && !drawer.hidden) setOpen(false);
        });
    }

    function initAppPreview() {
        const fsBtn = document.getElementById("btn-app-fullscreen");
        const shell = document.getElementById("live-app-shell");
        if (fsBtn && shell) {
            fsBtn.addEventListener("click", async () => {
                try {
                    if (document.fullscreenElement) {
                        await document.exitFullscreen();
                    } else if (shell.requestFullscreen) {
                        await shell.requestFullscreen();
                    }
                } catch (_err) {
                    // Fallback: open in new tab if fullscreen blocked
                    window.open("./app-demo/index.html", "_blank", "noopener");
                }
            });
            document.addEventListener("fullscreenchange", () => {
                fsBtn.textContent = document.fullscreenElement ? "Keluar Layar Penuh" : "Layar Penuh";
            });
        }
    }

    function initComparison() {
        const tabs = document.querySelectorAll("[data-filter]");
        const rows = document.querySelectorAll("#cmp-table tbody tr");
        tabs.forEach((tab) => {
            tab.addEventListener("click", () => {
                const f = tab.getAttribute("data-filter");
                tabs.forEach((t) => t.classList.toggle("active", t === tab));
                rows.forEach((r) => { r.hidden = f !== "all" && r.getAttribute("data-cat") !== f; });
            });
        });

        const sel = document.getElementById("mobile-vs");
        const tbl = document.getElementById("cmp-table");
        if (sel && tbl) {
            sel.addEventListener("change", () => {
                const v = sel.value;
                tbl.classList.toggle("single-vs", v !== "all");
                tbl.querySelectorAll("[data-col]").forEach((c) => c.classList.toggle("vs-on", c.getAttribute("data-col") === v));
            });
        }
    }

    function initCopyAndOS() {
        document.querySelectorAll("[data-select-os]").forEach((b) => {
            b.addEventListener("click", () => {
                state.selectedOS = b.getAttribute("data-select-os") || "macos";
                renderDownloads();
            });
        });

        const copyBtn = document.getElementById("gk-copy");
        const cmd = document.getElementById("gk-cmd");
        if (copyBtn && cmd) {
            copyBtn.addEventListener("click", async () => {
                try {
                    await navigator.clipboard.writeText(cmd.textContent.trim());
                    copyBtn.textContent = "Tersalin";
                    setTimeout(() => { copyBtn.textContent = "Salin"; }, 1600);
                } catch (_e) {
                    copyBtn.textContent = "Pilih & salin";
                }
            });
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        state.detectedOS = detectOS();
        state.selectedOS = state.detectedOS;
        renderDownloads();
        initDrawer();
        initAppPreview();
        initComparison();
        initCopyAndOS();
        loadRelease();
    });
})();
