/* ==========================================================================
   FreeShowPro Web Demo Shim (window.api Electron IPC Emulator)
   Runs the ACTUAL FreeShowPro Svelte 3 production bundle inside a browser!
   ========================================================================== */
(function () {
    "use strict";

    // Intercept Electron-only Sentry IPC & external GA pings cleanly in static web demo
    const origFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
        const url = typeof input === "string" ? input : (input && input.url) || "";
        if (url.startsWith("sentry-ipc://") || url.includes("google-analytics.com/mp/collect")) {
            return Promise.resolve(new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } }));
        }
        return origFetch(input, init);
    };

    const listeners = {}; // channel -> Array<{ id, fn }>

    function emit(channel, msg, targetListenerId) {
        const list = listeners[channel];
        if (!list || !list.length) return;
        for (const item of [...list]) {
            if (targetListenerId && item.id !== targetListenerId) continue;
            try {
                item.fn(msg, item.id);
            } catch (e) {
                console.warn("[FreeShowPro Demo] listener error:", channel, e);
            }
        }
    }

    const DEMO_SHOWS_DATA = {
        demo_worship: {
            name: "Besar Setia-Mu",
            category: "song",
            settings: { activeLayout: "default", template: null },
            timestamps: { created: 1734300000000, modified: 1734300000000, used: 1734300000000 },
            meta: { title: "Besar Setia-Mu", author: "Worship Team" },
            slides: {
                s1: {
                    group: "Verse 1",
                    color: "#2563EB",
                    settings: {},
                    notes: "Soft pad + acoustic intro",
                    items: [{
                        type: "text",
                        style: "top:180px;left:120px;height:720px;width:1680px;",
                        lines: [
                            { align: "", text: [{ value: "Sungguh besar setia-Mu Tuhan", style: "font-size: 92px;font-weight: 700;" }] },
                            { align: "", text: [{ value: "Nyata di sepanjang hidupku", style: "font-size: 92px;font-weight: 700;" }] }
                        ]
                    }]
                },
                s2: {
                    group: "Chorus",
                    color: "#0284C7",
                    settings: {},
                    notes: "Full band enters",
                    items: [{
                        type: "text",
                        style: "top:180px;left:120px;height:720px;width:1680px;",
                        lines: [
                            { align: "", text: [{ value: "Kasih setia-Mu tak berkesudahan", style: "font-size: 92px;font-weight: 700;" }] },
                            { align: "", text: [{ value: "Setiap pagi selalu baru", style: "font-size: 92px;font-weight: 700;" }] }
                        ]
                    }]
                },
                s3: {
                    group: "Bridge",
                    color: "#4F46E5",
                    settings: {},
                    notes: "Build dynamics",
                    items: [{
                        type: "text",
                        style: "top:180px;left:120px;height:720px;width:1680px;",
                        lines: [
                            { align: "", text: [{ value: "Ku menyembah-Mu, ku memuji-Mu", style: "font-size: 92px;font-weight: 700;" }] },
                            { align: "", text: [{ value: "Kaulah Tuhan yang setia selamanya", style: "font-size: 92px;font-weight: 700;" }] }
                        ]
                    }]
                }
            },
            layouts: {
                default: {
                    name: "Default",
                    notes: "",
                    slides: [{ id: "s1" }, { id: "s2" }, { id: "s3" }]
                }
            },
            media: {}
        },
        demo_scripture: {
            name: "Yohanes 3:16",
            category: "scripture",
            settings: { activeLayout: "default", template: null },
            timestamps: { created: 1734300000000, modified: 1734300000000, used: 1734300000000 },
            meta: { title: "Yohanes 3:16" },
            slides: {
                v1: {
                    group: "Yohanes 3:16",
                    color: "#0F766E",
                    settings: {},
                    notes: "",
                    items: [{
                        type: "text",
                        style: "top:160px;left:120px;height:760px;width:1680px;",
                        lines: [
                            { align: "", text: [{ value: "Karena begitu besar kasih Allah akan dunia ini,", style: "font-size: 80px;font-weight: 600;" }] },
                            { align: "", text: [{ value: "sehingga Ia telah mengaruniakan Anak-Nya yang tunggal.", style: "font-size: 80px;font-weight: 600;" }] },
                            { align: "", text: [{ value: "— Yohanes 3:16 (TB)", style: "font-size: 52px;color: #93C5FD;" }] }
                        ]
                    }]
                }
            },
            layouts: {
                default: {
                    name: "Default",
                    notes: "",
                    slides: [{ id: "v1" }]
                }
            },
            media: {}
        }
    };

    const DEMO_SYNCED = {
        outputs: {
            default: {
                enabled: true,
                name: "FOH Main LED",
                color: "#3B82F6",
                bounds: { x: 0, y: 0, width: 1920, height: 1080 },
                screen: null,
                style: "default",
                show: {},
                out: { slide: { id: "demo_worship", layout: "default", index: 0 } }
            }
        },
        styles: {
            default: {
                name: "Default",
                background: "#0B0E14",
                layers: ["background", "slide", "overlays", "effects", "announcement", "props", "message", "mask"]
            }
        },
        categories: {
            song: { name: "Songs", icon: "song", default: true },
            scripture: { name: "Scripture", icon: "scripture", default: true }
        },
        overlayCategories: {},
        templateCategories: {},
        groups: {
            verse: { name: "verse", default: true, color: "#2563EB" },
            chorus: { name: "chorus", default: true, color: "#0284C7" },
            bridge: { name: "bridge", default: true, color: "#4F46E5" }
        }
    };

    const DEMO_SETTINGS = {
        loaded: true,
        language: "en",
        theme: "default",
        openedFolders: ["f1"],
        activeProject: "p1",
        special: { autoBackup: "never", hideCursor: false },
        broadcastMode: { enabled: true, transitionMs: 600 },
        audienceLooks: {
            worship: {
                id: "worship",
                name: "Worship Full",
                color: "#3B82F6",
                outputs: {
                    default: { enabledLayers: ["background", "slide", "overlays", "effects", "props", "message", "mask"] }
                }
            },
            stream: {
                id: "stream",
                name: "Livestream Lower-3rd",
                color: "#38BDF8",
                outputs: {
                    default: { enabledLayers: ["slide", "props", "message"] }
                }
            }
        },
        activeAudienceLook: "worship"
    };

    const DEMO_PROJECTS = {
        folders: { f1: { name: "Ibadah Minggu", parent: "/" } },
        projects: {
            p1: {
                name: "Ibadah Raya (Live Demo)",
                created: 1734300000000,
                parent: "f1",
                shows: [{ id: "demo_worship" }, { id: "demo_scripture" }]
            }
        },
        projectTemplates: {}
    };

    const DEMO_SHOWS_INDEX = {
        demo_worship: { name: "Besar Setia-Mu", category: "song", timestamps: { created: 1734300000000, modified: 1734300000000 } },
        demo_scripture: { name: "Yohanes 3:16", category: "scripture", timestamps: { created: 1734300000000, modified: 1734300000000 } }
    };

    function handleMain(msg) {
        const ch = msg.channel;
        const lid = msg.id;
        const reply = (data) => {
            setTimeout(() => emit("MAIN", { channel: ch, data }, lid), 0);
        };

        switch (ch) {
            case "VERSION": return reply("1.0.0-beta");
            case "IS_DEV": return reply(false);
            case "GET_OS": return reply({ platform: "darwin", name: "FreeShowPro Web Demo", arch: "arm64" });
            case "GET_CACHE_PATH": return reply("/demo/cache");
            case "DEVICE_ID": return reply("freeshowpro-web-demo");
            case "MAXIMIZED": return reply(false);
            case "DATA_PATH": return reply("/Documents/FreeShowPro");
            case "PROVIDER_CONNECTIONS": return reply({});
            case "GET_DISPLAYS": return reply([{ id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, size: { width: 1920, height: 1080 }, scaleFactor: 1 }]);
            case "SYNCED_SETTINGS": return reply(DEMO_SYNCED);
            case "SETTINGS": return reply(DEMO_SETTINGS);
            case "PROJECTS": return reply(DEMO_PROJECTS);
            case "SHOWS": return reply(DEMO_SHOWS_INDEX);
            case "SHOW": {
                const showId = msg.data && msg.data.id;
                const found = DEMO_SHOWS_DATA[showId];
                if (found) return reply({ id: showId, content: [showId, JSON.parse(JSON.stringify(found))] });
                return reply({ id: showId, error: "not_found" });
            }
            case "STAGE": return reply({});
            case "OVERLAYS": return reply({
                ov1: {
                    name: "Lower Third — Live",
                    color: "#3B82F6",
                    category: null,
                    items: [{ type: "text", style: "bottom:60px;left:80px;width:900px;height:140px;background-color:rgba(15,23,42,0.88);padding:20px;", lines: [{ align: "", text: [{ value: "Ibadah Minggu Raya · FreeShowPro", style: "font-size:44px;font-weight:700;" }] }] }]
                }
            });
            case "TEMPLATES": return reply({});
            case "EVENTS": return reply({});
            case "MEDIA": return reply({});
            case "THEMES": return reply({});
            case "DRIVE_API_KEY": return reply({});
            case "HISTORY": return reply({});
            case "CACHE": return reply({});
            case "USAGE": return reply({});
            case "GET_SYSTEM_FONTS": return reply([]);
            case "CHECK_RAM_USAGE": return reply({ total: 16384, free: 9200, performanceMode: false });
            case "PRO_RESOURCE_METRICS": return reply({
                totalCpuPercent: 2.1,
                totalMemoryMB: 412,
                gpuHardwareAccelerated: true,
                processes: [
                    { type: "Browser (Main)", pid: 101, cpuPercent: 0.4, memoryMB: 148 },
                    { type: "Renderer (Studio UI)", pid: 102, cpuPercent: 1.1, memoryMB: 176 },
                    { type: "GPU Process (Metal)", pid: 103, cpuPercent: 0.6, memoryMB: 88 }
                ]
            });
            case "PRO_TRIM_MEMORY": return reply({ freedMB: 42, ok: true });
            case "SAVE": return setTimeout(() => emit("MAIN", { channel: "SAVE2", data: { closeWhenFinished: false } }), 50);
            default:
                if (lid) reply(undefined);
        }
    }

    window.api = {
        send: function (channel, msg) {
            if (channel === "STARTUP" && msg && msg.channel === "READY") {
                setTimeout(() => emit("STARTUP", { channel: "TYPE", data: "main" }), 10);
                return;
            }
            if (channel === "MAIN" && msg) {
                handleMain(msg);
                return;
            }
        },
        receive: function (channel, fn, id) {
            if (!listeners[channel]) listeners[channel] = [];
            listeners[channel].push({ id: id || "", fn });
        },
        removeListener: function (channel, id) {
            if (!listeners[channel]) return;
            listeners[channel] = listeners[channel].filter((item) => item.id !== id);
        },
        getListeners: function () {
            return Object.keys(listeners);
        }
    };
})();
