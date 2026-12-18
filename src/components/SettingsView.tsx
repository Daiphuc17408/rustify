import { Clock, MicVocal, Info, Disc3, Music2 } from "lucide-react";

interface SettingsViewProps {
  sleepRemainingSec: number | null;
  onSetSleepTimer: (minutes: number) => void;
  onClearSleepTimer: () => void;
  autoScrollLyrics: boolean;
  onToggleAutoScrollLyrics: () => void;
}

function fmt(sec: number): string {
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

export function SettingsView({ sleepRemainingSec, onSetSleepTimer, onClearSleepTimer, autoScrollLyrics, onToggleAutoScrollLyrics }: SettingsViewProps) {
  return (
    <div className="max-w-3xl w-full mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-100">Cài đặt</h2>
        <p className="text-sm text-gray-400 mt-1">Hẹn giờ tắt, lời bài hát đồng bộ và thông tin Rustify.</p>
      </div>
      <section className="bg-[#171a21] border border-[#262b36] rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5 text-orange-400" />
            <div>
              <h3 className="text-sm font-semibold text-gray-100">Hẹn giờ tắt nhạc</h3>
              <p className="text-xs text-gray-400">Tự động tạm dừng khi hết giờ.</p>
            </div>
          </div>
          {sleepRemainingSec !== null && (
            <span className="px-2.5 py-1 rounded-full bg-orange-500/15 text-orange-400 text-xs font-semibold tabular-nums">Còn {fmt(sleepRemainingSec)}</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {[15, 30, 45, 60].map((m) => (
            <button key={m} onClick={() => onSetSleepTimer(m)} className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#222631] hover:bg-orange-500/20 hover:text-orange-400 text-gray-200 border border-[#2e3442] cursor-pointer">{m} phút</button>
          ))}
          {sleepRemainingSec !== null && (
            <button onClick={onClearSleepTimer} className="px-3.5 py-2 rounded-lg text-xs font-medium bg-red-500/15 text-red-400 hover:bg-red-500/25 border border-red-500/30 cursor-pointer">Tắt hẹn giờ</button>
          )}
        </div>
      </section>
      <section className="bg-[#171a21] border border-[#262b36] rounded-xl p-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <MicVocal className="w-5 h-5 text-orange-400" />
          <div>
            <h3 className="text-sm font-semibold text-gray-100">Tự cuộn lời bài hát</h3>
            <p className="text-xs text-gray-400">Tự cuộn theo câu đang hát khi mở khung Lời (LRCLIB).</p>
          </div>
        </div>
        <button onClick={onToggleAutoScrollLyrics} className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${autoScrollLyrics ? "bg-orange-500/20 text-orange-400 border border-orange-500/40" : "bg-[#222631] text-gray-400 border border-[#2e3442]"}`}>
          {autoScrollLyrics ? "Đang bật" : "Đang tắt"}
        </button>
      </section>
      <section className="bg-[#171a21] border border-[#262b36] rounded-xl p-5 space-y-2.5">
        <div className="flex items-center gap-2.5"><Music2 className="w-5 h-5 text-orange-400" /><h3 className="text-sm font-semibold text-gray-100">Nguồn nhạc</h3></div>
        <p className="text-xs text-gray-400 leading-relaxed">Discover dùng <strong className="text-gray-200">Audius API v1</strong> (kho nhạc mở indie/VinaHouse/Remix). Với nhạc cá nhân trên máy, quét thư mục tại tab <strong className="text-gray-200">Home</strong>.</p>
      </section>
      <section className="bg-[#171a21] border border-[#262b36] rounded-xl p-5 flex items-center gap-3.5">
        <Disc3 className="w-8 h-8 text-orange-500 shrink-0" />
        <div className="text-xs text-gray-400 space-y-0.5">
          <p className="text-sm font-semibold text-gray-100 flex items-center gap-1.5">RUSTIFY v0.1.0 <Info className="w-3.5 h-3.5 text-gray-500" /></p>
          <p>Tauri v2 · Rust Audio Engine · SQLite FTS5 · Audius · LRCLIB</p>
        </div>
      </section>
    </div>
  );
}
