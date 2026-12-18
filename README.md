# RUSTIFY - Your Music. Your Freedom.

<p align="center"><img src="public/rustify-logo.png" alt="Rustify Logo" width="120" /></p>

<p align="center">Trinh phat nhac desktop ma nguon mo, nhe va toi uu RAM/CPU, xay dung bang <b>Tauri v2</b>, <b>React + TypeScript + Tailwind CSS v4</b> va loi xu ly am thanh <b>Rust</b>.</p>

[docs/demo.png]

## Tinh nang noi bat (v0.1.0)
- **Audio Engine thuan Rust (`rustify-audio`):** `Symphonia + CPAL + ringbuf` tren luong giai ma rieng (Seek, Volume, Shuffle, Repeat, Auto-Next).
- **Kho nhac ca nhan & tim kiem tieng Viet (`rustify-db`):** `WalkDir + Lofty + BLAKE3` + SQLite FTS5 khong dau.
- **Audius API v1:** Trending (`week/month/allTime`), preset `VN Live`, tu dong lam moi 10 phut, cache `.part -> .mp3`.
- **YouTube chinh thuc:** YouTube Data API v3 + IFrame Player kem loopback server `src-tauri/src/yt_proxy.rs` khac phuc loi 153.
- **Loi bai hat dong bo karaoke (LRCLIB.net):** Chay sang tung giay, tu cuon, bam vao cau hat de tua.
- **Now Playing & Tuyen ich:** Giao dien cam dat toan man hinh, **Hen gio tat (15/30/45/60 phut)**, **Cai dat**, thanh cuon toi, nen `#0f1115` khong chop trang, icon app chuan.

## Cau truc Cargo Workspace
- `crates/rustify-core`: `EntityId`, `PlaybackState`, `RustifyError`
- `crates/rustify-audio`: Audio Engine (`Symphonia` + `CPAL` + `ringbuf`)
- `crates/rustify-db`: SQLite schema, scanner, playlists, favorites, history, FTS5
- `src-tauri`: Tauri v2 backend, Audius, LRCLIB, `yt_proxy`
- `src`: React + TypeScript + Tailwind CSS v4 + Zustand

## Chay & dong goi (Ubuntu)
- Dev: `npm install && npm run tauri dev`
- Build `.deb`: `npm run tauri build -- --bundles deb`
- Install: `sudo dpkg -i target/release/bundle/deb/*.deb`
- Test: `cargo check --workspace && cargo test --workspace && npx tsc --noEmit && npm run build`

## Cau hinh YouTube Data API v3 (tuy chon)
1. Tao project tren Google Cloud Console va bat **YouTube Data API v3**.
2. Tao **API key** (`Application restrictions: None`, `API restrictions: YouTube Data API v3`).
3. Mo tab **YouTube** trong Rustify -> **Them YouTube API Key** -> dan key -> **Luu Key**.

## Lo trinh v0.2
- Ban build **Windows** (`.msi/.exe`) qua GitHub Actions
- Luu **Playlist YouTube** yeu thich
- **Radio Viet Nam 24/7** (Radio-Browser API)
- Watcher `notify` tu dong quet thu muc nhac moi
- Loc san `videoEmbeddable=true` cho tim kiem YouTube
