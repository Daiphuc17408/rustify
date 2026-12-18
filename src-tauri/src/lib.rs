mod audius;
mod yt_proxy;
mod lyrics;

use std::path::PathBuf;
use std::sync::Mutex;

use rustify_audio::{AudioCommand, AudioEngine, PlaybackStatus};
use rustify_core::EntityId;
use rustify_db::library_ops::{HistoryEntry, PlaylistRecord};
use rustify_db::scanner::{ScanReport, scan_directory};
use rustify_db::{Database, TrackRecord};
use tauri::{Manager, State};
use uuid::Uuid;

struct AppAudio(Mutex<Option<AudioEngine>>);
struct AppDb(Mutex<Database>);

fn parse_id(raw: &str) -> Result<EntityId, String> {
    Uuid::parse_str(raw)
        .map(EntityId)
        .map_err(|e| format!("ID không hợp lệ ({raw}): {e}"))
}

fn with_engine<T>(
    state: &State<AppAudio>,
    f: impl FnOnce(&AudioEngine) -> Result<T, String>,
) -> Result<T, String> {
    let guard = state.0.lock().map_err(|_| "không thể khóa AudioEngine".to_string())?;
    let engine = guard.as_ref().ok_or_else(|| "AudioEngine chưa sẵn sàng".to_string())?;
    f(engine)
}

fn with_db<T>(
    state: &State<AppDb>,
    f: impl FnOnce(&Database) -> Result<T, String>,
) -> Result<T, String> {
    let guard = state.0.lock().map_err(|_| "không thể khóa database".to_string())?;
    f(&guard)
}

#[tauri::command]
fn play_file(path: String, state: State<AppAudio>) -> Result<(), String> {
    with_engine(&state, |e| e.send(AudioCommand::PlayFile(PathBuf::from(path))).map_err(|e| e.to_string()))
}

#[tauri::command]
fn pause_audio(state: State<AppAudio>) -> Result<(), String> {
    with_engine(&state, |e| e.send(AudioCommand::Pause).map_err(|e| e.to_string()))
}

#[tauri::command]
fn resume_audio(state: State<AppAudio>) -> Result<(), String> {
    with_engine(&state, |e| e.send(AudioCommand::Resume).map_err(|e| e.to_string()))
}

#[tauri::command]
fn stop_audio(state: State<AppAudio>) -> Result<(), String> {
    with_engine(&state, |e| e.send(AudioCommand::Stop).map_err(|e| e.to_string()))
}

#[tauri::command]
fn set_volume(volume: f32, state: State<AppAudio>) -> Result<(), String> {
    with_engine(&state, |e| e.send(AudioCommand::SetVolume(volume)).map_err(|e| e.to_string()))
}

#[tauri::command]
fn seek_audio(position_ms: u64, state: State<AppAudio>) -> Result<(), String> {
    with_engine(&state, |e| e.send(AudioCommand::Seek(position_ms)).map_err(|e| e.to_string()))
}

#[tauri::command]
fn get_playback_status(state: State<AppAudio>) -> Result<PlaybackStatus, String> {
    with_engine(&state, |e| Ok(e.status()))
}

#[tauri::command]
fn scan_library_folder(folder: String, state: State<AppDb>) -> Result<ScanReport, String> {
    let path = PathBuf::from(&folder);
    if !path.is_dir() {
        return Err(format!("thư mục không tồn tại: {folder}"));
    }
    with_db(&state, |db| Ok(scan_directory(db, &path)))
}

#[tauri::command]
fn list_tracks(state: State<AppDb>) -> Result<Vec<TrackRecord>, String> {
    with_db(&state, |db| db.list_tracks().map_err(|e| e.to_string()))
}

#[tauri::command]
fn search_tracks(query: String, limit: Option<usize>, state: State<AppDb>) -> Result<Vec<TrackRecord>, String> {
    with_db(&state, |db| db.search_tracks(&query, limit.unwrap_or(50)).map_err(|e| e.to_string()))
}

#[tauri::command]
fn create_playlist(name: String, description: Option<String>, state: State<AppDb>) -> Result<EntityId, String> {
    with_db(&state, |db| db.create_playlist(&name, description.as_deref().unwrap_or("")).map_err(|e| e.to_string()))
}

#[tauri::command]
fn rename_playlist(playlist_id: String, new_name: String, state: State<AppDb>) -> Result<(), String> {
    let id = parse_id(&playlist_id)?;
    with_db(&state, |db| db.rename_playlist(id, &new_name).map_err(|e| e.to_string()))
}

#[tauri::command]
fn delete_playlist(playlist_id: String, state: State<AppDb>) -> Result<(), String> {
    let id = parse_id(&playlist_id)?;
    with_db(&state, |db| db.delete_playlist(id).map_err(|e| e.to_string()))
}

#[tauri::command]
fn list_playlists(state: State<AppDb>) -> Result<Vec<PlaylistRecord>, String> {
    with_db(&state, |db| db.list_playlists().map_err(|e| e.to_string()))
}

#[tauri::command]
fn add_track_to_playlist(playlist_id: String, track_id: String, state: State<AppDb>) -> Result<(), String> {
    let pid = parse_id(&playlist_id)?;
    let tid = parse_id(&track_id)?;
    with_db(&state, |db| db.add_track_to_playlist(pid, tid).map_err(|e| e.to_string()))
}

#[tauri::command]
fn remove_track_from_playlist(playlist_id: String, track_id: String, state: State<AppDb>) -> Result<(), String> {
    let pid = parse_id(&playlist_id)?;
    let tid = parse_id(&track_id)?;
    with_db(&state, |db| db.remove_track_from_playlist(pid, tid).map_err(|e| e.to_string()))
}

#[tauri::command]
fn list_playlist_tracks(playlist_id: String, state: State<AppDb>) -> Result<Vec<TrackRecord>, String> {
    let pid = parse_id(&playlist_id)?;
    with_db(&state, |db| db.list_playlist_tracks(pid).map_err(|e| e.to_string()))
}

#[tauri::command]
fn toggle_favorite(track_id: String, state: State<AppDb>) -> Result<bool, String> {
    let tid = parse_id(&track_id)?;
    with_db(&state, |db| db.toggle_favorite(tid).map_err(|e| e.to_string()))
}

#[tauri::command]
fn list_favorites(state: State<AppDb>) -> Result<Vec<TrackRecord>, String> {
    with_db(&state, |db| db.list_favorites().map_err(|e| e.to_string()))
}

#[tauri::command]
fn record_playback(track_id: String, listened_ms: u64, completed: bool, state: State<AppDb>) -> Result<(), String> {
    let tid = parse_id(&track_id)?;
    with_db(&state, |db| db.record_playback(tid, listened_ms, completed).map_err(|e| e.to_string()))
}

#[tauri::command]
fn list_recent_history(limit: Option<usize>, state: State<AppDb>) -> Result<Vec<HistoryEntry>, String> {
    with_db(&state, |db| db.list_recent_history(limit.unwrap_or(50)).map_err(|e| e.to_string()))
}


#[tauri::command]
fn get_yt_embed_port() -> u16 {
    yt_proxy::start_embed_server()
}

#[tauri::command]
async fn fetch_lyrics(title: String, artist: String, duration_sec: Option<f64>) -> Result<Option<lyrics::LyricsResult>, String> {
    lyrics::fetch_lyrics(&title, &artist, duration_sec).await
}

#[tauri::command]
async fn audius_trending(genre: Option<String>, time: Option<String>, limit: Option<usize>) -> Result<Vec<audius::OnlineTrack>, String> {
    audius::fetch_trending(genre, time, limit.unwrap_or(25)).await
}

#[tauri::command]
async fn audius_search(query: String, sort_method: Option<String>, limit: Option<usize>) -> Result<Vec<audius::OnlineTrack>, String> {
    if query.trim().is_empty() {
        return Ok(Vec::new());
    }
    audius::search_online(&query, sort_method, limit.unwrap_or(25)).await
}

#[tauri::command]
async fn play_audius_track(
    track_id: String,
    stream_url: String,
    app: tauri::AppHandle,
    state: State<'_, AppAudio>,
) -> Result<String, String> {
    let cache_dir = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    let local_path = audius::ensure_cached_stream(&cache_dir, &track_id, &stream_url).await?;
    let path_str = local_path.to_string_lossy().into_owned();
    with_engine(&state, |e| {
        e.send(AudioCommand::PlayFile(local_path.clone()))
            .map_err(|err| err.to_string())
    })?;
    Ok(path_str)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let engine = match AudioEngine::new() {
        Ok(e) => Some(e),
        Err(err) => {
            eprintln!("[rustify] cảnh báo khởi tạo AudioEngine: {err}");
            None
        }
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let db = Database::open(&data_dir.join("rustify.db")).map_err(Box::new)?;
            app.manage(AppDb(Mutex::new(db)));
            Ok(())
        })
        .manage(AppAudio(Mutex::new(engine)))
        .invoke_handler(tauri::generate_handler![
            play_file, pause_audio, resume_audio, stop_audio, set_volume, seek_audio, get_playback_status,
            scan_library_folder, list_tracks, search_tracks,
            create_playlist, rename_playlist, delete_playlist, list_playlists,
            add_track_to_playlist, remove_track_from_playlist, list_playlist_tracks,
            toggle_favorite, list_favorites, record_playback, list_recent_history,
            get_yt_embed_port,
            fetch_lyrics,
            audius_trending, audius_search, play_audius_track,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
