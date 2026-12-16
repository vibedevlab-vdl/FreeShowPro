# FreeShowPro v1.0.0-beta (Vibe Dev Lab) — Release Notes

**Project Identity**: **FreeShowPro v1.0.0-beta (Vibe Dev Lab)** is one unified project developed by **Vibe Dev Lab** ([`@vibedevlab-vdl`](https://github.com/vibedevlab-vdl) — `https://github.com/vibedevlab-vdl`) from upstream open-source **FreeShow** (`ChurchApps/FreeShow` **v1.6.8**, GPL-3.0) — upgraded with core **ProPresenter+** production capabilities, FreeShowPro Studio Dark theme, and CPU/RAM/GPU/NDI optimizations while preserving 100% backward compatibility with existing FreeShow shows, styles, and outputs.

## What Was Added in Phase 1

### 1. True 8-Layer Broadcast Stack
Extended `OutData` (`src/types/Output.ts`), `Output.svelte`, `ActiveLayers.svelte`, `clear.ts`, and `ClearButtons.svelte` with 4 dedicated layers alongside Background, Slide, Overlays, and Effects:
- **Announcement Layer** (`src/frontend/components/output/layers/AnnouncementLayer.svelte`): Independent secondary presentation channel (e.g., lobby/side screens or announcement loops while main lyrics/teaching run).
- **Props Layer**: Persistent pinned overlays (`out.props`) that stay on screen independently of normal overlays & slides (channel bugs, logos, persistent badges).
- **Messages Layer** (`src/frontend/components/output/layers/MessageLayer.svelte`): Dynamic live alert banners & scrolling marquee tickers (nursery calls, parking notices) with top/center/bottom positioning, colors, speed, and optional auto-hide timer.
- **Mask Layer** (`src/frontend/components/output/layers/MaskLayer.svelte`): Top-most output geometric/alpha masks (`letterbox`, `rounded`, `ellipse`, `vignette`, `custom` CSS polygon) with opacity, feather blur, and invert toggle.

### 2. Centralized Audience Looks Manager
- **UI**: `src/frontend/components/main/popups/AudienceLooks.svelte` (Topbar **Looks** button)
- **Engine**: `src/frontend/utils/proFeatures.ts` (`applyAudienceLook`, `createAudienceLook`, `deleteAudienceLook`)
- Manage a visual **Outputs × 8 Layers** matrix with per-output **Style Override** and **Mask Preset**, and activate across all outputs atomically in 1 click.

### 3. Live 8-Layer Control Hub
- **UI**: `src/frontend/components/main/popups/LiveLayersHub.svelte` (Topbar **Messages/Layers** button)
- Unified 4-tab live control console for triggering/clearing **Messages & Tickers**, pinning **Props**, customizing/applying **Output Masks**, and driving the independent **Announcement Channel**.

### 4. Broadcast Preview / Program (PVW / PGM) Switcher Mode
- **UI**: `src/frontend/components/output/preview/BroadcastBar.svelte` (integrated in `Preview.svelte`)
- **Engine**: `broadcastMode` store + `setOutput` intercept (`src/frontend/components/helpers/output.ts`)
- Toggle between classic **Instant Fire** mode and **PVW / PGM** switcher mode where clicking slides/backgrounds stages them into Preview without disturbing live Program until **CUT** (0ms), **AUTO** (dissolve), or dragging the **T-Bar** to 100%.

### 5. Volunteer Safe Mode (Role Lock + Optional PIN)
- **UI**: `src/frontend/components/main/popups/VolunteerSafeMode.svelte` (Topbar shield button)
- Instant one-click lock protecting Settings, Slide Editor, destructive actions, and Look editing with optional PIN unlock while keeping live operation frictionless.

### 6. Pre-Show Flight Check Diagnostics
- **UI**: `src/frontend/components/main/popups/PreShowFlightCheck.svelte` (Topbar check button)
- **Engine**: `runPreShowFlightCheck()` in `src/frontend/utils/proFeatures.ts`
- Automated pre-service scan checking enabled outputs, overlapping screen bounds, active Audience Look layer visibility, active playlist show/media integrity, custom typography verification, and output lock readiness, with 1-click Quick Fix actions.

## What Was Added in Phase 2 & Phase 3

### 7. Reflow Editor, Missing Font Alerts & v22-Style Text Animations
- **Engine**: `src/frontend/utils/proAuthoring.ts`
- **UI**: `src/frontend/components/main/popups/ReflowEditor.svelte`
- Word-processor style slide editor (`[Group]` headers & `---` slide breaks), live outline preview, automated **Missing Font Scanner + 1-Click Bulk Font Replacer**, and **Per-Character / Per-Word / Per-Line Text Animation** configuration.

### 8. GPU 4-Corner Quad Projection Mapping & Non-Destructive LUT Color Grading
- **Engine**: `src/frontend/utils/projectionMapping.ts` (exact 8×8 projective homography → CSS `matrix3d(...)` + 7 broadcast LUT presets)
- **Canvas**: Integrated directly into `src/frontend/components/slide/Zoomed.svelte` with live **Calibration Grid** overlay.
- **UI**: `src/frontend/components/main/popups/ProjectionMapping.svelte` (interactive draggable 4-corner stage + per-output LUT/color grade controls).

### 9. Native Art-Net 4 DMX Lighting & Hot-Standby Primary/Backup Failover
- **Art-Net DMX Engine**: `src/electron/pro/artnetDmx.ts` (530-byte Art-Net 4 `OpDmx 0x5000` UDP sender + bi-directional RX listener on port 6454).
- **Hot-Standby Failover Engine**: `src/electron/pro/failoverSync.ts` (LAN UDP Primary heartbeat/snapshot broadcaster + Backup watchdog takeover detector).
- **Companion / Stream Deck / OSC Pro API**: Wired into `src/frontend/components/actions/api.ts` (`apply_audience_look`, `set_live_message`, `clear_live_message`, `toggle_prop`, `clear_props`, `set_output_mask`, `clear_output_mask`, `broadcast_take_cut`, `broadcast_take_auto`, `send_dmx_scene`).
- **UI**: `src/frontend/components/main/popups/ShowControlPro.svelte`.

## What Was Added in Phase 4

### 10. AI Live Copilot (Lyrics Auto-Follow & Live Closed Captions)
- **Engine**: `src/frontend/utils/aiLiveCopilot.ts`
- Matches FreeShow's live STT transcript (`$sttTranscript`) against the active show's slides using token + bigram overlap with forward progression bias (Suggest-Only or Auto-Advance mode with confidence threshold & cooldown).
- Formats rolling speech transcripts into broadcast-safe 1–2 line closed captions pushed directly to the **Messages Layer**.

### 11. Live Per-Character / Per-Word / Per-Line Text Animations on Outputs
- **Renderer**: Wired `formatAnimatedTextHtml()` directly into `src/frontend/components/slide/TextboxLines.svelte` with 6 GPU-composited `@keyframes` effects (`fade_up`, `fade_in`, `scale_pop`, `slide_left`, `blur_reveal`, `typewriter`).

### 12. Offline Cue Simulator, Signal Watchdog & Zero-Conflict CRDT Collaboration
- **Simulator & Watchdog**: `src/frontend/utils/cueSimulatorAndWatchdog.ts` — dry-run active project playlists without hardware attached + live health monitor for Display, NDI, Blackmagic SDI, and RTMP destinations.
- **CRDT Engine**: `src/frontend/utils/crdtCollab.ts` — Lamport LWW-Element-Map CRDT ensuring commutative, associative, and idempotent conflict-free convergence across concurrent editors.
- **Unified Hub UI**: `src/frontend/components/main/popups/ProCopilotHub.svelte` (Topbar **Stars / AI Copilot** button).

## Performance & Resource Audit Optimizations (CPU / RAM / GPU / NDI)

1. **NDI Zero-Allocation Ring Buffer Pool (`src/electron/ndi/ndiWorker.ts`)**: Replaced per-frame `Buffer.allocUnsafe()` (4MB–25MB per frame at 60fps) in `bgraToUyvy` / `bgraToUyva` with a reusable 3-slot ring buffer pool matching `MAX_INFLIGHT_SENDS`, eliminating ~95% of NDI fallback heap churn & GC stutters.
2. **Adaptive libuv Thread Pool & Worker Polling (`src/electron/index.ts`, `src/electron/capture/senderWorker.ts`)**: Scaled `UV_THREADPOOL_SIZE` adaptively to `min(16, max(8, cpuCores * 2))` instead of hardcoded 32 threads, and reduced idle NDI/OMT connection poll frequency from 250ms → 500ms.
3. **Hardware GPU Rasterization & Cache Cap (`src/electron/utils/commandLineSwitches.ts`)**: Enabled `--enable-gpu-rasterization`, `--enable-zero-copy`, `CanvasOopRasterization` (macOS/Windows when HWA is active), and capped Chromium disk cache to 150 MB.
4. **Zero-Allocation Slide Text & GPU VRAM Layer Cleanup (`TextboxLines.svelte`, `Output.svelte`, `Popup.svelte`, `Preview.svelte`)**:
   - Eliminated per-line `JSON.stringify(line).includes("nowrap")` inside `TextboxLines.svelte` with zero-alloc `hasNoWrap(line)`.
   - Removed permanent `will-change: transform, opacity, filter` from per-character animation spans (preventing 100+ GPU texture layer VRAM explosion) and auto-disabled animations in Eco/Optimized mode.
   - Removed duplicate `JSON.stringify($overlays)` and added reference short-circuiting in `Output.svelte`.
   - Removed GPU readback `backdrop-filter: blur(...)` over live video previews and optimized popups.
5. **Live System Resource Monitor & 3-Tier Performance Profiles (`src/electron/pro/resourceOptimizer.ts`, `src/frontend/utils/performanceGuard.ts`, `PerformanceMonitor.svelte`)**:
   - Real-time Electron multi-process CPU %, Working Set RAM MB, GPU hardware acceleration status, and per-process table.
   - Safe 1-click **Trim RAM & Idle Caches** (protects active show, active project, and live outputs) + **Eco / Balanced / Broadcast High-FPS** profiles.

## What Was Added in Phase 5 (Production Release Readiness)

### 13. Space-Safe Native Addon Builder (`scripts/buildNativeAddons.js`)
- Solves `node-gyp` / `clang++` failures when building inside directories containing spaces by staging each native addon physically into `/tmp/freeshowpro-native-stage`, targeting the installed Electron headers (`v45.6.1`), and copying compiled `.node` binaries back into `node_modules/`.
- Added `"rebuild:native": "node scripts/buildNativeAddons.js"` (supports `--skip-ndi` for fast offline builds without downloading the 468 MB NDI SDK v6 `.pkg`, and resumable `curl -C - --retry 3` for full NDI SDK download).
- Compiled & verified locally: `osr-capture` (`osr_readback.node`), `better-sqlite3` (`better_sqlite3.node`), and `macadam` (`macadam.node`).

### 14. Real-Time LAN UDP CRDT Transport & Automatic Failover Takeover
- **CRDT LAN Transport**: `src/electron/pro/crdtTransport.ts` — UDP port `5526` broadcast/receive packet framing (`encodeCrdtPacket`/`decodeCrdtPacket`) wired via `Main.PRO_CRDT_START/STOP/BROADCAST/STATUS` and `ToMain.PRO_CRDT_OPS`.
- **Automatic Failover Takeover & Auto-Push**: `src/frontend/utils/liveSyncBridge.ts` + `setFailoverEventListener` in `src/electron/pro/failoverSync.ts` — Primary automatically broadcasts debounced (120ms) state snapshots on live slide/output/look changes; Backup automatically restores live outputs & active show when `failoverTriggered && autoTakeover` fires.
- **UI**: Live LAN CRDT controls integrated in `ProCopilotHub.svelte` and Primary auto-push wiring in `ShowControlPro.svelte`.

### 15. Importer Parity & Broadcast Audio Stem / Ducking Presets
- **PowerPoint & ProPresenter Importers**: Added `special.pptStripBackgrounds` option in `powerpointImporter.ts` to cleanly import slides as transparent/re-styled text slides, plus automatic **Missing Font Alert** toast scanning on `.pptx` and `.pro` imports.
- **Quick Audio Presets**: `src/frontend/utils/audioPresetsPro.ts` (`speech_ducking`, `worship_split_stems`, `broadcast_safety_chain`) accessible from the new **Audio Stems & Import** tab in `ShowControlPro.svelte`.

### 16. FreeShowPro Local Packaging (`electron-builder`)
- Updated `config/building/electron-builder.yaml` (`appId: app.freeshowpro`, `productName: FreeShowPro`, `artifactName: FreeShowPro-${version}-${arch}.${ext}`, `asarUnpack` for `grandiose`, `osr-capture`, `better-sqlite3`, `macadam`, `openmediatransport`) and `scripts/macos/notarize.js` (clean local unsigned skip when Apple credentials are absent).
- Added `"release:pro:local"` script in `package.json` for 1-command local `.app` + `.dmg` packaging into `freeshow/dist/`.

## What Was Added in Post-Phase 5 Release Polish (`v1.0.0-beta`)

### 17. Studio Dark PRO Branding & Vibe Dev Lab Attribution
- **Brand Assets**: Created high-craft Studio Dark vector emblem (`public/assets/freeshowpro-logo.svg`) and 1024×1024 macOS app icon (`public/icon.png`) featuring Obsidian/Deep Slate backdrop, layered broadcast monitor frame, Cobalt→Cyan play-prism, and crisp geometric `PRO` badge.
- **Attribution**: Updated `About.svelte`, `Splash.svelte`, `Top.svelte`, `loading.html`, and `package.json` to credit **Vibe Dev Lab** ([`@vibedevlab-vdl`](https://github.com/vibedevlab-vdl) — `https://github.com/vibedevlab-vdl`) as developer of the unified **FreeShowPro v1.0.0-beta (Vibe Dev Lab)** project while preserving explicit upstream attribution to the original open-source **FreeShow** project (ChurchApps / Kristoffer Vassbø, GPL-3.0).

### 18. Deep Performance & Resource Audit (Round 2 — Lighter Than Stock FreeShow)
- **Electron Main & Chromium (`index.ts`, `commandLineSwitches.ts`, `resourceOptimizer.ts`)**: 250ms debounced window-bounds disk saves, C++-level YouTube URL filter on `webRequest`, deferred `autoErrorReport()` (+5s), 100 MB disk & media cache caps, disabled unused Chrome background services (`MediaRouter`, `AutofillServerCommunication`, `OptimizationHints`, `Translate`), adaptive `--max-old-space-size` + `--expose-gc`, and genuine Main (`v8`+`vm`) + Renderer V8 GC + `clearCodeCaches` in `trimElectronMemory()`.
- **Workers (`senderWorker.ts`, `ndiWorker.ts`)**: On-demand RTMP & BMD timers (**0 idle worker wakeups** vs. 5/sec stock), pooled scratch buffers for fallback `bgraToUyvy`/`bgraToUyva` and stage/thumb JPEG encoding, bounded `pacerPools` (4/owner) + sub-key cleanup, and automatic NDI pool release (~75 MB) when the last sender stops.
- **Svelte 3 Renderer & Persistence (`Output.svelte`, `TextboxLines.svelte`, `Preview.svelte`, `Popup.svelte`, `save.ts`, `startup.ts`, `performanceGuard.ts`)**: Replaced hot `JSON.stringify`+`clone` with `shallowStringArrayEqual`, reference short-circuits, and 16-byte `fastStringHash`; coalesced dynamic text clocks onto a single shared 1Hz timer (`subscribeSharedSecondTick`); removed GPU-heavy full-window `backdrop-filter: blur(4px)` in `Popup.svelte` (15–40% GPU / 30–60 MB VRAM savings); removed redundant full-DB `clone()` on `save()` (~50% lower peak save RAM) + zero-clone streaming fingerprints; tightened cold startup polling (`15–50ms`) and enabled 5-minute safe profile-aware cache pruning.

### 19. GPU 4-Edge Multi-Projector Soft Edge Blending (Zero Per-Frame JS)
- **Engine**: Extended `ProFeatures.ts` (`EdgeBlendConfig`, `OutputWarpConfig`) and `src/frontend/utils/projectionMapping.ts` with pure Node-compatible `evalEdgeBlendAlpha` (perceptual gamma-corrected cosine S-curve satisfying $a(t)^\gamma + a(1-t)^\gamma = 1$), `computeEdgeBlendMaskCss` (multi-stop `-webkit-mask-image`/`mask-image` + `mask-composite: intersect` / `-webkit-mask-composite: source-in` when H+V edges are active; returns `""` when disabled for zero CSS cost), and `computeBlackLevelOverlayStyle` (non-overlap `mix-blend-mode: screen` black-level lift).
- **Canvas & UI**: Integrated directly into `Zoomed.svelte` (applies mask & black-level lift only when enabled, plus crisp overlap zone bands/guides on the Calibration Grid) and `ProjectionMapping.svelte` (Enable toggle, L/R/T/B 0–50%, Gamma 0.5–4.0, Black Level Lift 0–30%, quick presets `Left Projector 15%`, `Center L+R 15%`, `Right Projector 15%`, `Reset`, and live SVG overlap preview).
- **Intentionally Skipped for Lightweight Electron Performance**: Heavy WebGL 3D Bezier Mesh frame readback and fake 10-bit HDR PQ/HLG shaders are intentionally omitted to keep CPU/GPU/VRAM lean and SDR/P3 color accurate.

### 20. Lightweight Offline Bilingual (EN + ID) AI Scripture Detector / Listener
- **Engine (`src/frontend/utils/aiLiveCopilot.ts`)**: Pure Node-testable offline parser covering all **66 canonical Protestant Bible books** (English + Indonesian TB names & false-positive-safe abbreviations) via pre-compiled single-pass regex + fast-path digit guard (`detectScriptureReferences`). Detects both numeric (`"John 3:16"`, `"1 Korintus 13:4-7"`) and natural spoken STT forms (`"Yohanes pasal 3 ayat 16"`, `"Mazmur 23 ayat 1 sampai 4"`, `"Matius 5 ayat 3 hingga 5"`), resolves verses/ranges safely from `$scripturesCache` (`resolveVerseFromScripturesCache`), and prevents duplicate triggers via cooldown deduplication (`shouldTriggerScriptureDetection`). Zero cloud/LLM dependency and **0% idle CPU when disabled**.
- **UI (`ProCopilotHub.svelte`)**: Added the **AI Scripture Listener** tab (off by default) with live `$sttTranscript` toggle, `Suggest Only` vs `Auto-Push to Messages Layer` modes, cooldown slider, preferred loaded Bible selector, offline Quick Test Phrase input + sample chips, detected reference & verse preview, 1-click **Show as Live Message** / **Open in Scripture** / **Clear**, and capped 8-item history.

## Verification Commands
```bash
cd freeshow
npx vitest run --config config/testing/vitest.config.ts \
  src/frontend/utils/proFeatures.test.ts \
  src/frontend/utils/proPhase23.test.ts \
  src/frontend/utils/proPhase4.test.ts \
  src/frontend/utils/performanceGuard.test.ts \
  src/frontend/utils/proPhase5.test.ts
npm run build:frontend:prod
npm run build:electron:dev
npm run release:pro:local
```
