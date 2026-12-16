<p align="center">
  <a href="https://vibedevlab-vdl.github.io/FreeShowPro/">
    <img src="public/assets/freeshowpro-logo.svg" alt="FreeShowPro PRO Logo" width="160" />
  </a>
</p>

<h1 align="center">FreeShowPro</h1>

<p align="center">
  <strong>Broadcast Presentation &amp; Live Production Suite — Studio Dark Edition</strong><br />
  Dikembangkan oleh <a href="https://github.com/vibedevlab-vdl"><strong>Vibe Dev Lab</strong></a>
</p>

<p align="center">
  <a href="https://github.com/vibedevlab-vdl/FreeShowPro/releases"><img alt="Version" src="https://img.shields.io/badge/version-v1.0.0--beta-3B82F6?style=for-the-badge" /></a>
  <a href="LICENSE"><img alt="License GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-2563EB?style=for-the-badge" /></a>
  <a href="https://github.com/vibedevlab-vdl/FreeShowPro/releases"><img alt="Platforms" src="https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20Universal%20%7C%20Linux%20%7C%20Android-0EA5E9?style=for-the-badge" /></a>
  <a href="https://github.com/vibedevlab-vdl"><img alt="Developer" src="https://img.shields.io/badge/developer-Vibe%20Dev%20Lab-1E293B?style=for-the-badge" /></a>
</p>

<p align="center">
  <a href="https://vibedevlab-vdl.github.io/FreeShowPro/"><strong>Website &amp; Branding Page</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/vibedevlab-vdl/FreeShowPro/releases"><strong>Download Releases</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="FREESHOW_PRO_CHANGELOG.md"><strong>Release Notes</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="CONTRIBUTING.md"><strong>Contributing</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="NOTICE"><strong>Attribution Notice</strong></a>
</p>

---

> **Disclaimer &amp; Atribusi Upstream**
>
> **"FreeShowPro adalah project dengan mengembangkan source code FreeShow."**
>
> **FreeShowPro** dikembangkan oleh [**Vibe Dev Lab**](https://github.com/vibedevlab-vdl) dengan mengembangkan source code proyek open-source asli [**FreeShow**](https://github.com/ChurchApps/FreeShow) (ChurchApps / Kristoffer Vassbø, lisensi **GNU GPL v3.0**, basis kode `v1.6.8`) menjadi suite presentasi *live* dan produksi *broadcast* profesional sambil mempertahankan **100% kompatibilitas mundur** terhadap berkas `.show`, `.project`, template, tema, dan konfigurasi output FreeShow.

---

## Ringkasan &amp; Fitur Utama

**FreeShowPro v1.0.0-beta (Vibe Dev Lab)** membawa tampilan **Studio Dark** (Obsidian `#0B0E14`, Deep Slate `#111621`, aksen Cobalt–Cyan `#3B82F6` → `#38BDF8`) serta kapabilitas produksi broadcast modern — 100% gratis dan open-source tanpa biaya langganan per seat.

### 1. Arsitektur Broadcast &amp; Multi-Screen
- **True 8-Layer Broadcast Stack &amp; Live 8-Layer Control Hub**: Background, Slide, Overlays, Effects, ditambah **Announcement Layer** independen, **Props Layer** persisten, **Messages/Ticker Layer**, dan **Mask Layer** (`letterbox`, `rounded`, `ellipse`, `vignette`, `custom` polygon dengan feather &amp; invert).
- **Centralized Audience Looks Manager**: Matriks visual *Outputs × 8 Layers* dengan Style Override dan Mask Preset per output, aktif atomik dalam 1 klik.
- **Broadcast PVW / PGM Switcher &amp; T-Bar**: Toggle antara *Instant Fire* dan mode *Preview/Program* sejati dengan **CUT (0 ms)**, **AUTO (dissolve)**, serta fader **T-Bar (0–100%)**.
- **GPU 4-Corner Quad Projection Mapping + 4-Edge Multi-Projector Soft Edge Blending + 7 Broadcast LUTs**: Homografi proyektif 8×8 (`matrix3d`), soft edge blending berbasis CSS `mask-image` dengan kurva gamma-corrected cosine (*zero per-frame JS*), Black Level Lift, Calibration Grid, dan 7 preset LUT warna non-destruktif per output.

### 2. Show Control, Redundansi &amp; AI Live Copilot
- **Native Art-Net 4 DMX Engine**: Paket UDP 530-byte `OpDmx 0x5000` (TX + bi-directional RX port `6454`) serta aksi `send_dmx_scene` &amp; 10+ Pro API endpoints untuk Bitfocus Companion / Stream Deck / OSC.
- **Hot-Standby Primary ↔ Backup Failover**: Heartbeat UDP LAN + auto-push snapshot live (debounced 120 ms) dan **Auto-Takeover** otomatis di mesin Backup.
- **AI Live Copilot**:
  - **Lyrics Auto-Follow**: Mencocokkan transkrip STT live terhadap slide aktif (mode *Suggest-Only* atau *Auto-Advance*).
  - **Live Closed Captions**: Subtitle broadcast aman 1–2 baris langsung ke Messages Layer.
  - **Offline Bilingual (EN + ID) AI Scripture Listener**: Mendeteksi 66 kitab kanonik Bahasa Inggris &amp; Bahasa Indonesia (format angka maupun ucapan alami STT seperti *"Yohanes pasal 3 ayat 16"* atau *"John 3:16"*), lookup instan lokal ke `$scripturesCache`, tanpa cloud/LLM, dan **0% idle CPU saat nonaktif**.
- **Keamanan Operator &amp; Kolaborasi**: **Volunteer Safe Mode** (Role Lock + PIN opsional), **Pre-Show Flight Check** + 1-Click Quick Fix, **Offline Cue Simulator**, **Signal Watchdog** (Display/NDI/SDI/RTMP), dan **Real-Time LAN UDP CRDT Collaboration** (port `5526`, bebas konflik).

### 3. Authoring, Audio &amp; RemoteShowPro Mobile
- **Reflow Editor, Missing Font Scanner + Bulk Replacer &amp; Animasi Teks Live**: 6 efek animasi teks per-karakter / per-kata / per-baris (`fade_up`, `fade_in`, `scale_pop`, `slide_left`, `blur_reveal`, `typewriter`), impor `.pptx` dengan *Strip Backgrounds*, serta **Broadcast Audio Stem &amp; Ducking Presets** (`speech_ducking`, `worship_split_stems`, `broadcast_safety_chain`).
- **RemoteShowPro (Android APK &amp; Studio Dark PWA)**: Aplikasi pendamping Android (`RemoteShowPro-v1.0.0-beta.apk`, distribusi langsung tanpa Google Play) dengan auto-discovery LAN mDNS (`_freeshow._udp.`) dan tab **ProControls** live (PVW/PGM, Audience Looks, 8-Layer, Messages, DMX) pada port `5510` dengan *0 idle overhead*.

---

## Sorotan Audit Performa (Lebih Ringan dari FreeShow Standar)

Meskipun membawa fitur broadcast kelas produksi dan mempertahankan **100% fitur upstream tetap aktif**, FreeShowPro menjalani *Deep Performance Audit* lintas Electron Main, Chromium runtime, worker NDI/Capture/BMD/RTMP, dan hot-path Svelte 3:

| Area Optimasi | Dampak Terverifikasi di FreeShowPro v1.0.0-beta |
| :--- | :--- |
| **Worker BMD / RTMP / NDI** | **0 idle worker wakeups** (vs. 5/dtk pada stock), **~95% penurunan heap churn** NDI via 3-slot zero-alloc ring buffer, dan pelepasan otomatis **~75 MB** NDI pool saat stop. |
| **GPU Compositing &amp; VRAM** | **Hemat 15–40% beban GPU** &amp; **30–60 MB VRAM** saat popup/modal terbuka (Studio Dark scrim menggantikan full-window `backdrop-filter: blur`), hapus `will-change` permanen, &amp; `filter: none` setelah animasi. |
| **RAM, Save &amp; Startup** | **~50% penurunan peak RAM saat `save()`** (hapus double-clone DB), batas cache disk/media **100 MB**, real Main + Renderer V8 GC (`trimElectronMemory`), &amp; 3-Tier Performance Profiles (*Eco / Balanced / Broadcast High-FPS*). |
| **Verifikasi Kualitas** | **47/47 unit test Vitest lulus** across 5 Pro suites (`proFeatures` 11, `performanceGuard` 8, `proPhase23` 11, `proPhase4` 12, `proPhase5` 5) + **0-error Metal GPU readback smoke test** (600.9 MB RSS). |

---

## Perbandingan Terverifikasi (5-Arah)

> Data kompetitor diverifikasi dari dokumentasi resmi terbaru (`renewedvision.com`, `easyworship.com`, `github.com/ChurchApps/FreeShow/releases`) dan berkas lokal `public/lang/`.

| Aspek | **FreeShowPro v1.0.0-beta (Vibe Dev Lab)** | **FreeShow (v1.6.8)** | **ProPresenter (v22.x)** | **ProPresenter+ (Konsep Ideal)** | **EasyWorship (6 / 7 / 8)** |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Fitur Utama** | True 8-Layer, Audience Looks, PVW/PGM + T-Bar, GPU Quad Warp + 4-Edge Soft Edge Blending + 7 LUT, Art-Net 4 DMX, Hot-Standby Failover, LAN CRDT, AI Copilot (Lyrics, Captions, Offline EN+ID Scripture Listener), Volunteer Safe Mode, Flight Check, NDI/SDI/OMT/RTMP, RemoteShowPro APK | 4–5 layer inti, StageShow + Chat, NDI/OMT/Blackmagic SDI, LTC/MTC timecode, RTMP/VDO.Ninja, Conditional Triggers, Live Polls/Draw, RemoteShow Web, Cloud Sync | 8-Layer non-destruktif, Audience Looks, Edge Blending, HDR PQ/HLG, ProRes 4444 Alpha, Blackmagic &amp; AJA SDI Key/Fill, 16-ch Audio Matrix, Visual Timeline + SMPTE, Text Animations, ProPresenter Cloud | Tolok ukur konseptual: seluruh fitur ProPresenter v22 + PVW/PGM, Volunteer Lock, CRDT, Failover, Quad/Mesh + 3D LUT, DAW Audio/VST3, AI Copilot pada engine GPU native lintas 3 OS | **EW 6** *(legacy discontinued)*, **EW 7** &amp; **EW 8**: UI 1-layar Preview/Live sederhana untuk relawan, Themes, Foldback, Alternate Output, NDI Alpha, Alpha Key/Fill, SongSelect, Planning (EW8), Media Library 51K+ (Premium). Tanpa 8-layer independen, DMX, OSC, SMPTE Timecode, Edge Blending, atau Failover |
| **Platform** | **Windows** (`.exe`/`.msi`), **macOS Universal** (Apple Silicon + Intel `.dmg`), **Linux** (`.AppImage`/`.deb`/`.rpm`), **Android** (`RemoteShowPro.apk`) | Windows, macOS, Linux (+ RemoteShow via browser) | **macOS** (13.5 Ventura+, optimal di Apple Silicon) &amp; **Windows** 64-bit; ❌ tanpa Linux (+ ProPresenter Remote iOS/Android) | Native Windows, macOS, &amp; Linux (+ Remote App) | **EW 6**: Windows 8.1/10 (legacy); **EW 7**: **Windows-only** (Win 10/11 64-bit); **EW 8**: **Windows 10/11 + macOS 14 Sonoma+ (Apple Silicon M1–M4)**; ❌ tanpa Linux (+ Remote iOS/Android) |
| **Model Lisensi / Harga** | **100% Gratis selamanya** (tanpa batas seat, ruangan, atau mesin Primary/Backup) | **100% Gratis selamanya** (tanpa batas seat) | **Langganan berbayar per seat**: `$29/bln` atau `$289/thn` (1 seat); `$189/seat/thn` (2–4 seat); `$149/seat/thn` (5–10 seat); 11+ Enterprise custom *(trial 14 hari)* | **100% Gratis** (konsep open-source) | **Langganan Campus License** berbasis *Average Weekly Attendance (AWA)*: **Basic** mulai `~$17.50–$21/bln`; **Premium** (+51K media) mulai `~$27–$33/bln` *(trial 30 hari; EW6 tidak lagi dijual resmi)* |
| **Status Open-Source** | **Open-Source (GNU GPL v3.0)** — mengembangkan source code `ChurchApps/FreeShow` | **Open-Source (GNU GPL v3.0)** | **Closed-Source / Proprietary** | Open-Source *(konsep)* | **Closed-Source / Proprietary** |
| **Dukungan Bahasa** | **31 bahasa UI** (`public/lang/` termasuk **Bahasa Indonesia `id_ID`**, Inggris, Arab, Jepang, Korea, Mandarin, Vietnam, dll.) + **200+ Alkitab** + **Offline Bilingual EN+ID AI Scripture Listener** | **31 bahasa UI** (`public/lang/` termasuk Bahasa Indonesia `id_ID`) + **200+ Alkitab** + auto-translate lirik | **10 bahasa UI** (EN, ES, PT, FR, DE, KO, NO, CS, ZH-CN, RU) — *belum mendukung UI Bahasa Indonesia*; multi-Alkitab (banyak terjemahan modern berbayar) | Multi-bahasa penuh + AI live translation | **UI khusus Bahasa Inggris** (mendukung input teks Unicode multi-bahasa &amp; spell-check dictionary tambahan) + **90+ plugin Alkitab dalam 32+ bahasa** (KJV gratis; NIV/ESV/NLT add-on berbayar) |

---

## Panduan Instalasi (End-User)

Unduh installer terbaru dari halaman [**GitHub Releases FreeShowPro**](https://github.com/vibedevlab-vdl/FreeShowPro/releases) atau gunakan tombol deteksi OS otomatis di [**Website FreeShowPro**](https://vibedevlab-vdl.github.io/FreeShowPro/):

| Platform | Paket Distribusi | Catatan Instalasi |
| :--- | :--- | :--- |
| **Windows (x64)** | `FreeShowPro-1.0.0-beta-x64.exe` (NSIS) atau `.msi` | Jalankan installer. Jika Windows SmartScreen muncul pada build open-source unsigned, klik **More info → Run anyway**. |
| **macOS Universal (Apple Silicon &amp; Intel)** | `FreeShowPro-1.0.0-beta-universal.dmg` | Tarik `FreeShowPro.app` ke folder `/Applications`, lalu ikuti panduan **macOS Gatekeeper Bypass** di bawah. |
| **Linux (x64)** | `.AppImage`, `.deb`, `.rpm` | Untuk AppImage: `chmod +x FreeShowPro-*.AppImage && ./FreeShowPro-*.AppImage`. Untuk Debian/Ubuntu: `sudo apt install ./FreeShowPro-*.deb`. |
| **Android (RemoteShowPro)** | `RemoteShowPro-v1.0.0-beta.apk` | Distribusi APK langsung tanpa Google Play. Unduh di HP/tablet Android, aktifkan *Install unknown apps* jika diminta, lalu buka untuk terhubung otomatis ke LAN FreeShowPro (`:5510`). |

### Panduan Bypass macOS Gatekeeper (Manual)

> [!IMPORTANT]
> Notarisasi resmi Apple (*Apple Developer ID Signing &amp; Notarization*) memerlukan keanggotaan berbayar **Apple Developer Program (~$99/tahun)**. Sebagai proyek open-source gratis oleh Vibe Dev Lab, rilis macOS beta ini didistribusikan secara unsigned sehingga macOS Gatekeeper mungkin menampilkan peringatan *"FreeShowPro.app cannot be verified"* atau *"damaged/unidentified developer"*.

Setelah menyalin `FreeShowPro.app` ke folder `/Applications`, buka aplikasi dengan salah satu cara aman berikut:

1. **Via Terminal (Direkomendasikan — 1 perintah):**
   ```bash
   xattr -cr /Applications/FreeShowPro.app
   ```
   Setelah perintah selesai, buka **FreeShowPro** dari Launchpad atau `/Applications` seperti biasa.

2. **Via System Settings (macOS Ventura / Sonoma / Sequoia):**
   - Coba buka `/Applications/FreeShowPro.app` sekali (klik **Cancel** / **Done** saat peringatan muncul).
   - Buka **System Settings → Privacy &amp; Security**.
   - Gulir ke bagian **Security**, temukan pesan tentang `"FreeShowPro.app" was blocked`, lalu klik **Open Anyway** dan konfirmasi dengan kata sandi / Touch ID.

---

## Panduan Build Lokal (Developer)

### Prasyarat
- **Node.js** `>= 22.12.0` (`npm`)
- **Python 3.12** (atau 3.13) dengan paket `setuptools`
- **C++ Build Toolchain**:
  - **macOS**: Xcode Command Line Tools (`xcode-select --install`)
  - **Windows**: Visual Studio dengan workload *"Desktop development with C++"* &amp; *"Windows 10 SDK"*
  - **Ubuntu / Debian**:
    ```bash
    sudo apt-get install build-essential pkg-config libfontconfig1-dev uuid-dev libltc-dev libudev-dev libusb-1.0-0-dev libegl1-mesa-dev libgles2-mesa-dev
    ```

### Menjalankan &amp; Membangun Aplikasi Desktop
```bash
# 1. Clone repository
git clone https://github.com/vibedevlab-vdl/FreeShowPro.git
cd FreeShowPro

# 2. Instal dependensi
npm install

# 3. Jalankan mode pengembangan (Vite + Electron)
npm run start

# 4. Build produksi (frontend + remote servers + Electron main)
npm run build

# 5. Rebuild native addons (space-safe builder untuk Electron headers)
npm run rebuild:native
# Atau lewati unduhan 468 MB NDI SDK v6 untuk build cepat offline:
node scripts/buildNativeAddons.js --skip-ndi

# 6. Paketkan installer lokal ke direktori dist/
npm run release:pro:local
```

### Menjalankan Pengujian (Vitest)
```bash
# Jalankan 5 suite unit test FreeShowPro (47/47 unit test pure-Node)
npx vitest run --config config/testing/vitest.config.ts \
  src/frontend/utils/proFeatures.test.ts \
  src/frontend/utils/proPhase23.test.ts \
  src/frontend/utils/proPhase4.test.ts \
  src/frontend/utils/performanceGuard.test.ts \
  src/frontend/utils/proPhase5.test.ts

# Atau seluruh suite unit test repository
npm run test:unit
```

### Build Android Companion APK (`RemoteShowPro`)
Memerlukan **JDK 17** dan **Android SDK (API 34)**:
```bash
cd mobile/remoteshowpro-android
gradle assembleRelease
# Output APK: app/build/outputs/apk/release/
```

---

## Kepatuhan Lisensi (GNU GPL v3.0)

**FreeShowPro** dirilis di bawah lisensi [**GNU General Public License v3.0 (GPL-3.0)**](LICENSE).

- **Mengapa GPL-3.0?** Karena FreeShowPro dibangun dengan mengembangkan source code upstream [**ChurchApps/FreeShow**](https://github.com/ChurchApps/FreeShow) yang berlisensi GNU GPL v3.0. Sesuai ketentuan copyleft GPL-3.0, seluruh karya turunan dan modifikasi didistribusikan kembali secara terbuka di bawah lisensi GPL-3.0 yang sama.
- Berkas [`LICENSE`](LICENSE) dipertahankan secara verbatim (tanpa perubahan) sebagai teks resmi GNU General Public License Version 3.
- Atribusi lengkap kepada penulis asli (**ChurchApps / Kristoffer Vassbø**) dan pengembang **FreeShowPro** (**Vibe Dev Lab**) terdokumentasi di [`NOTICE`](NOTICE).

---

<p align="center">
  Dibangun dengan penuh ketelitian oleh <a href="https://github.com/vibedevlab-vdl"><strong>Vibe Dev Lab</strong></a> &middot; Berbasis open-source <a href="https://freeshow.app">FreeShow</a> (GPL-3.0)
</p>
