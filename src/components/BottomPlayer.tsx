import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  ListMusic,
  Music,
} from "lucide-react";
import { usePlayerStore } from "../stores/playerStore";
import { audioApi } from "../services/tauri";

interface BottomPlayerProps {
  queueOpen: boolean;
  onToggleQueue: () => void;
  onNext: () => void;
  onPrev: () => void;
}

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function BottomPlayer({
  queueOpen,
  onToggleQueue,
  onNext,
  onPrev,
}: BottomPlayerProps) {
  const playbackState = usePlayerStore((s) => s.playbackState);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const volume = usePlayerStore((s) => s.volume);
  const positionMs = usePlayerStore((s) => s.positionMs);
  const setPlaybackState = usePlayerStore((s) => s.setPlaybackState);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const setPositionMs = usePlayerStore((s) => s.setPositionMs);

  const isPlaying = playbackState === "playing";
  const duration = currentTrack?.durationMs ?? 0;

  const togglePlay = () => {
    if (!currentTrack) return;
    if (isPlaying) {
      setPlaybackState("paused");
      void audioApi.pause().catch(console.error);
    } else {
      setPlaybackState("playing");
      void audioApi.resume().catch(console.error);
    }
  };

  const handleVolume = (next: number) => {
    setVolume(next);
    void audioApi.setVolume(next).catch(console.error);
  };

  const handleSeek = (nextMs: number) => {
    setPositionMs(nextMs);
    void audioApi.seek(Math.floor(nextMs)).catch(console.error);
  };

  return (
    <footer className="h-20 shrink-0 bg-[#13161c] border-t border-[#262b36] px-4 flex items-center justify-between gap-4">
      <div className="w-64 min-w-0 flex items-center gap-3">
        <div className="w-12 h-12 rounded-md bg-[#1f2430] border border-[#2d3340] flex items-center justify-center shrink-0 overflow-hidden">
          {currentTrack?.coverPath?.startsWith("http") ? (
            <img src={currentTrack.coverPath} alt="" className="w-full h-full object-cover" />
          ) : (
            <Music className="w-5 h-5 text-orange-400" />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-gray-100 truncate">
            {currentTrack ? currentTrack.title : "Chưa phát bài hát"}
          </p>
          <p className="text-xs text-gray-400 truncate">
            {currentTrack ? currentTrack.artist : "Chọn bài để bắt đầu"}
          </p>
        </div>
      </div>

      <div className="flex-1 max-w-xl flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-4">
          <button
            onClick={onPrev}
            disabled={!currentTrack}
            className="text-gray-400 hover:text-gray-100 disabled:opacity-40 cursor-pointer"
            title="Previous"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            onClick={togglePlay}
            disabled={!currentTrack}
            className="w-9 h-9 rounded-full bg-orange-500 hover:bg-orange-400 text-gray-950 flex items-center justify-center disabled:opacity-40 transition-colors cursor-pointer"
            title={isPlaying ? "Pause" : "Play"}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            onClick={onNext}
            disabled={!currentTrack}
            className="text-gray-400 hover:text-gray-100 disabled:opacity-40 cursor-pointer"
            title="Next"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        <div className="w-full flex items-center gap-2 text-[11px] text-gray-400 tabular-nums">
          <span className="w-9 text-right">{formatTime(positionMs)}</span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={Math.min(positionMs, duration || 100)}
            disabled={!currentTrack}
            onChange={(e) => handleSeek(Number(e.target.value))}
            className="flex-1 h-1 accent-orange-500 cursor-pointer disabled:opacity-40"
          />
          <span className="w-9">{formatTime(duration)}</span>
        </div>
      </div>

      <div className="w-56 flex items-center justify-end gap-3">
        <button
          onClick={onToggleQueue}
          className={`p-1.5 rounded-md transition-colors cursor-pointer ${
            queueOpen
              ? "text-orange-400 bg-orange-500/15"
              : "text-gray-400 hover:text-gray-100"
          }`}
          title="Queue"
        >
          <ListMusic className="w-4 h-4" />
        </button>

        <button
          onClick={() => handleVolume(volume > 0 ? 0 : 0.8)}
          className="text-gray-400 hover:text-gray-100 cursor-pointer"
          title="Mute / Unmute"
        >
          {volume === 0 ? (
            <VolumeX className="w-4 h-4" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </button>

        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => handleVolume(Number(e.target.value))}
          className="w-24 h-1 accent-orange-500 cursor-pointer"
        />
      </div>
    </footer>
  );
}
