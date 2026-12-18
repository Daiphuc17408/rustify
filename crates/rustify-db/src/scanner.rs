use std::fs::File;
use std::io::Read;
use std::path::Path;

use lofty::file::{AudioFile, TaggedFileExt};
use lofty::tag::Accessor;
use serde::Serialize;
use walkdir::WalkDir;

use crate::{Database, NewTrackInput};

const SUPPORTED_EXTS: &[&str] = &["mp3", "flac", "wav", "ogg", "m4a", "aac", "opus"];

#[derive(Debug, Clone, Serialize)]
pub struct ScanReport {
    pub scanned: usize,
    pub imported: usize,
    pub failed: usize,
}

fn is_audio_file(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|ext| SUPPORTED_EXTS.contains(&ext.to_ascii_lowercase().as_str()))
        .unwrap_or(false)
}

fn compute_blake3(path: &Path) -> Option<[u8; 32]> {
    let mut file = File::open(path).ok()?;
    let mut hasher = blake3::Hasher::new();
    let mut buf = [0u8; 64 * 1024];
    loop {
        let n = file.read(&mut buf).ok()?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Some(*hasher.finalize().as_bytes())
}

pub fn scan_directory(db: &Database, root: &Path) -> ScanReport {
    let mut report = ScanReport {
        scanned: 0,
        imported: 0,
        failed: 0,
    };

    for entry in WalkDir::new(root).follow_links(false).into_iter().flatten() {
        let path = entry.path();
        if !path.is_file() || !is_audio_file(path) {
            continue;
        }
        report.scanned += 1;

        let fallback_title = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Unknown Track")
            .to_string();

        let format = path
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("unknown")
            .to_ascii_lowercase();

        let (title, artist, album, duration_ms) = match lofty::read_from_path(path) {
            Ok(tagged) => {
                let duration_ms = tagged.properties().duration().as_millis() as u64;
                let tag = tagged.primary_tag().or_else(|| tagged.first_tag());
                let title = tag
                    .and_then(|t| t.title().map(|s| s.into_owned()))
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| fallback_title.clone());
                let artist = tag
                    .and_then(|t| t.artist().map(|s| s.into_owned()))
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| "Unknown Artist".to_string());
                let album = tag
                    .and_then(|t| t.album().map(|s| s.into_owned()))
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| "Unknown Album".to_string());
                (title, artist, album, duration_ms)
            }
            Err(_) => (
                fallback_title,
                "Unknown Artist".to_string(),
                "Unknown Album".to_string(),
                0,
            ),
        };

        let hash = compute_blake3(path);
        let Some(path_str) = path.to_str() else {
            report.failed += 1;
            continue;
        };

        let input = NewTrackInput {
            title: &title,
            artist: &artist,
            album: &album,
            path: path_str,
            duration_ms,
            format: &format,
            file_hash: hash.as_ref().map(|h| h.as_slice()),
            cover_path: None,
        };

        match db.upsert_track(&input) {
            Ok(_) => report.imported += 1,
            Err(_) => report.failed += 1,
        }
    }

    report
}
