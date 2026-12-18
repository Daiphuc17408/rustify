import { invoke } from "@tauri-apps/api/core";
import type { PlaybackState } from "../types/music";

export interface PlaybackStatus {
  state: PlaybackState;
  position_ms: number;
  duration_ms: number;
  volume: number;
}

export interface TrackRecord {
  id: string;
  title: string;
  artist: string;
  album: string;
  path: string;
  duration_ms: number;
  format: string;
  cover_path: string | null;
}

export interface ScanReport {
  scanned: number;
  imported: number;
  failed: number;
}

export interface PlaylistRecord {
  id: string;
  name: string;
  description: string;
  track_count: number;
}

export interface HistoryEntry {
  track: TrackRecord;
  played_at: number;
  listened_ms: number;
  completed: boolean;
}

export const audioApi = {
  playFile: (path: string) => invoke<void>("play_file", { path }),
  pause: () => invoke<void>("pause_audio"),
  resume: () => invoke<void>("resume_audio"),
  stop: () => invoke<void>("stop_audio"),
  setVolume: (volume: number) => invoke<void>("set_volume", { volume }),
  seek: (positionMs: number) => invoke<void>("seek_audio", { positionMs }),
  getStatus: () => invoke<PlaybackStatus>("get_playback_status"),
};

export const libraryApi = {
  scanFolder: (folder: string) => invoke<ScanReport>("scan_library_folder", { folder }),
  listTracks: () => invoke<TrackRecord[]>("list_tracks"),
  searchTracks: (query: string, limit = 50) =>
    invoke<TrackRecord[]>("search_tracks", { query, limit }),
  createPlaylist: (name: string, description = "") =>
    invoke<string>("create_playlist", { name, description }),
  renamePlaylist: (playlistId: string, newName: string) =>
    invoke<void>("rename_playlist", { playlistId, newName }),
  deletePlaylist: (playlistId: string) =>
    invoke<void>("delete_playlist", { playlistId }),
  listPlaylists: () => invoke<PlaylistRecord[]>("list_playlists"),
  addTrackToPlaylist: (playlistId: string, trackId: string) =>
    invoke<void>("add_track_to_playlist", { playlistId, trackId }),
  removeTrackFromPlaylist: (playlistId: string, trackId: string) =>
    invoke<void>("remove_track_from_playlist", { playlistId, trackId }),
  listPlaylistTracks: (playlistId: string) =>
    invoke<TrackRecord[]>("list_playlist_tracks", { playlistId }),
  toggleFavorite: (trackId: string) => invoke<boolean>("toggle_favorite", { trackId }),
  listFavorites: () => invoke<TrackRecord[]>("list_favorites"),
  recordPlayback: (trackId: string, listenedMs: number, completed: boolean) =>
    invoke<void>("record_playback", { trackId, listenedMs, completed }),
  listRecentHistory: (limit = 50) =>
    invoke<HistoryEntry[]>("list_recent_history", { limit }),
};

export interface OnlineTrack {
  id: string;
  title: string;
  artist: string;
  genre: string;
  duration_ms: number;
  cover_url: string | null;
  stream_url: string;
  play_count: number;
}

export const audiusApi = {
  trending: (genre = "All", time: "week" | "month" | "allTime" = "week", limit = 25) =>
    invoke<OnlineTrack[]>("audius_trending", { genre: genre === "All" ? null : genre, time, limit }),
  search: (query: string, sortMethod: "recent" | "popular" | "relevant" = "recent", limit = 25) =>
    invoke<OnlineTrack[]>("audius_search", { query, sortMethod, limit }),
  playTrack: (trackId: string, streamUrl: string) =>
    invoke<string>("play_audius_track", { trackId, streamUrl }),
};


export interface LyricsResult {
  trackName: string;
  artistName: string;
  syncedLyrics: string | null;
  plainLyrics: string | null;
  instrumental: boolean;
}

export const lyricsApi = {
  fetch: (title: string, artist: string, durationSec?: number | null) =>
    invoke<LyricsResult | null>("fetch_lyrics", {
      title,
      artist,
      durationSec: durationSec ?? null,
    }),
};
