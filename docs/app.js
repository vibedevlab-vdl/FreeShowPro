/* ==========================================================================
   FreeShowPro Branding Site — Interactive Controller (Desktop, Tablet & Mobile)
   Developed by Vibe Dev Lab · GNU GPL v3.0
   ========================================================================== */

(function () {
    "use strict";

    const REPO_OWNER = "vibedevlab-vdl";
    const REPO_NAME = "FreeShowPro";
    const FALLBACK_VERSION = "v1.0.0-beta";
    const RELEASES_PAGE_URL = `https://github.com/${REPO_OWNER}/${REPO_NAME}/releases`;
    const RELEASES_API_URL = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/releases?per_page=5`;

    const OS_CONFIG = {
        macos: {
            label: "Download for macOS Universal",
            shortLabel: "macOS .dmg",
            sub: "Intel + Apple Silicon · Metal GPU",
            assetKey: "mac-dmg",
            iconSvg: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.33c.67-.81 1.12-1.94 1-3.08-.96.04-2.13.64-2.82 1.45-.61.7-.15 1.85-1.01 2.96 1.08.08 2.16-.52 2.83-1.33z"/></svg>`
        },
        windows: {
            label: "Download for Windows (.exe)",
            shortLabel: "Windows .exe",
            sub: "Windows 10/11 64-bit · .msi available",
            assetKey: "win-exe",
            iconSvg: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 5.55 10.55 4.5v7.1H3V5.55zm8.45-1.18L21 3v8.6h-9.55V4.37zM3 12.45h7.55v7.08L3 18.45v-6zm8.45 0H21V21l-9.55-1.36v-7.19z"/></svg>`
        },
        linux: {
            label: "Download for Linux (.AppImage)",
            shortLabel: "Linux AppImage",
            sub: "Portable AppImage · .deb & .rpm available",
            assetKey: "linux-appimage",
            iconSvg: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="14" rx="2"/><path d="M7 20h10M9 18v2M15 18v2M8 9l2.5 2.5L8 14M12.5 14H16"/></svg>`
        },
        android: {
            label: "Download RemoteShowPro (.apk)",
            shortLabel: "Android .apk",
            sub: "Direct APK · LAN Auto-Discovery (:5510)",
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

    function detectVisitorOS() {
        const uaDataPlatform = (navigator.userAgentData && navigator.userAgentData.platform) || "";
        const combined = `${uaDataPlatform} ${navigator.userAgent || ""} ${navigator.platform || ""}`.toLowerCase();
        if (combined.includes("android")) return "android";
        if (combined.includes("win")) return "windows";
        if (combined.includes("mac") || combined.includes("darwin") || combined.includes("iphone") || combined.includes("ipad")) return "macos";
        if (combined.includes("linux") || combined.includes("x11") || combined.includes("ubuntu") || combined.includes("fedora")) return "linux";
        return "macos";
    }

    function formatBytes(bytes) {
        return typeof bytes === "number" && bytes > 0 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : "";
    }

    function mapReleaseAssets(assets) {
        const mapped = {};
        if (!Array.isArray(assets)) return mapped;
        const pick = (fn) => assets.find((a) => a && a.name && a.browser_download_url && fn(a.name.toLowerCase()));
        mapped["mac-dmg"] = pick((n) => n.endsWith(".dmg") && n.includes("universal")) || pick((n) => n.endsWith(".dmg"));
        mapped["win-exe"] = pick((n) => n.endsWith(".exe") && !n.includes("blockmap"));
        mapped["win-msi"] = pick((n) => n.endsWith(".msi"));
        mapped["linux-appimage"] = pick((n) => n.endsWith(".appimage"));
        mapped["linux-deb"] = pick((n) => n.endsWith(".deb"));
        mapped["linux-rpm"] = pick((n) => n.endsWith(".rpm"));
        mapped["android-apk"] = pick((n) => n.endsWith(".apk") && n.includes("remote")) || pick((n) => n.endsWith(".apk"));
        return mapped;
    }

    function updateDownloadUI() {
        const cfg = OS_CONFIG[state.selectedOS] || OS_CONFIG.macos;
        const asset = state.assets[cfg.assetKey];
        const href = (asset && asset.browser_download_url) || state.releasePageUrl;
        const sizeNote = asset && asset.size ? ` · ${formatBytes(asset.size)}` : "";

        const primaryBtn = document.getElementById("primary-download-btn");
        const primaryLabel = document.getElementById("primary-download-label");
        const primarySub = document.getElementById("primary-download-sub");
        const primaryIcon = document.getElementById("primary-os-icon");
        const drawerBtn = document.getElementById("drawer-download-btn");
        const drawerLabel = document.getElementById("drawer-download-label");
        const msbBtn = document.getElementById("msb-btn");
        const msbLabel = document.getElementById("msb-label");
        const msbSub = document.getElementById("msb-sub");

        if (primaryBtn) primaryBtn.href = href;
        if (primaryLabel) primaryLabel.textContent = cfg.label;
        if (primarySub) {
            const autoTag = state.selectedOS === state.detectedOS ? "Detected · " : "";
            primarySub.textContent = `${autoTag}${state.releaseVersion}${sizeNote} · ${cfg.sub}`;
        }
        if (primaryIcon) primaryIcon.innerHTML = cfg.iconSvg;

        if (drawerBtn) drawerBtn.href = href;
        if (drawerLabel) drawerLabel.textContent = cfg.label;
        if (msbBtn) msbBtn.href = href;
        if (msbLabel) msbLabel.textContent = cfg.shortLabel;
        if (msbSub) msbSub.textContent = `${state.releaseVersion}${sizeNote} · Gratis`;

        document.querySelectorAll("[data-select-os]").forEach((btn) => {
            const active = btn.getAttribute("data-select-os") === state.selectedOS;
            btn.classList.toggle("active", active);
            btn.setAttribute("aria-pressed", String(active));
        });

        document.querySelectorAll("[data-card-os]").forEach((card) => {
            card.classList.toggle("detected-os", card.getAttribute("data-card-os") === state.selectedOS);
        });

        document.querySelectorAll("[data-asset-key]").forEach((link) => {
            const key = link.getAttribute("data-asset-key");
            const a = state.assets[key];
            link.href = (a && a.browser_download_url) || state.releasePageUrl;
            if (a && a.name) link.title = `Download ${a.name} (${formatBytes(a.size)})`;
        });

        document.querySelectorAll("[data-size-key]").forEach((el) => {
            const a = state.assets[el.getAttribute("data-size-key")];
            el.textContent = a && a.size ? `(${formatBytes(a.size)})` : "";
        });
    }

    async function fetchGitHubRelease() {
        const statusEl = document.getElementById("release-api-status");
        try {
            const res = await fetch(RELEASES_API_URL, { headers: { Accept: "application/vnd.github+json" } });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const list = await res.json();
            const release = Array.isArray(list) ? list.find((r) => !r.draft) || list[0] : null;
            if (release) {
                state.releaseVersion = release.tag_name || FALLBACK_VERSION;
                state.releasePageUrl = release.html_url || RELEASES_PAGE_URL;
                state.assets = mapReleaseAssets(release.assets);
                const count = Object.keys(state.assets).filter((k) => state.assets[k]).length;
                if (statusEl) {
                    statusEl.innerHTML = `Live release <strong>${state.releaseVersion}</strong> synced from GitHub · <strong>${count}</strong> direct installers ready.`;
                }
            }
        } catch (_err) {
            if (statusEl) {
                statusEl.innerHTML = `Direct download via <a href="${RELEASES_PAGE_URL}" target="_blank" rel="noopener noreferrer">GitHub Releases (${FALLBACK_VERSION})</a>.`;
            }
        } finally {
            updateDownloadUI();
        }
    }

    /* ---------------- Header Scroll + Mobile Drawer + Sticky Bar ---------------- */
    function initNavigation() {
        const header = document.getElementById("site-header");
        const stickyBar = document.getElementById("mobile-sticky-bar");
        const menuBtn = document.getElementById("mobile-menu-toggle");
        const closeBtn = document.getElementById("mobile-menu-close");
        const drawer = document.getElementById("mobile-drawer");
        const backdrop = document.getElementById("mobile-backdrop");

        const onScroll = () => {
            const y = window.scrollY || 0;
            if (header) header.classList.toggle("scrolled", y > 24);
            if (stickyBar) {
                const isMobile = window.innerWidth <= 768;
                stickyBar.hidden = !(isMobile && y > 480);
            }
        };
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onScroll, { passive: true });
        onScroll();

        const setDrawer = (open) => {
            if (!drawer || !backdrop || !menuBtn) return;
            drawer.hidden = !open;
            backdrop.hidden = !open;
            menuBtn.setAttribute("aria-expanded", String(open));
            document.body.style.overflow = open ? "hidden" : "";
        };

        if (menuBtn) menuBtn.addEventListener("click", () => setDrawer(drawer.hidden));
        if (closeBtn) closeBtn.addEventListener("click", () => setDrawer(false));
        if (backdrop) backdrop.addEventListener("click", () => setDrawer(false));
        if (drawer) {
            drawer.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setDrawer(false)));
        }
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && drawer && !drawer.hidden) setDrawer(false);
        });
    }

    /* ---------------- Hero Interactive PVW / PGM Console ---------------- */
    function initHeroConsole() {
        const slides = [
            { label: "Chorus", bg: "bg-cobalt", html: "Kasih setia-Mu tak berkesudahan<br>Setiap pagi selalu baru" },
            { label: "Yohanes 3:16", bg: "bg-emerald", html: "Karena begitu besar kasih Allah<br>akan dunia ini... — Yoh 3:16" },
            { label: "Welcome", bg: "bg-violet", html: "Selamat Datang di Ibadah Raya<br>FreeShowPro Studio Live" },
            { label: "Closing", bg: "bg-obsidian", html: "Tuhan Yesus Memberkati<br>Sampai Jumpa Minggu Depan" }
        ];

        let pvwIdx = 0;
        let pgmSlide = { label: "Verse 1", bg: "bg-obsidian", html: "Sungguh besar setia-Mu Tuhan<br>Nyata di sepanjang hidupku" };

        const pvwLabel = document.getElementById("hero-pvw-label");
        const pvwText = document.getElementById("hero-pvw-text");
        const pvwScreen = document.getElementById("hero-pvw-screen");
        const pgmLabel = document.getElementById("hero-pgm-label");
        const pgmText = document.getElementById("hero-pgm-text");
        const pgmBg = document.getElementById("hero-pgm-bg");
        const dissolveLayer = document.getElementById("hero-dissolve-layer");
        const dissolveText = document.getElementById("hero-dissolve-text");
        const tbar = document.getElementById("hero-tbar");
        const tbarVal = document.getElementById("hero-tbar-val");
        const tickerEl = document.getElementById("hero-ticker");
        const tickerBtn = document.getElementById("hero-ticker-btn");

        const renderPvw = () => {
            const s = slides[pvwIdx];
            if (pvwLabel) pvwLabel.textContent = `${s.label} · Next`;
            if (pvwText) pvwText.innerHTML = s.html;
            if (pvwScreen) {
                const bg = pvwScreen.querySelector(".mon-bg");
                if (bg) bg.className = `mon-bg ${s.bg}`;
            }
            if (dissolveText) dissolveText.innerHTML = s.html;
        };

        const commitToPgm = () => {
            const next = slides[pvwIdx];
            pgmSlide = next;
            if (pgmLabel) pgmLabel.textContent = `${pgmSlide.label} · Live`;
            if (pgmText) pgmText.innerHTML = pgmSlide.html;
            if (pgmBg) pgmBg.className = `mon-bg ${pgmSlide.bg}`;
            if (dissolveLayer) dissolveLayer.style.opacity = "0";
            if (tbar) tbar.value = "0";
            if (tbarVal) tbarVal.textContent = "0%";
        };

        document.querySelectorAll("[data-hero-slide]").forEach((btn) => {
            btn.addEventListener("click", () => {
                pvwIdx = Number(btn.getAttribute("data-hero-slide")) || 0;
                document.querySelectorAll("[data-hero-slide]").forEach((b) => b.classList.toggle("active", b === btn));
                renderPvw();
            });
        });

        const cutBtn = document.getElementById("hero-cut-btn");
        if (cutBtn) cutBtn.addEventListener("click", commitToPgm);

        const autoBtn = document.getElementById("hero-auto-btn");
        if (autoBtn) {
            autoBtn.addEventListener("click", () => {
                let pct = 0;
                const step = () => {
                    pct += 8;
                    if (pct >= 100) {
                        commitToPgm();
                        return;
                    }
                    if (dissolveLayer) dissolveLayer.style.opacity = String(pct / 100);
                    if (tbar) tbar.value = String(pct);
                    if (tbarVal) tbarVal.textContent = `${pct}%`;
                    requestAnimationFrame(step);
                };
                requestAnimationFrame(step);
            });
        }

        if (tbar) {
            tbar.addEventListener("input", () => {
                const val = Number(tbar.value) || 0;
                if (tbarVal) tbarVal.textContent = `${val}%`;
                if (dissolveLayer) dissolveLayer.style.opacity = String(val / 100);
                if (val >= 100) commitToPgm();
            });
        }

        if (tickerBtn && tickerEl) {
            tickerBtn.addEventListener("click", () => {
                const active = tickerEl.hidden;
                tickerEl.hidden = !active;
                tickerEl.textContent = "LIVE ALERT · Parkir kendaraan B-412 mohon dipindahkan · FreeShowPro Messages Layer";
                tickerBtn.classList.toggle("active", active);
            });
        }

        renderPvw();
    }

    /* ---------------- Interactive 5-Tab Sandbox ---------------- */
    function initSandbox() {
        const tabs = document.querySelectorAll("[data-demo-tab]");
        const panes = document.querySelectorAll(".sandbox-pane");
        tabs.forEach((tab) => {
            tab.addEventListener("click", () => {
                const target = tab.getAttribute("data-demo-tab");
                tabs.forEach((t) => {
                    const on = t === tab;
                    t.classList.toggle("active", on);
                    t.setAttribute("aria-selected", String(on));
                });
                panes.forEach((p) => { p.hidden = p.id !== `pane-${target}`; });
            });
        });

        // 8-Layer toggles & Looks presets
        const syncLayers = () => {
            document.querySelectorAll("#layer-toggles input[data-layer]").forEach((cb) => {
                const el = document.querySelector(`[data-stage-layer="${cb.getAttribute("data-layer")}"]`);
                if (el) el.hidden = !cb.checked;
            });
        };
        document.querySelectorAll("#layer-toggles input[data-layer]").forEach((cb) => cb.addEventListener("change", syncLayers));

        const lookPresets = {
            worship: { bg: true, slide: true, announcement: false, props: true, effects: true, overlay: true, message: true, mask: true },
            stream: { bg: false, slide: true, announcement: false, props: true, effects: false, overlay: true, message: true, mask: false },
            sermon: { bg: true, slide: true, announcement: true, props: false, effects: false, overlay: false, message: false, mask: true }
        };
        document.querySelectorAll("[data-look]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const preset = lookPresets[btn.getAttribute("data-look")];
                if (!preset) return;
                document.querySelectorAll("[data-look]").forEach((b) => b.classList.toggle("active", b === btn));
                document.querySelectorAll("#layer-toggles input[data-layer]").forEach((cb) => {
                    cb.checked = !!preset[cb.getAttribute("data-layer")];
                });
                syncLayers();
            });
        });

        // Edge Blending sliders & presets
        const blendSlider = document.getElementById("blend-slider");
        const gammaSlider = document.getElementById("gamma-slider");
        const blendVal = document.getElementById("blend-val");
        const gammaVal = document.getElementById("gamma-val");
        const blendL = document.getElementById("warp-blend-left");
        const blendR = document.getElementById("warp-blend-right");
        const calibToggle = document.getElementById("calib-grid-toggle");
        const calibGrid = document.getElementById("warp-grid-overlay");
        let blendSide = "center";

        const updateBlend = () => {
            const pct = blendSlider ? Number(blendSlider.value) : 18;
            const g = gammaSlider ? (Number(gammaSlider.value) / 10).toFixed(1) : "2.2";
            if (blendVal) blendVal.textContent = `${pct}%`;
            if (gammaVal) gammaVal.textContent = g;
            if (blendL) blendL.style.width = blendSide === "left" ? "0%" : `${pct}%`;
            if (blendR) blendR.style.width = blendSide === "right" ? "0%" : `${pct}%`;
        };
        if (blendSlider) blendSlider.addEventListener("input", updateBlend);
        if (gammaSlider) gammaSlider.addEventListener("input", updateBlend);
        if (calibToggle && calibGrid) {
            calibToggle.addEventListener("change", () => { calibGrid.style.display = calibToggle.checked ? "block" : "none"; });
        }
        document.querySelectorAll("[data-blend-preset]").forEach((btn) => {
            btn.addEventListener("click", () => {
                blendSide = btn.getAttribute("data-blend-preset") || "center";
                document.querySelectorAll("[data-blend-preset]").forEach((b) => b.classList.toggle("active", b === btn));
                updateBlend();
            });
        });

        // AI Bilingual EN+ID Scripture Parser Demo
        const aiInput = document.getElementById("ai-phrase-input");
        const aiRef = document.getElementById("ai-ref-badge");
        const aiVerse = document.getElementById("ai-verse-text");
        const sampleVerses = {
            yohanes: { ref: "Yohanes 3:16", text: "\"Karena begitu besar kasih Allah akan dunia ini, sehingga Ia telah mengaruniakan Anak-Nya yang tunggal...\"" },
            john: { ref: "John 3:16", text: "\"For God so loved the world that he gave his one and only Son...\"" },
            mazmur: { ref: "Mazmur 23:1–4", text: "\"TUHAN adalah gembalaku, takkan kekurangan aku. Ia membaringkan aku di padang yang berumput hijau...\"" },
            romans: { ref: "Romans 8:28", text: "\"And we know that in all things God works for the good of those who love him...\"" }
        };
        const parseScriptureDemo = (text) => {
            const clean = (text || "").trim();
            const m = clean.match(/\b(yohanes|john|mazmur|psalm|romans|roma|matius|matthew|kejadian|genesis|korintus|corinthians)\s*(?:pasal|chapter)?\s*(\d{1,3})\s*(?::|ayat|verse)\s*(\d{1,3})(?:\s*(?:-|sampai|hingga|to)\s*(\d{1,3}))?/i);
            if (!aiRef || !aiVerse) return;
            if (!m) {
                aiRef.textContent = "No Citation Detected";
                aiVerse.textContent = "Ketik kutipan seperti 'Yohanes pasal 3 ayat 16' atau 'Romans chapter 8 verse 28'.";
                return;
            }
            const bookKey = m[1].toLowerCase();
            const range = m[4] ? `${m[3]}–${m[4]}` : m[3];
            const preset = sampleVerses[bookKey];
            aiRef.textContent = `${m[1][0].toUpperCase()}${m[1].slice(1)} ${m[2]}:${range}`;
            aiVerse.textContent = preset ? preset.text : `Referensi ${aiRef.textContent} terdeteksi lokal (<0.2 ms) — siap di-resolve dari $scripturesCache.`;
        };
        if (aiInput) aiInput.addEventListener("input", () => parseScriptureDemo(aiInput.value));
        document.querySelectorAll("[data-ai-sample]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const phrase = btn.getAttribute("data-ai-sample") || "";
                if (aiInput) aiInput.value = phrase;
                parseScriptureDemo(phrase);
            });
        });

        // Failover Simulator
        const normalBtn = document.getElementById("sim-normal-btn");
        const dropBtn = document.getElementById("sim-drop-btn");
        const pNode = document.getElementById("node-primary");
        const bNode = document.getElementById("node-backup");
        const pState = document.getElementById("node-primary-state");
        const bState = document.getElementById("node-backup-state");
        const arrow = document.getElementById("node-arrow");
        if (normalBtn && dropBtn) {
            normalBtn.addEventListener("click", () => {
                normalBtn.classList.add("active");
                dropBtn.classList.remove("active");
                if (pNode) { pNode.className = "node-card active"; }
                if (bNode) { bNode.className = "node-card"; }
                if (pState) pState.textContent = "ONLINE · TX";
                if (bState) bState.textContent = "ARMED · SYNCED";
                if (arrow) arrow.textContent = "⇄";
            });
            dropBtn.addEventListener("click", () => {
                dropBtn.classList.add("active");
                normalBtn.classList.remove("active");
                if (pNode) { pNode.className = "node-card offline"; }
                if (bNode) { bNode.className = "node-card active"; }
                if (pState) pState.textContent = "OFFLINE · LOST";
                if (bState) bState.textContent = "AUTO-TAKEOVER · LIVE";
                if (arrow) arrow.textContent = "✕ →";
            });
        }

        // RemoteShowPro Phone Mock
        const phoneFb = document.getElementById("phone-feedback");
        document.querySelectorAll("[data-phone-act]").forEach((btn) => {
            btn.addEventListener("click", () => {
                if (phoneFb) phoneFb.textContent = `✓ ${btn.getAttribute("data-phone-act")}`;
            });
        });
    }

    /* ---------------- Comparison Filters & Mobile Competitor Picker ---------------- */
    function initComparisonControls() {
        const filterBtns = document.querySelectorAll("[data-compare-filter]");
        const rows = document.querySelectorAll("#compare-table tbody tr");
        filterBtns.forEach((btn) => {
            btn.addEventListener("click", () => {
                const cat = btn.getAttribute("data-compare-filter");
                filterBtns.forEach((b) => b.classList.toggle("active", b === btn));
                rows.forEach((r) => { r.hidden = cat !== "all" && r.getAttribute("data-cat") !== cat; });
            });
        });

        const vsSelect = document.getElementById("mobile-competitor-select");
        const table = document.getElementById("compare-table");
        if (vsSelect && table) {
            vsSelect.addEventListener("change", () => {
                const val = vsSelect.value;
                table.classList.toggle("single-vs", val !== "all");
                table.querySelectorAll("[data-col]").forEach((cell) => {
                    cell.classList.toggle("vs-visible", cell.getAttribute("data-col") === val);
                });
            });
        }
    }

    /* ---------------- Highlights Carousel (Buttons + Dots + Touch Swipe) ---------------- */
    function initCarousel() {
        const slides = Array.from(document.querySelectorAll(".car-slide"));
        const dots = Array.from(document.querySelectorAll("[data-car-idx]"));
        const viewport = document.getElementById("highlights-carousel");
        if (!slides.length) return;

        let idx = 0;
        const show = (next) => {
            idx = (next + slides.length) % slides.length;
            slides.forEach((s, i) => s.classList.toggle("active", i === idx));
            dots.forEach((d, i) => d.classList.toggle("active", i === idx));
        };

        const prev = document.getElementById("car-prev");
        const next = document.getElementById("car-next");
        if (prev) prev.addEventListener("click", () => show(idx - 1));
        if (next) next.addEventListener("click", () => show(idx + 1));
        dots.forEach((d) => d.addEventListener("click", () => show(Number(d.getAttribute("data-car-idx")) || 0)));

        if (viewport) {
            let startX = 0;
            viewport.addEventListener("touchstart", (e) => { startX = e.touches[0].clientX; }, { passive: true });
            viewport.addEventListener("touchend", (e) => {
                const dx = e.changedTouches[0].clientX - startX;
                if (Math.abs(dx) > 40) show(dx < 0 ? idx + 1 : idx - 1);
            }, { passive: true });
        }
    }

    /* ---------------- Copy Gatekeeper + Scroll Reveal ---------------- */
    function initUtilities() {
        const copyBtn = document.getElementById("copy-gatekeeper-btn");
        const cmdEl = document.getElementById("gatekeeper-cmd");
        if (copyBtn && cmdEl) {
            copyBtn.addEventListener("click", async () => {
                try {
                    await navigator.clipboard.writeText(cmdEl.textContent.trim());
                    copyBtn.textContent = "Copied!";
                    setTimeout(() => { copyBtn.textContent = "Copy"; }, 1800);
                } catch (_err) {
                    copyBtn.textContent = "Select & Copy";
                }
            });
        }

        document.querySelectorAll("[data-select-os]").forEach((btn) => {
            btn.addEventListener("click", () => {
                state.selectedOS = btn.getAttribute("data-select-os") || "macos";
                updateDownloadUI();
            });
        });

        const revealEls = document.querySelectorAll(".reveal");
        if ("IntersectionObserver" in window) {
            const io = new IntersectionObserver((entries) => {
                entries.forEach((e) => {
                    if (e.isIntersecting) {
                        e.target.classList.add("in-view");
                        io.unobserve(e.target);
                    }
                });
            }, { threshold: 0.12 });
            revealEls.forEach((el) => io.observe(el));
        } else {
            revealEls.forEach((el) => el.classList.add("in-view"));
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        state.detectedOS = detectVisitorOS();
        state.selectedOS = state.detectedOS;
        updateDownloadUI();
        initNavigation();
        initHeroConsole();
        initSandbox();
        initComparisonControls();
        initCarousel();
        initUtilities();
        fetchGitHubRelease();
    });
})();
