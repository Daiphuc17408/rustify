import { Heart, Play, Trash2 } from "lucide-react";
import type { PlaylistRecord, TrackRecord } from "../services/tauri";

interface TrackListProps {
  tracks: TrackRecord[];
  currentTrackPath?: string;
  favoriteIds: Set<string>;
  playlists: PlaylistRecord[];
  onPlay: (track: TrackRecord, list: TrackRecord[]) => void;
  onToggleFavorite: (trackId: string) => void;
  onAddToPlaylist?: (playlistId: string, trackId: string) => void;
  onRemoveFromPlaylist?: (trackId: string) => void;
}

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(totalSec / 60)}:${String(totalSec % 60).padStart(2, "0")}`;
}

export function TrackList({
  tracks,
  currentTrackPath,
  favoriteIds,
  playlists,
  onPlay,
  onToggleFavorite,
  onAddToPlaylist,
  onRemoveFromPlaylist,
}: TrackListProps) {
  if (tracks.length === 0) {
    return (
      <div className="bg-[#171a21] border border-[#262b36] rounded-xl px-4 py-8 text-center text-sm text-gray-400">
        Chưa có bài hát nào.
      </div>
    );
  }

  return (
    <div className="bg-[#171a21] border border-[#262b36] rounded-xl overflow-hidden divide-y divide-[#262b36]">
      {tracks.map((track) => {
        const active = currentTrackPath === track.path;
        const isFav = favoriteIds.has(track.id);
        return (
          <div
            key={track.id}
            className={`px-4 py-2.5 flex items-center justify-between gap-3 transition-colors ${
              active ? "bg-orange-500/10" : "hover:bg-[#1f2430]"
            }`}
          >
            <button
              onClick={() => onPlay(track, tracks)}
              className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
            >
              <Play
                className={`w-4 h-4 shrink-0 ${active ? "text-orange-400 fill-current" : "text-gray-400"}`}
              />
              <div className="min-w-0">
                <p className={`text-sm font-medium truncate ${active ? "text-orange-400" : "text-gray-100"}`}>
                  {track.title}
                </p>
                <p className="text-xs text-gray-400 truncate">
                  {track.artist} · {track.album} · {track.format.toUpperCase()}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => onToggleFavorite(track.id)}
                className={`p-1.5 rounded cursor-pointer ${
                  isFav ? "text-orange-400" : "text-gray-500 hover:text-gray-200"
                }`}
                title="Yêu thích"
              >
                <Heart className={`w-4 h-4 ${isFav ? "fill-current" : ""}`} />
              </button>

              {onAddToPlaylist && playlists.length > 0 && (
                <div className="relative flex items-center">
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const pid = e.target.value;
                      if (pid) onAddToPlaylist(pid, track.id);
                      e.target.value = "";
                    }}
                    className="bg-[#0f1115] border border-[#262b36] rounded px-1.5 py-1 text-[11px] text-gray-300 cursor-pointer"
                    title="Thêm vào playlist"
                  >
                    <option value="">+ Playlist</option>
                    {playlists.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {onRemoveFromPlaylist && (
                <button
                  onClick={() => onRemoveFromPlaylist(track.id)}
                  className="p-1.5 rounded text-gray-500 hover:text-red-400 cursor-pointer"
                  title="Gỡ khỏi playlist"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}

              <span className="w-11 text-right text-xs text-gray-400 tabular-nums">
                {formatTime(track.duration_ms)}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
