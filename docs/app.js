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
        // View tabs
        const vtabs = document.querySelectorAll("[data-view]");
        vtabs.forEach((tab) => {
            tab.addEventListener("click", () => {
                const v = tab.getAttribute("data-view");
                vtabs.forEach((t) => {
                    const on = t === tab;
                    t.classList.toggle("active", on);
                    t.setAttribute("aria-selected", String(on));
                });
                ["workspace", "edge", "scripture"].forEach((id) => {
                    const el = document.getElementById(`view-${id}`);
                    if (el) el.hidden = id !== v;
                });
            });
        });

        // Workspace PVW / PGM
        const slides = [
            { name: "Chorus", text: "Kasih setia-Mu tak berkesudahan, setiap pagi selalu baru" },
            { name: "Yohanes 3:16", text: "Karena begitu besar kasih Allah akan dunia ini... (Yoh 3:16)" },
            { name: "Pengumuman", text: "Youth Service — Jumat 19:00 WIB di Auditorium Utama" },
            { name: "Penutup", text: "Tuhan Yesus memberkati. Sampai jumpa minggu depan." }
        ];
        let pvwIdx = 0;

        const pvwName = document.getElementById("pvw-name");
        const pvwText = document.getElementById("pvw-text");
        const pgmName = document.getElementById("pgm-name");
        const pgmText = document.getElementById("pgm-text");
        const pgmFade = document.getElementById("pgm-fade");
        const pgmFadeText = document.getElementById("pgm-fade-text");
        const tbar = document.getElementById("tbar-range");
        const tbarPct = document.getElementById("tbar-pct");
        const pgmLower = document.getElementById("pgm-lower");
        const pgmMsg = document.getElementById("pgm-msg");

        const setPvw = (idx) => {
            pvwIdx = idx;
            const s = slides[pvwIdx];
            if (pvwName) pvwName.textContent = s.name;
            if (pvwText) pvwText.textContent = s.text;
            if (pgmFadeText) pgmFadeText.textContent = s.text;
            document.querySelectorAll("[data-slide]").forEach((el) => {
                el.classList.toggle("active", Number(el.getAttribute("data-slide")) === idx);
            });
        };

        const takePgm = () => {
            const s = slides[pvwIdx];
            if (pgmName) pgmName.textContent = s.name;
            if (pgmText) pgmText.textContent = s.text;
            if (pgmFade) pgmFade.style.opacity = "0";
            if (tbar) tbar.value = "0";
            if (tbarPct) tbarPct.textContent = "0%";
        };

        document.querySelectorAll("[data-slide]").forEach((el) => {
            el.addEventListener("click", () => setPvw(Number(el.getAttribute("data-slide")) || 0));
        });

        document.querySelectorAll("[data-look]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const look = btn.getAttribute("data-look");
                document.querySelectorAll("[data-look]").forEach((b) => b.classList.toggle("active", b === btn));
                if (pgmLower) pgmLower.hidden = look !== "stream";
            });
        });

        const cutBtn = document.getElementById("btn-cut");
        if (cutBtn) cutBtn.addEventListener("click", takePgm);

        const autoBtn = document.getElementById("btn-auto");
        if (autoBtn) {
            autoBtn.addEventListener("click", () => {
                let pct = 0;
                const tick = () => {
                    pct += 10;
                    if (pct >= 100) { takePgm(); return; }
                    if (pgmFade) pgmFade.style.opacity = String(pct / 100);
                    if (tbar) tbar.value = String(pct);
                    if (tbarPct) tbarPct.textContent = `${pct}%`;
                    requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
            });
        }

        if (tbar) {
            tbar.addEventListener("input", () => {
                const v = Number(tbar.value) || 0;
                if (tbarPct) tbarPct.textContent = `${v}%`;
                if (pgmFade) pgmFade.style.opacity = String(v / 100);
                if (v >= 100) takePgm();
            });
        }

        const msgBtn = document.getElementById("btn-msg");
        if (msgBtn && pgmMsg) {
            msgBtn.addEventListener("click", () => {
                pgmMsg.hidden = !pgmMsg.hidden;
                msgBtn.classList.toggle("active", !pgmMsg.hidden);
            });
        }

        // Edge Blend inspector
        const ebW = document.getElementById("eb-width");
        const ebG = document.getElementById("eb-gamma");
        const ebWVal = document.getElementById("eb-width-val");
        const ebGVal = document.getElementById("eb-gamma-val");
        const ebL = document.getElementById("eb-left");
        const ebR = document.getElementById("eb-right");
        const ebGrid = document.getElementById("eb-grid");
        const ebGridCheck = document.getElementById("eb-grid-check");
        let ebMode = "center";

        const updateEdge = () => {
            const w = ebW ? Number(ebW.value) : 18;
            const g = ebG ? (Number(ebG.value) / 10).toFixed(1) : "2.2";
            if (ebWVal) ebWVal.textContent = `${w}%`;
            if (ebGVal) ebGVal.textContent = g;
            if (ebL) ebL.style.width = ebMode === "left" ? "0%" : `${w}%`;
            if (ebR) ebR.style.width = ebMode === "right" ? "0%" : `${w}%`;
        };
        if (ebW) ebW.addEventListener("input", updateEdge);
        if (ebG) ebG.addEventListener("input", updateEdge);
        if (ebGridCheck && ebGrid) ebGridCheck.addEventListener("change", () => { ebGrid.style.display = ebGridCheck.checked ? "block" : "none"; });
        document.querySelectorAll("[data-blend]").forEach((btn) => {
            btn.addEventListener("click", () => {
                ebMode = btn.getAttribute("data-blend") || "center";
                document.querySelectorAll("[data-blend]").forEach((b) => b.classList.toggle("active", b === btn));
                updateEdge();
            });
        });

        // Scripture offline parser demo
        const books = {
            kejadian: [1, "Kejadian"], genesis: [1, "Genesis"],
            mazmur: [19, "Mazmur", "\"TUHAN adalah gembalaku, takkan kekurangan aku. Ia membaringkan aku di padang yang berumput hijau...\""],
            psalm: [19, "Psalm"], matius: [40, "Matius"], matthew: [40, "Matthew"],
            yohanes: [43, "Yohanes", "\"Karena begitu besar kasih Allah akan dunia ini, sehingga Ia telah mengaruniakan Anak-Nya yang tunggal...\""],
            john: [43, "John", "\"For God so loved the world that he gave his one and only Son...\""],
            roma: [45, "Roma"], romans: [45, "Romans", "\"And we know that in all things God works for the good of those who love him...\""],
            korintus: [46, "Korintus"], corinthians: [46, "Corinthians"]
        };
        const scInput = document.getElementById("sc-input");
        const scRef = document.getElementById("sc-ref");
        const scMeta = document.getElementById("sc-meta");
        const scText = document.getElementById("sc-text");

        const parseSc = (val) => {
            const m = (val || "").match(/\b(kejadian|genesis|mazmur|psalm|matius|matthew|yohanes|john|roma|romans|korintus|corinthians)\s*(?:pasal|chapter)?\s*(\d{1,3})\s*(?::|ayat|verse)\s*(\d{1,3})(?:\s*(?:-|sampai|hingga|to)\s*(\d{1,3}))?/i);
            if (!scRef || !scMeta || !scText) return;
            if (!m) {
                scRef.textContent = "Belum ada kutipan terdeteksi";
                scMeta.textContent = "Offline parser siap";
                scText.textContent = "Coba ketik: Yohanes pasal 3 ayat 16, Kejadian 1:1, atau Romans chapter 8 verse 28.";
                return;
            }
            const info = books[m[1].toLowerCase()] || [0, m[1]];
            const range = m[4] ? `${m[3]}–${m[4]}` : m[3];
            scRef.textContent = `${info[1]} ${m[2]}:${range}`;
            scMeta.textContent = `Kitab #${info[0]} · 0.14 ms · Offline`;
            scText.textContent = info[2] || `Referensi ${scRef.textContent} terdeteksi secara lokal dan siap dicocokkan ke database Alkitab FreeShowPro.`;
        };
        if (scInput) scInput.addEventListener("input", () => parseSc(scInput.value));
        document.querySelectorAll("[data-sc-sample]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const phrase = btn.getAttribute("data-sc-sample") || "";
                if (scInput) scInput.value = phrase;
                parseSc(phrase);
            });
        });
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
