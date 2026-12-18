# RUSTIFY - Your Music. Your Freedom.

<p align="center"><img src="public/rustify-logo.png" alt="Rustify Logo" width="120" /></p>

<p align="center">An open-source, lightweight desktop music player built with <b>Tauri v2</b>, <b>React + TypeScript + Tailwind CSS v4</b>, and a native <b>Rust</b> audio engine.</p>

[docs/demo.png]

## Features (v0.1.0)
- **Native Rust Audio Engine (`rustify-audio`):** `Symphonia` decoding, `CPAL` output, and lock-free `ringbuf` streaming on a dedicated OS thread (Seek, Volume, Shuffle, Repeat, Auto-Next).
- **Local Library & Vietnamese Search (`rustify-db`):** `WalkDir + Lofty + BLAKE3` scanner backed by **SQLite FTS5** with diacritic-insensitive Vietnamese search (`unicode61 remove_diacritics 2` + `d/D` folding).
- **Audius API v1 Streaming:** Trending feeds (`week / month / allTime`), curated `VN Live` presets, 10-minute auto-refresh, and atomic stream caching (`.part -> .mp3`).
- **Official YouTube Integration:** YouTube Data API v3 search and official IFrame Player with a local `127.0.0.1` loopback helper (`src-tauri/src/yt_proxy.rs`) to avoid Tauri production Error 153.
- **Synced Karaoke Lyrics (LRCLIB.net):** Automatic title cleanup, real-time LRC line highlighting, auto-scroll, and click-to-seek.
- **Modern Dark UI:** Full-screen **Now Playing** overlay, **Sleep Timer** (`15 / 30 / 45 / 60 min`), **Settings** view, custom dark scrollbars, real app icon, and zero-flash `#0f1115` startup.

## Cargo Workspace Structure
- `crates/rustify-core`: Shared domain types (`EntityId` 16-byte BLOB, `PlaybackState`, `RustifyError`)
- `crates/rustify-audio`: Audio engine (`Symphonia + CPAL + ringbuf`)
- `crates/rustify-db`: SQLite migrations, library scanner, playlists, favorites, history, and FTS5 search
- `src-tauri`: Tauri v2 backend, IPC commands, Audius client, LRCLIB client, and `yt_proxy`
- `src`: React + TypeScript + Tailwind CSS v4 + Zustand frontend

## Getting Started (Ubuntu / Linux)
- **Dev:** `npm install && npm run tauri dev`
- **Build `.deb`:** `npm run tauri build -- --bundles deb`
- **Install:** `sudo dpkg -i target/release/bundle/deb/*.deb`
- **Verify:** `cargo check --workspace && cargo test --workspace && npx tsc --noEmit && npm run build`

## YouTube Data API v3 Setup (Optional)
1. Create a project in Google Cloud Console and enable **YouTube Data API v3**.
2. Create an **API key** (*Application restrictions: None*, *API restrictions: YouTube Data API v3*).
3. Open the **YouTube** tab in Rustify, paste your key, and click **Save Key**.

> Some music videos disable embedding (YouTube Error 101/150). Try an audio/lyric/live upload or click **Open on YouTube** below the player. Keys stay locally in `localStorage` and are never committed to Git.

## Roadmap (v0.2)
- **Windows** builds (`.msi / .exe`) via GitHub Actions CI
- Saved local **YouTube playlists**
- **Vietnamese Radio 24/7** via Radio-Browser API
- Filesystem watcher (`notify`) for automatic local folder syncing
- `videoEmbeddable=true` filtering for YouTube search results

## License & Sources
Personal open-source project built for learning and lawful use. Online features rely strictly on public/official APIs (Audius API v1, YouTube Data API v3 / IFrame Player, and LRCLIB.net).
