/* ==========================================================================
   FreeShowPro Branding Site — OS Auto-Detect, GitHub Releases & Studio Demos
   Developed by Vibe Dev Lab · GNU GPL v3.0
   ========================================================================== */

(function () {
    "use strict";

    const REPO_OWNER = "vibedevlab-vdl";
    const REPO_NAME = "FreeShowPro";
    const FALLBACK_VERSION = "v1.0.0-beta";
    const RELEASES_PAGE_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`;
    const LATEST_API_URL = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases/latest`;
    const ALL_RELEASES_API_URL = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases?per_page=5`;

    const OS_CONFIG = {
        macos: {
            label: "Download for macOS (Universal .dmg)",
            shortLabel: "macOS Universal",
            sub: "Intel + Apple Silicon · Metal GPU",
            assetKey: "mac-dmg",
            iconSvg: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.33c.67-.81 1.12-1.94 1-3.08-.96.04-2.13.64-2.82 1.45-.61.7-.15 1.85-1.01 2.96 1.08.08 2.16-.52 2.83-1.33z"/></svg>`
        },
        windows: {
            label: "Download for Windows (.exe)",
            shortLabel: "Windows x64",
            sub: "Windows 10 / 11 · NSIS Setup (.msi available)",
            assetKey: "win-exe",
            iconSvg: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 5.55 10.55 4.5v7.1H3V5.55zm8.45-1.18L21 3v8.6h-9.55V4.37zM3 12.45h7.55v7.08L3 18.45v-6zm8.45 0H21V21l-9.55-1.36v-7.19z"/></svg>`
        },
        linux: {
            label: "Download for Linux (.AppImage)",
            shortLabel: "Linux x64",
            sub: "Portable AppImage · .deb & .rpm available",
            assetKey: "linux-appimage",
            iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M7 20h10M9 18v2M15 18v2M8 9l2.5 2.5L8 14M12.5 14H16"/></svg>`
        },
        android: {
            label: "Download RemoteShowPro for Android (.apk)",
            shortLabel: "Android APK",
            sub: "Direct APK Install · LAN Auto-Discovery (:5510)",
            assetKey: "android-apk",
            iconSvg: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.6 9.48l1.84-3.18a.5.5 0 0 0-.86-.5l-1.88 3.24a11.4 11.4 0 0 0-9.4 0L5.42 5.8a.5.5 0 0 0-.86.5L6.4 9.48A9.84 9.84 0 0 0 2 17.5h20a9.84 9.84 0 0 0-4.4-8.02zM8.5 14a1 1 0 1 1 0-2 1 1 0 0 1 0 2zm7 0a1 1 0 1 1 0-2 1 1 0 0 1 0 2z"/></svg>`
        }
    };

    const state = {
        selectedOS: "macos",
        detectedOS: "macos",
        releaseVersion: FALLBACK_VERSION,
        releasePageUrl: RELEASES_PAGE_URL,
        assets: {}
    };

    /**
     * Detects visitor OS using navigator.userAgentData with navigator.userAgent fallback.
     * Checks Android before Linux because Android user agents include "Linux".
     */
    function detectVisitorOS() {
        const uaDataPlatform = (navigator.userAgentData && navigator.userAgentData.platform) || "";
        const ua = navigator.userAgent || "";
        const platform = navigator.platform || "";
        const combined = `${uaDataPlatform} ${ua} ${platform}`.toLowerCase();

        if (combined.includes("android")) return "android";
        if (combined.includes("win")) return "windows";
        if (combined.includes("mac") || combined.includes("darwin") || combined.includes("iphone") || combined.includes("ipad")) {
            return "macos";
        }
        if (combined.includes("linux") || combined.includes("x11") || combined.includes("ubuntu") || combined.includes("fedora")) {
            return "linux";
        }
        return "macos";
    }

    function formatBytes(bytes) {
        if (!bytes || typeof bytes !== "number") return "";
        const mb = bytes / (1024 * 1024);
        return `${mb.toFixed(1)} MB`;
    }

    /**
     * Maps GitHub Release assets array into semantic platform download keys.
     */
    function mapReleaseAssets(assets) {
        const mapped = {};
        if (!Array.isArray(assets)) return mapped;

        const pick = (predicate) => assets.find((a) => a && a.name && a.browser_download_url && predicate(a.name.toLowerCase()));

        mapped["mac-dmg"] =
            pick((n) => n.endsWith(".dmg") && n.includes("universal")) ||
            pick((n) => n.endsWith(".dmg"));

        mapped["mac-zip"] =
            pick((n) => n.endsWith(".zip") && (n.includes("mac") || n.includes("universal") || n.includes("darwin"))) ||
            pick((n) => n.endsWith(".zip"));

        mapped["win-exe"] =
            pick((n) => n.endsWith(".exe") && !n.includes("blockmap"));

        mapped["win-msi"] =
            pick((n) => n.endsWith(".msi"));

        mapped["linux-appimage"] =
            pick((n) => n.endsWith(".appimage"));

        mapped["linux-deb"] =
            pick((n) => n.endsWith(".deb"));

        mapped["linux-rpm"] =
            pick((n) => n.endsWith(".rpm"));

        mapped["android-apk"] =
            pick((n) => n.endsWith(".apk") && n.includes("remote")) ||
            pick((n) => n.endsWith(".apk"));

        return mapped;
    }

    function updateDownloadUI() {
        const cfg = OS_CONFIG[state.selectedOS] || OS_CONFIG.macos;
        const primaryBtn = document.getElementById("primary-download-btn");
        const primaryLabel = document.getElementById("primary-download-label");
        const primarySub = document.getElementById("primary-download-sub");
        const primaryIcon = document.getElementById("primary-os-icon");
        const heroVersion = document.getElementById("hero-version-text");

        const matchedAsset = state.assets[cfg.assetKey];
        const targetHref = (matchedAsset && matchedAsset.browser_download_url) || state.releasePageUrl;
        const sizeNote = matchedAsset && matchedAsset.size ? ` · ${formatBytes(matchedAsset.size)}` : "";

        if (primaryBtn) {
            primaryBtn.href = targetHref;
            primaryBtn.setAttribute("data-os", state.selectedOS);
        }
        if (primaryLabel) {
            primaryLabel.textContent = cfg.label;
        }
        if (primarySub) {
            const autoTag = state.selectedOS === state.detectedOS ? "Detected · " : "";
            primarySub.textContent = `${autoTag}${state.releaseVersion}${sizeNote} · ${cfg.sub}`;
        }
        if (primaryIcon) {
            primaryIcon.innerHTML = cfg.iconSvg;
        }
        if (heroVersion) {
            heroVersion.textContent = `${state.releaseVersion} · Open-Source GPL-3.0 · by Vibe Dev Lab`;
        }

        // Update OS switcher pills
        document.querySelectorAll("[data-select-os]").forEach((btn) => {
            const isSelected = btn.getAttribute("data-select-os") === state.selectedOS;
            btn.classList.toggle("active", isSelected);
            btn.setAttribute("aria-pressed", String(isSelected));
        });

        // Highlight matching OS download card
        document.querySelectorAll("[data-card-os]").forEach((card) => {
            card.classList.toggle("detected-os", card.getAttribute("data-card-os") === state.selectedOS);
        });

        // Update every platform download button with live release asset URLs if available
        document.querySelectorAll("[data-asset-key]").forEach((link) => {
            const key = link.getAttribute("data-asset-key");
            const asset = state.assets[key];
            if (asset && asset.browser_download_url) {
                link.href = asset.browser_download_url;
                link.title = `Download ${asset.name} (${formatBytes(asset.size)})`;
            } else {
                link.href = state.releasePageUrl;
            }
        });
    }

    async function fetchGitHubRelease() {
        const statusEl = document.getElementById("release-api-status");
        try {
            let release = null;

            const latestRes = await fetch(LATEST_API_URL, {
                headers: { Accept: "application/vnd.github+json" }
            });

            if (latestRes.ok) {
                release = await latestRes.json();
            } else {
                // Prereleases (like v1.0.0-beta) are excluded from /releases/latest; fall back to /releases list
                const listRes = await fetch(ALL_RELEASES_API_URL, {
                    headers: { Accept: "application/vnd.github+json" }
                });
                if (listRes.ok) {
                    const releases = await listRes.json();
                    if (Array.isArray(releases)) {
                        release = releases.find((r) => r && !r.draft) || null;
                    }
                }
            }

            if (release && release.tag_name) {
                state.releaseVersion = release.tag_name;
                state.releasePageUrl = release.html_url || RELEASES_PAGE_URL;
                state.assets = mapReleaseAssets(release.assets);
                const count = Object.values(state.assets).filter(Boolean).length;
                if (statusEl) {
                    statusEl.innerHTML = count > 0
                        ? `Live release <code>${state.releaseVersion}</code> synced from GitHub · ${count} direct installers ready.`
                        : `Release <code>${state.releaseVersion}</code> found on GitHub · open Releases page for installers.`;
                }
                updateDownloadUI();
            } else if (statusEl) {
                statusEl.innerHTML = `Installers distributed via <a href="${RELEASES_PAGE_URL}" target="_blank" rel="noopener noreferrer">GitHub Releases</a> · <code>${FALLBACK_VERSION}</code>`;
            }
        } catch (_err) {
            if (statusEl) {
                statusEl.innerHTML = `Direct download fallback active → <a href="${RELEASES_PAGE_URL}" target="_blank" rel="noopener noreferrer">GitHub Releases</a>`;
            }
        }
    }

    /* ----------------------------------------------------------------------
       Interactive Hero Broadcast Console (PVW/PGM + T-Bar)
       ---------------------------------------------------------------------- */
    function initHeroConsole() {
        const cues = [
            {
                kicker: "Worship Set · Song 02",
                title: "Way Maker, Miracle Worker",
                sub: "Promise Keeper, Light in the Darkness"
            },
            {
                kicker: "Yohanes 3:16 · TB / NIV",
                title: "For God so loved the world…",
                sub: "Karena begitu besar kasih Allah akan dunia ini"
            },
            {
                kicker: "Sermon Note · Main Point 01",
                title: "Anchored in Unshakeable Grace",
                sub: "Ibrani 6:19 · Hebrews 6:19"
            }
        ];

        let pgmIdx = 0;
        let pvwIdx = 1;

        const tbar = document.getElementById("hero-tbar");
        const cutBtn = document.getElementById("hero-cut-btn");
        const autoBtn = document.getElementById("hero-auto-btn");
        const blendEl = document.getElementById("hero-pgm-blend");
        const readoutEl = document.getElementById("hero-transition-readout");

        const pvwKicker = document.getElementById("hero-pvw-kicker");
        const pvwTitle = document.getElementById("hero-pvw-title");
        const pvwSub = document.getElementById("hero-pvw-sub");

        const pgmKicker = document.getElementById("hero-pgm-kicker");
        const pgmTitle = document.getElementById("hero-pgm-title");
        const pgmSub = document.getElementById("hero-pgm-sub");

        function renderMonitors() {
            const pvw = cues[pvwIdx];
            const pgm = cues[pgmIdx];
            if (pvwKicker) pvwKicker.textContent = pvw.kicker;
            if (pvwTitle) pvwTitle.textContent = pvw.title;
            if (pvwSub) pvwSub.textContent = pvw.sub;
            if (pgmKicker) pgmKicker.textContent = pgm.kicker;
            if (pgmTitle) pgmTitle.textContent = pgm.title;
            if (pgmSub) pgmSub.textContent = pgm.sub;
        }

        function executeSwap() {
            pgmIdx = pvwIdx;
            pvwIdx = (pvwIdx + 1) % cues.length;
            renderMonitors();
            if (tbar) tbar.value = "0";
            if (blendEl) blendEl.style.opacity = "0";
            if (readoutEl) readoutEl.textContent = "DISSOLVE 0%";
        }

        if (tbar) {
            tbar.addEventListener("input", () => {
                const val = Number(tbar.value);
                if (blendEl) blendEl.style.opacity = String((val / 100) * 0.9);
                if (readoutEl) readoutEl.textContent = `DISSOLVE ${val}%`;
                if (val >= 100) {
                    executeSwap();
                }
            });
        }

        if (cutBtn) {
            cutBtn.addEventListener("click", () => {
                executeSwap();
                if (readoutEl) readoutEl.textContent = "HARD CUT 0ms";
            });
        }

        if (autoBtn) {
            let animating = false;
            autoBtn.addEventListener("click", () => {
                if (animating) return;
                animating = true;
                let progress = 0;
                const step = () => {
                    progress += 8;
                    if (progress >= 100) {
                        executeSwap();
                        if (readoutEl) readoutEl.textContent = "AUTO COMPLETE";
                        animating = false;
                        return;
                    }
                    if (tbar) tbar.value = String(progress);
                    if (blendEl) blendEl.style.opacity = String((progress / 100) * 0.9);
                    if (readoutEl) readoutEl.textContent = `AUTO ${progress}%`;
                    window.requestAnimationFrame(step);
                };
                window.requestAnimationFrame(step);
            });
        }

        renderMonitors();
    }

    /* ----------------------------------------------------------------------
       Interactive Feature Showcase Tabs & Live Panel Widgets
       ---------------------------------------------------------------------- */
    function initFeatureTabs() {
        const tabs = Array.from(document.querySelectorAll(".feature-tab"));
        const panels = Array.from(document.querySelectorAll(".feature-panel"));

        function activateTab(tabId) {
            tabs.forEach((tab) => {
                const active = tab.getAttribute("data-tab") === tabId;
                tab.classList.toggle("active", active);
                tab.setAttribute("aria-selected", String(active));
            });
            panels.forEach((panel) => {
                const active = panel.id === `panel-${tabId}`;
                panel.classList.toggle("active", active);
                panel.hidden = !active;
            });
        }

        tabs.forEach((tab, idx) => {
            tab.addEventListener("click", () => activateTab(tab.getAttribute("data-tab")));
            tab.addEventListener("keydown", (e) => {
                if (e.key === "ArrowRight") {
                    const next = tabs[(idx + 1) % tabs.length];
                    next.focus();
                    activateTab(next.getAttribute("data-tab"));
                } else if (e.key === "ArrowLeft") {
                    const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
                    prev.focus();
                    activateTab(prev.getAttribute("data-tab"));
                }
            });
        });

        // Panel 1: 8-Layer Stack & Audience Looks
        const lookPresets = {
            sanctuary: {
                caption: "MAIN LED WALL · 3840×1080",
                layers: { mask: true, messages: true, announcements: false, props: true, overlay: true, slide: true, media: true, video: false }
            },
            stream: {
                caption: "LIVESTREAM LOWER-THIRD · ALPHA NDI",
                layers: { mask: false, messages: true, announcements: false, props: true, overlay: true, slide: true, media: false, video: true }
            },
            stage: {
                caption: "STAGE CONFIDENCE MONITOR · CLOCK + NEXT",
                layers: { mask: false, messages: false, announcements: false, props: true, overlay: false, slide: true, media: false, video: false }
            }
        };

        const layerButtons = document.querySelectorAll("#layer-stack-list .layer-item");
        const canvasPreview = document.getElementById("layer-canvas-preview");
        const lookCaption = document.getElementById("look-caption");

        function syncLayerVisual(layerKey, isOn) {
            if (!canvasPreview) return;
            const el = canvasPreview.querySelector(`[data-vis="${layerKey}"]`);
            if (el) el.hidden = !isOn;
        }

        layerButtons.forEach((btn) => {
            btn.addEventListener("click", () => {
                const isActive = btn.classList.toggle("active");
                const stateLabel = btn.querySelector(".l-state");
                if (stateLabel) stateLabel.textContent = isActive ? "ON" : "OFF";
                syncLayerVisual(btn.getAttribute("data-layer"), isActive);
            });
        });

        document.querySelectorAll("#look-selector .look-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                const lookKey = btn.getAttribute("data-look");
                const preset = lookPresets[lookKey];
                if (!preset) return;

                document.querySelectorAll("#look-selector .look-btn").forEach((b) => b.classList.toggle("active", b === btn));
                if (lookCaption) lookCaption.textContent = preset.caption;

                layerButtons.forEach((lBtn) => {
                    const key = lBtn.getAttribute("data-layer");
                    const on = Boolean(preset.layers[key]);
                    lBtn.classList.toggle("active", on);
                    const stateLabel = lBtn.querySelector(".l-state");
                    if (stateLabel) stateLabel.textContent = on ? "ON" : "OFF";
                    syncLayerVisual(key, on);
                });
            });
        });

        // Panel 2: PVW/PGM Switcher Bus
        const cueNames = ["1 · Intro", "2 · Verse", "3 · Chorus", "4 · Bible"];
        let busPgm = 0;
        let busPvw = 1;

        function renderBus() {
            document.querySelectorAll("#pgm-bus-keys .bus-key").forEach((b) => {
                b.classList.toggle("active-pgm", Number(b.getAttribute("data-cue")) === busPgm);
            });
            document.querySelectorAll("#pvw-bus-keys .bus-key").forEach((b) => {
                b.classList.toggle("active-pvw", Number(b.getAttribute("data-cue")) === busPvw);
            });
            const pgmOut = document.getElementById("bus-pgm-status");
            const pvwOut = document.getElementById("bus-pvw-status");
            if (pgmOut) pgmOut.textContent = cueNames[busPgm];
            if (pvwOut) pvwOut.textContent = cueNames[busPvw];
        }

        document.querySelectorAll("#pgm-bus-keys .bus-key").forEach((b) => {
            b.addEventListener("click", () => {
                busPgm = Number(b.getAttribute("data-cue"));
                renderBus();
            });
        });
        document.querySelectorAll("#pvw-bus-keys .bus-key").forEach((b) => {
            b.addEventListener("click", () => {
                busPvw = Number(b.getAttribute("data-cue"));
                renderBus();
            });
        });

        const swapBus = () => {
            const oldPgm = busPgm;
            busPgm = busPvw;
            busPvw = oldPgm;
            renderBus();
        };
        const busCutBtn = document.getElementById("bus-cut-btn");
        const busAutoBtn = document.getElementById("bus-auto-btn");
        if (busCutBtn) busCutBtn.addEventListener("click", swapBus);
        if (busAutoBtn) busAutoBtn.addEventListener("click", swapBus);

        // Panel 3: GPU Quad Warp & 4-Edge Blend
        const blendLR = document.getElementById("blend-lr");
        const blendTB = document.getElementById("blend-tb");
        const warpSkew = document.getElementById("warp-skew");
        const warpQuad = document.getElementById("warp-quad");
        const warpMask = document.getElementById("warp-blend-mask");
        const warpTelemetry = document.getElementById("warp-telemetry");

        function updateWarpDemo() {
            if (!blendLR || !blendTB || !warpSkew) return;
            const lr = Number(blendLR.value);
            const tb = Number(blendTB.value);
            const skew = Number(warpSkew.value);

            if (warpQuad) {
                warpQuad.style.transform = `rotateY(${skew}deg) skewX(${skew * 0.35}deg)`;
            }
            if (warpMask) {
                warpMask.style.background =
                    `linear-gradient(90deg, #070a10 0%, transparent ${lr}%, transparent ${100 - lr}%, #070a10 100%), ` +
                    `linear-gradient(180deg, #070a10 0%, transparent ${tb}%, transparent ${100 - tb}%, #070a10 100%)`;
            }
            if (warpTelemetry) {
                warpTelemetry.textContent = `BLEND: L ${lr}% · R ${lr}% · T/B ${tb}% · γ 2.2`;
            }
        }

        [blendLR, blendTB, warpSkew].forEach((input) => {
            if (input) input.addEventListener("input", updateWarpDemo);
        });

        // Panel 4: AI Bilingual Copilot
        const aiFeedback = document.getElementById("ai-feedback-line");
        document.querySelectorAll(".ai-stage-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                const card = btn.closest(".ai-cue-card");
                document.querySelectorAll(".ai-cue-card").forEach((c) => c.classList.remove("active"));
                if (card) {
                    card.classList.add("active");
                    const verseTitle = card.querySelector("strong") ? card.querySelector("strong").textContent : "Scripture";
                    if (aiFeedback) {
                        aiFeedback.textContent = `Staged "${verseTitle}" to Preview Monitor (0ms operator queue).`;
                    }
                }
            });
        });

        // Panel 5: Hot-Standby Failover Simulation
        let failedOver = false;
        const failoverBtn = document.getElementById("simulate-failover-btn");
        const nodePrimary = document.getElementById("node-primary");
        const nodeStandby = document.getElementById("node-standby");
        const primaryRole = document.getElementById("node-primary-role");
        const standbyRole = document.getElementById("node-standby-role");
        const heartbeatBadge = document.getElementById("heartbeat-badge");
        const clusterLog = document.getElementById("cluster-log");

        if (failoverBtn) {
            failoverBtn.addEventListener("click", () => {
                failedOver = !failedOver;
                if (failedOver) {
                    if (nodePrimary) {
                        nodePrimary.classList.remove("primary-node");
                        nodePrimary.classList.add("offline-node");
                    }
                    if (nodeStandby) {
                        nodeStandby.classList.remove("standby-node");
                        nodeStandby.classList.add("primary-node");
                    }
                    if (primaryRole) primaryRole.textContent = "PRIMARY · OFFLINE";
                    if (standbyRole) standbyRole.textContent = "ACTIVE TAKEOVER · ON AIR";
                    if (heartbeatBadge) heartbeatBadge.textContent = "FAILOVER · 180 ms";
                    if (clusterLog) clusterLog.textContent = "Automatic Hot-Standby promoted FOH-BACKUP-02 with zero dropped slides (CRDT v42).";
                    failoverBtn.textContent = "Restore Primary";
                } else {
                    if (nodePrimary) {
                        nodePrimary.classList.remove("offline-node");
                        nodePrimary.classList.add("primary-node");
                    }
                    if (nodeStandby) {
                        nodeStandby.classList.remove("primary-node");
                        nodeStandby.classList.add("standby-node");
                    }
                    if (primaryRole) primaryRole.textContent = "PRIMARY · ON AIR";
                    if (standbyRole) standbyRole.textContent = "HOT-STANDBY · READY";
                    if (heartbeatBadge) heartbeatBadge.textContent = "1.2 ms · SYNCED";
                    if (clusterLog) clusterLog.textContent = "Cluster healthy · CRDT vector clock synchronized across 2 LAN nodes.";
                    failoverBtn.textContent = "Simulate Failover";
                }
            });
        }

        // Panel 6: RemoteShowPro Phone Mockup
        const phoneToast = document.getElementById("phone-toast");
        document.querySelectorAll(".phone-act").forEach((btn) => {
            btn.addEventListener("click", () => {
                if (btn.classList.contains("phone-chip")) {
                    document.querySelectorAll(".phone-chip").forEach((c) => c.classList.remove("active"));
                    btn.classList.add("active");
                }
                const actionMsg = btn.getAttribute("data-phone-action") || "Command sent";
                if (phoneToast) {
                    phoneToast.textContent = `PRO_STATE · ${actionMsg}`;
                }
            });
        });
    }

    /* ----------------------------------------------------------------------
       Clipboard Copy & Mobile Navigation
       ---------------------------------------------------------------------- */
    function initUtilities() {
        // Copy buttons (e.g., macOS Gatekeeper xattr command)
        document.querySelectorAll(".copy-btn").forEach((btn) => {
            btn.addEventListener("click", async () => {
                const targetId = btn.getAttribute("data-copy-target");
                const targetEl = targetId ? document.getElementById(targetId) : null;
                if (!targetEl) return;
                const text = targetEl.textContent.trim();

                try {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        await navigator.clipboard.writeText(text);
                    } else {
                        const ta = document.createElement("textarea");
                        ta.value = text;
                        ta.style.position = "fixed";
                        ta.style.opacity = "0";
                        document.body.appendChild(ta);
                        ta.select();
                        document.execCommand("copy");
                        document.body.removeChild(ta);
                    }
                    btn.textContent = "Copied!";
                    btn.classList.add("copied");
                    window.setTimeout(() => {
                        btn.textContent = "Copy";
                        btn.classList.remove("copied");
                    }, 2000);
                } catch (_err) {
                    btn.textContent = "Copy manually";
                }
            });
        });

        // Mobile hamburger menu
        const menuToggle = document.getElementById("mobile-menu-toggle");
        const mobileNav = document.getElementById("mobile-nav");
        if (menuToggle && mobileNav) {
            menuToggle.addEventListener("click", () => {
                const isOpen = mobileNav.hidden;
                mobileNav.hidden = !isOpen;
                menuToggle.setAttribute("aria-expanded", String(isOpen));
            });
            mobileNav.querySelectorAll("a").forEach((link) => {
                link.addEventListener("click", () => {
                    mobileNav.hidden = true;
                    menuToggle.setAttribute("aria-expanded", "false");
                });
            });
        }
    }

    /* ----------------------------------------------------------------------
       Bootstrap
       ---------------------------------------------------------------------- */
    function init() {
        state.detectedOS = detectVisitorOS();
        state.selectedOS = state.detectedOS;

        // Wire OS switcher pills
        document.querySelectorAll("[data-select-os]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const os = btn.getAttribute("data-select-os");
                if (os && OS_CONFIG[os]) {
                    state.selectedOS = os;
                    updateDownloadUI();
                }
            });
        });

        updateDownloadUI();
        fetchGitHubRelease();
        initHeroConsole();
        initFeatureTabs();
        initUtilities();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
