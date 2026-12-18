use serde::{Deserialize, Serialize};
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LyricsResult {
    pub track_name: String,
    pub artist_name: String,
    pub synced_lyrics: Option<String>,
    pub plain_lyrics: Option<String>,
    pub instrumental: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LrcLibItem {
    #[serde(default)]
    track_name: String,
    #[serde(default)]
    artist_name: String,
    synced_lyrics: Option<String>,
    plain_lyrics: Option<String>,
    #[serde(default)]
    instrumental: bool,
}

impl From<LrcLibItem> for LyricsResult {
    fn from(v: LrcLibItem) -> Self {
        Self {
            track_name: v.track_name,
            artist_name: v.artist_name,
            synced_lyrics: v.synced_lyrics.filter(|s| !s.trim().is_empty()),
            plain_lyrics: v.plain_lyrics.filter(|s| !s.trim().is_empty()),
            instrumental: v.instrumental,
        }
    }
}

pub async fn fetch_lyrics(
    title: &str,
    artist: &str,
    duration_sec: Option<f64>,
) -> Result<Option<LyricsResult>, String> {
    let client = reqwest::Client::builder()
        .user_agent("Rustify/0.1.0")
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    if !title.trim().is_empty() && !artist.trim().is_empty() {
        let mut get_url = reqwest::Url::parse("https://lrclib.net/api/get").map_err(|e| e.to_string())?;
        {
            let mut pairs = get_url.query_pairs_mut();
            pairs.append_pair("track_name", title.trim());
            pairs.append_pair("artist_name", artist.trim());
            if let Some(d) = duration_sec {
                if d > 1.0 {
                    pairs.append_pair("duration", &d.round().to_string());
                }
            }
        }
        if let Ok(resp) = client.get(get_url).send().await {
            if resp.status().is_success() {
                if let Ok(item) = resp.json::<LrcLibItem>().await {
                    let res: LyricsResult = item.into();
                    if res.synced_lyrics.is_some() || res.plain_lyrics.is_some() || res.instrumental {
                        return Ok(Some(res));
                    }
                }
            }
        }
    }

    let query = format!("{} {}", title.trim(), artist.trim()).trim().to_string();
    if query.is_empty() {
        return Ok(None);
    }
    let mut search_url = reqwest::Url::parse("https://lrclib.net/api/search").map_err(|e| e.to_string())?;
    search_url.query_pairs_mut().append_pair("q", &query);
    let resp = client.get(search_url).send().await.map_err(|e| format!("LRCLIB error: {e}"))?;
    if !resp.status().is_success() {
        return Ok(None);
    }
    let items: Vec<LrcLibItem> = resp.json().await.unwrap_or_default();
    if let Some(synced) = items.iter().find(|i| i.synced_lyrics.as_deref().is_some_and(|s| !s.trim().is_empty())) {
        return Ok(Some(LyricsResult {
            track_name: synced.track_name.clone(),
            artist_name: synced.artist_name.clone(),
            synced_lyrics: synced.synced_lyrics.clone(),
            plain_lyrics: synced.plain_lyrics.clone(),
            instrumental: synced.instrumental,
        }));
    }
    Ok(items.into_iter().next().map(Into::into))
}
