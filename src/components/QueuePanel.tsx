import { Music } from "lucide-react";
import { usePlayerStore } from "../stores/playerStore";
import type { TrackSummary } from "../types/music";

interface QueuePanelProps {
  onSelectTrack: (track: TrackSummary) => void;
}

export function QueuePanel({ onSelectTrack }: QueuePanelProps) {
  const queue = usePlayerStore((s) => s.queue);
  const currentTrack = usePlayerStore((s) => s.currentTrack);

  return (
    <aside className="w-72 shrink-0 bg-[#13161c] border-l border-[#262b36] flex flex-col">
      <div className="px-4 py-4 border-b border-[#262b36]">
        <h2 className="text-sm font-semibold text-gray-100">Queue</h2>
        <p className="text-xs text-gray-400 mt-0.5">{queue.length} bài trong danh sách</p>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        {queue.length === 0 ? (
          <p className="text-xs text-gray-500 px-2 py-4">Danh sách phát đang trống.</p>
        ) : (
          queue.map((track) => {
            const active = currentTrack?.id === track.id;
            return (
              <button
                key={track.id}
                onClick={() => onSelectTrack(track)}
                className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center gap-2.5 transition-colors cursor-pointer ${
                  active ? "bg-orange-500/15" : "hover:bg-[#1d212b]"
                }`}
              >
                <div className="w-8 h-8 rounded bg-[#1f2430] flex items-center justify-center shrink-0 overflow-hidden">
                  {track.coverPath?.startsWith("http") ? (
                    <img src={track.coverPath} alt="" loading="lazy" className="w-full h-full object-cover" />
                  ) : (
                    <Music className={`w-3.5 h-3.5 ${active ? "text-orange-400" : "text-gray-400"}`} />
                  )}
                </div>
                <div className="min-w-0">
                  <p
                    className={`text-xs font-medium truncate ${
                      active ? "text-orange-400" : "text-gray-200"
                    }`}
                  >
                    {track.title}
                  </p>
                  <p className="text-[11px] text-gray-400 truncate">{track.artist}</p>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
