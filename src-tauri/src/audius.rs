use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

const BASE_URL: &str = "https://api.audius.co/v1";
const APP_NAME: &str = "rustify";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OnlineTrack {
    pub id: String,
    pub title: String,
    pub artist: String,
    pub genre: String,
    pub duration_ms: u64,
    pub cover_url: Option<String>,
    pub stream_url: String,
    pub play_count: u64,
}

#[derive(Debug, Deserialize)]
struct AudiusResponse<T> {
    data: Vec<T>,
}

#[derive(Debug, Deserialize)]
struct AudiusTrackRaw {
    id: String,
    #[serde(default)]
    title: String,
    #[serde(default)]
    genre: Option<String>,
    #[serde(default)]
    duration: u64,
    #[serde(default)]
    play_count: u64,
    #[serde(default)]
    user: Option<AudiusUserRaw>,
    #[serde(default)]
    artwork: Option<AudiusArtworkRaw>,
}

#[derive(Debug, Deserialize)]
struct AudiusUserRaw {
    #[serde(default)]
    name: String,
}

#[derive(Debug, Deserialize)]
struct AudiusArtworkRaw {
    #[serde(rename = "480x480")]
    medium: Option<String>,
    #[serde(rename = "150x150")]
    small: Option<String>,
}

fn map_track(raw: AudiusTrackRaw) -> OnlineTrack {
    let cover_url = raw
        .artwork
        .and_then(|a| a.medium.or(a.small));
    let artist = raw
        .user
        .map(|u| u.name)
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| "Unknown Artist".to_string());
    OnlineTrack {
        stream_url: format!("{BASE_URL}/tracks/{}/stream?app_name={APP_NAME}", raw.id),
        id: raw.id,
        title: if raw.title.trim().is_empty() {
            "Untitled".to_string()
        } else {
            raw.title
        },
        artist,
        genre: raw.genre.unwrap_or_else(|| "Other".to_string()),
        duration_ms: raw.duration * 1000,
        cover_url,
        play_count: raw.play_count,
    }
}

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| format!("không thể tạo HTTP client: {e}"))
}

pub async fn fetch_trending(genre: Option<String>, time: Option<String>, limit: usize) -> Result<Vec<OnlineTrack>, String> {
    let mut url = reqwest::Url::parse(&format!("{BASE_URL}/tracks/trending"))
        .map_err(|e| e.to_string())?;
    {
        let mut pairs = url.query_pairs_mut();
        pairs.append_pair("app_name", APP_NAME);
        pairs.append_pair("limit", &limit.min(50).to_string());
        pairs.append_pair("time", time.as_deref().unwrap_or("week"));
        if let Some(g) = genre.as_deref().map(str::trim).filter(|s| !s.is_empty() && *s != "All") {
            pairs.append_pair("genre", g);
        }
    }

    let resp = client()?
        .get(url)
        .send()
        .await
        .map_err(|e| format!("lỗi kết nối Audius: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Audius trả mã lỗi HTTP {}", resp.status()));
    }

    let body: AudiusResponse<AudiusTrackRaw> = resp
        .json()
        .await
        .map_err(|e| format!("lỗi đọc dữ liệu Audius: {e}"))?;
    Ok(body.data.into_iter().map(map_track).collect())
}

pub async fn search_online(query: &str, sort_method: Option<String>, limit: usize) -> Result<Vec<OnlineTrack>, String> {
    let mut url = reqwest::Url::parse(&format!("{BASE_URL}/tracks/search"))
        .map_err(|e| e.to_string())?;
    url.query_pairs_mut()
        .append_pair("app_name", APP_NAME)
        .append_pair("query", query)
        .append_pair("sort_method", sort_method.as_deref().unwrap_or("recent"))
        .append_pair("limit", &limit.min(50).to_string());

    let resp = client()?
        .get(url)
        .send()
        .await
        .map_err(|e| format!("lỗi tìm kiếm Audius: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Audius trả mã lỗi HTTP {}", resp.status()));
    }

    let body: AudiusResponse<AudiusTrackRaw> = resp
        .json()
        .await
        .map_err(|e| format!("lỗi đọc kết quả Audius: {e}"))?;
    Ok(body.data.into_iter().map(map_track).collect())
}

/// Tải file MP3 từ Audius về cache (ghi .part rồi rename để tránh file lỗi khi mất mạng).
pub async fn ensure_cached_stream(
    cache_dir: &Path,
    track_id: &str,
    stream_url: &str,
) -> Result<PathBuf, String> {
    let safe_id: String = track_id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect();
    if safe_id.is_empty() {
        return Err("track_id không hợp lệ".to_string());
    }

    let streams_dir = cache_dir.join("streams");
    std::fs::create_dir_all(&streams_dir).map_err(|e| e.to_string())?;

    let final_path = streams_dir.join(format!("{safe_id}.mp3"));
    if final_path.exists() {
        return Ok(final_path);
    }

    let resp = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|e| e.to_string())?
        .get(stream_url)
        .send()
        .await
        .map_err(|e| format!("lỗi tải luồng nhạc: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("không thể stream bài này (HTTP {})", resp.status()));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("lỗi đọc dữ liệu âm thanh: {e}"))?;

    let part_path = streams_dir.join(format!("{safe_id}.part"));
    std::fs::write(&part_path, &bytes).map_err(|e| e.to_string())?;
    std::fs::rename(&part_path, &final_path).map_err(|e| e.to_string())?;
    Ok(final_path)
}
