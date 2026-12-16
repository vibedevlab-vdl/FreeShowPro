# Contributing to FreeShowPro (Vibe Dev Lab)

Terima kasih atas minat Anda untuk berkontribusi pada **FreeShowPro**!

> **"FreeShowPro adalah project dengan mengembangkan source code FreeShow."**

FreeShowPro dikembangkan oleh [**Vibe Dev Lab**](https://github.com/vibedevlab-vdl) dari proyek open-source upstream [**ChurchApps/FreeShow**](https://github.com/ChurchApps/FreeShow) (GNU GPL v3.0). Panduan ini memastikan setiap kontribusi tetap stabil, ringan di produksi *live*, dan patuh terhadap arsitektur serta lisensi proyek.

---

## 1. Alur Fork &amp; Pull Request

1. **Fork** repositori `https://github.com/vibedevlab-vdl/FreeShowPro` dan buat branch deskriptif dari `main`:
   - `feat/<nama-fitur>` untuk fitur baru
   - `fix/<ringkasan-bug>` untuk perbaikan bug
   - `perf/<area-optimasi>` untuk peningkatan performa CPU/RAM/GPU
   - `docs/<topik>` untuk pembaruan dokumentasi
2. Jaga agar setiap PR fokus pada **satu tujuan yang jelas** dengan diff minimal dan mudah ditinjau.
3. Sebelum membuka PR, pastikan seluruh pengecekan lokal lulus:
   ```bash
   # Unit test FreeShowPro (wajib 100% lulus)
   npx vitest run --config config/testing/vitest.config.ts \
     src/frontend/utils/proFeatures.test.ts \
     src/frontend/utils/proPhase23.test.ts \
     src/frontend/utils/proPhase4.test.ts \
     src/frontend/utils/performanceGuard.test.ts \
     src/frontend/utils/proPhase5.test.ts

   # Build frontend produksi & typecheck Electron
   npm run build:frontend:prod
   npm run build:electron:dev

   # Formatting & linting
   npm run test:format
   npm run lint
   ```
4. Sertakan deskripsi singkat tentang *apa yang diubah*, *mengapa diperlukan*, dan *bagaimana Anda mengujinya* (termasuk tangkapan layar/log jika menyentuh UI atau output broadcast).

---

## 2. Kompatibilitas Svelte 3 &amp; TypeScript

FreeShowPro saat ini berjalan pada **Svelte `3.59.2`**, **TypeScript `4.9.5`**, **Vite `4.5.14`**, dan **Electron `45.x`**:

- **Gunakan sintaks Svelte 3**: Gunakan `export let`, reactive statements (`$:`), dan Svelte stores (`$store`). **Jangan** menggunakan runes Svelte 5 (`$state`, `$derived`, `$effect`, `$props`).
- **Jaga kompatibilitas mundur FreeShow**: Perubahan pada store atau struktur data (`OutData`, `Show`, `Project`, `Output`, dll.) wajib bersifat aditif/opsional sehingga berkas `.show` dan `.project` FreeShow standar tetap dapat dibuka tanpa migrasi merusak.
- **Ikuti Studio Dark Design System**: Gunakan token warna Studio Dark FreeShowPro (Obsidian `#0B0E14`, Deep Slate `#111621`, Cobalt `#3B82F6`, Cyan `#38BDF8`) dan **jangan** menambahkan logo atau aset visual milik proyek/kompetitor lain.

---

## 3. Aturan Pengujian Pure-Node Vitest

Agar pengujian berjalan deterministik dalam <2 detik di CI maupun lokal:

- **Pisahkan logika murni dari UI Svelte / Electron IPC**: Tempatkan fungsi domain, perhitungan homografi/blending, parser AI Scripture, CRDT, dan diagnostics di modul TypeScript murni (`src/frontend/utils/*.ts` atau `src/electron/pro/*.ts`).
- **Hindari import DOM/Electron di top-level modul yang diuji**: Modul utilitas yang diuji oleh Vitest harus bisa diimpor langsung di lingkungan pure Node tanpa membutuhkan `window`, `document`, atau `electron.app`.
- **Tambahkan unit test untuk setiap fitur/perbaikan baru**: Jalankan lewat `npx vitest run --config config/testing/vitest.config.ts <file>.test.ts` dan pastikan seluruh suite (saat ini **47/47** test pada 5 suite Pro) tetap hijau.

---

## 4. Aturan Performance Budget (Wajib Lebih Ringan dari Stock)

FreeShowPro dirancang agar **lebih ringan** daripada FreeShow standar meskipun 100% fitur aktif. Setiap PR harus menghormati batas performa berikut:

1. **Zero Idle Wakeups**: Fitur yang nonaktif (AI Scripture Listener, Failover, CRDT, DMX RX, BMD/RTMP workers, Edge Blending) **tidak boleh** menyalakan `setInterval`, polling loop, atau listener mahal. Gunakan timer *on-demand* atau shared 1 Hz clock (`subscribeSharedSecondTick`).
2. **Lindungi GPU &amp; VRAM**:
   - **Dilarang** memakai `backdrop-filter: blur(...)` layar penuh di atas live video preview atau popup yang sering dibuka.
   - **Dilarang** memasang `will-change: transform, opacity, filter` secara permanen pada banyak elemen teks/karakter.
   - Setel `filter: none` saat animasi selesai agar layer komposit GPU dilepas.
   - Hindari *WebGL frame readback* berat atau shader 10-bit HDR semu pada pipeline Chromium SDR/P3.
3. **Hindari Alokasi Memori di Hot-Path**:
   - **Dilarang** memakai `JSON.stringify()` atau `structuredClone()` berulang pada render slide, setiap keystroke editor, atau loop frame output. Gunakan perbandingan referensial, `shallowStringArrayEqual`, atau hash ringan.
   - Pada worker video/NDI/capture, gunakan kembali *ring buffer* / *scratch buffer pool* dan bebaskan memori saat sender berhenti.
4. **Native Addon Build Safety**: Untuk modul C++/native addon, pastikan kompatibel dengan space-safe builder `scripts/buildNativeAddons.js` (`npm run rebuild:native`).

---

## 5. Ketentuan Lisensi Kontribusi (GNU GPL v3.0)

Dengan mengirimkan Pull Request atau kontribusi ke repositori ini, Anda menyetujui bahwa:

- Kontribusi Anda adalah karya asli Anda (atau Anda memiliki hak hukum untuk mengirimkannya) dan dilisensikan di bawah **GNU General Public License v3.0 (GPL-3.0)** sesuai berkas [`LICENSE`](LICENSE).
- Berkas [`LICENSE`](LICENSE) tidak boleh dimodifikasi, dan atribusi upstream kepada **ChurchApps / Kristoffer Vassbø (FreeShow)** serta atribusi **Vibe Dev Lab** di [`NOTICE`](NOTICE) harus selalu dipertahankan.
- Jangan menyertakan kode proprietary, SDK berlisensi tertutup yang melanggar GPL-3.0, rahasia/kredensial, atau aset/logo milik kompetitor komersial.
