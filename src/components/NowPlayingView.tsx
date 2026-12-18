import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  MoreHorizontal,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Clock,
  Heart,
  Disc3,
  MicVocal,
  Shuffle,
  Repeat,
  Repeat1,
  X,
} from "lucide-react";
import { audioApi, lyricsApi, type LyricsResult } from "../services/tauri";

interface LyricLine {
  time: number;
  text: string;
}

function cleanTitleForLyrics(raw: string): string {
  return raw
    .replace(/\([^)]*\)/g, " ")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\b(feat\.?|ft\.?)\s+[^-–]+/gi, " ")
    .replace(/[-–|].*?(remix|mix|live|cover|official|audio|video|mv|lyrics|vietsub).*$/gi, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const match = /^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\](.*)$/.exec(raw.trim());
    if (!match) continue;
    const min = Number(match[1]);
    const sec = Number(match[2]);
    const frac = match[3] ? Number(match[3].padEnd(3, "0")) / 1000 : 0;
    const text = match[4].trim();
    if (text) lines.push({ time: min * 60 + sec + frac, text });
  }
  return lines.sort((a, b) => a.time - b.time);
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export interface NowPlayingViewProps {
  title: string;
  artist: string;
  coverUrl?: string | null;
  sourceLabel?: string;
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
  isFavorite?: boolean;
  shuffle?: boolean;
  repeatMode?: "off" | "all" | "one";
  sleepRemainingSec: number | null;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleFavorite?: () => void;
  onToggleShuffle?: () => void;
  onCycleRepeat?: () => void;
  onSetSleepTimer: (minutes: number) => void;
  onClearSleepTimer: () => void;
}

export function NowPlayingView({
  title,
  artist,
  coverUrl,
  sourceLabel = "Đang phát từ Rustify",
  isPlaying,
  positionSec,
  durationSec,
  isFavorite = false,
  shuffle = false,
  repeatMode = "off",
  sleepRemainingSec,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleFavorite,
  onToggleShuffle,
  onCycleRepeat,
  onSetSleepTimer,
  onClearSleepTimer,
}: NowPlayingViewProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [lyricsExpanded, setLyricsExpanded] = useState(false);
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [loadingLyrics, setLoadingLyrics] = useState(false);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadingLyrics(true);
    lyricsApi
      .fetch(cleanTitleForLyrics(title) || title, artist, durationSec)
      .then((res) => {
        if (!cancelled) {
          if (res) setLyrics(res);
          else lyricsApi.fetch(cleanTitleForLyrics(title) || title, "", durationSec).then((r2) => !cancelled && setLyrics(r2)).catch(() => {});
        }
      })
      .catch(() => {
        if (!cancelled) setLyrics(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingLyrics(false);
      });
    return () => {
      cancelled = true;
    };
  }, [title, artist]);

  const syncedLines = useMemo(
    () => (lyrics?.syncedLyrics ? parseLrc(lyrics.syncedLyrics) : []),
    [lyrics?.syncedLyrics]
  );

  const activeIdx = useMemo(() => {
    if (!syncedLines.length) return -1;
    let idx = -1;
    for (let i = 0; i < syncedLines.length; i++) {
      if (positionSec >= syncedLines[i].time) idx = i;
      else break;
    }
    return idx;
  }, [syncedLines, positionSec]);

  useEffect(() => {
    if (lyricsExpanded && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [activeIdx, lyricsExpanded]);

  const remaining = Math.max(0, durationSec - positionSec);
  const progressPct = durationSec > 0 ? Math.min(100, (positionSec / durationSec) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col text-white select-none overflow-hidden"
      style={{
        background:
          "linear-gradient(180deg, #8c3d15 0%, #5c2810 42%, #2b1409 85%, #170c06 100%)",
      }}
    >
      {/* Top Bar */}
      <header className="relative flex items-center justify-between px-6 py-4 max-w-4xl w-full mx-auto">
        <button
          onClick={onClose}
          className="p-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
          title="Thu gọn"
        >
          <ChevronDown className="w-6 h-6" />
        </button>

        <div className="text-center">
          <p className="text-xs font-semibold tracking-wide text-white/90">{sourceLabel}</p>
          {sleepRemainingSec !== null && (
            <p className="text-[11px] text-orange-200 mt-0.5 flex items-center justify-center gap-1">
              <Clock className="w-3 h-3" />
              Hẹn giờ tắt: {fmtTime(sleepRemainingSec)}
            </p>
          )}
        </div>

        <button
          onClick={() => setMenuOpen((v) => !v)}
          className="p-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer"
          title="Tùy chọn & Hẹn giờ tắt"
        >
          <MoreHorizontal className="w-6 h-6" />
        </button>

        {/* Menu ••• chứa Hẹn giờ tắt */}
        {menuOpen && (
          <div className="absolute right-6 top-16 w-60 rounded-2xl bg-[#1b1714] border border-white/10 shadow-2xl p-2 z-20">
            <div className="px-3 py-2 flex items-center justify-between text-xs font-semibold text-orange-300 border-b border-white/10">
              <span className="flex items-center gap-1.5">
                <Clock className="w-4 h-4" /> Hẹn giờ tắt
              </span>
              {sleepRemainingSec !== null && (
                <span className="tabular-nums">{fmtTime(sleepRemainingSec)}</span>
              )}
            </div>
            <div className="py-1 space-y-0.5">
              {[15, 30, 45, 60].map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    onSetSleepTimer(m);
                    setMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm text-gray-200 hover:bg-white/10 cursor-pointer"
                >
                  Tắt sau {m} phút
                </button>
              ))}
              {sleepRemainingSec !== null && (
                <button
                  onClick={() => {
                    onClearSleepTimer();
                    setMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg text-sm text-red-400 hover:bg-red-500/15 cursor-pointer"
                >
                  Hủy hẹn giờ tắt
                </button>
              )}
            </div>
            <div className="border-t border-white/10 pt-1">
              <button
                onClick={() => {
                  setLyricsExpanded(true);
                  setMenuOpen(false);
                }}
                className="w-full text-left px-3 py-2 rounded-lg text-sm text-gray-200 hover:bg-white/10 flex items-center gap-2 cursor-pointer"
              >
                <MicVocal className="w-4 h-4 text-orange-400" /> Xem lời bài hát đầy đủ
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col justify-center max-w-md w-full mx-auto px-6 pb-4 gap-5 overflow-y-auto">
        {!lyricsExpanded ? (
          <>
            {/* Album Art */}
            <div className="aspect-square w-full max-w-[340px] mx-auto rounded-2xl overflow-hidden shadow-2xl bg-black/30 flex items-center justify-center">
              {coverUrl ? (
                <img src={coverUrl} alt={title} className="w-full h-full object-cover" />
              ) : (
                <Disc3 className="w-24 h-24 text-orange-300/80" />
              )}
            </div>

            {/* Title / Artist / Actions */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="min-w-0">
                <h1 className="text-2xl font-bold truncate">{title}</h1>
                <p className="text-sm text-white/75 truncate mt-0.5">{artist}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  className="p-2 rounded-full hover:bg-white/10 text-white/80 cursor-pointer"
                  title="Hẹn giờ tắt"
                >
                  <Clock className="w-5 h-5" />
                </button>
                {onToggleFavorite && (
                  <button
                    onClick={onToggleFavorite}
                    className={`p-2 rounded-full hover:bg-white/10 cursor-pointer ${
                      isFavorite ? "text-orange-400" : "text-white/80"
                    }`}
                    title="Yêu thích"
                  >
                    <Heart className={`w-5 h-5 ${isFavorite ? "fill-current" : ""}`} />
                  </button>
                )}
              </div>
            </div>

            {/* Progress Bar */}
            <div className="space-y-1.5">
              <input
                type="range"
                min={0}
                max={durationSec || 1}
                step={0.5}
                value={Math.min(positionSec, durationSec || 1)}
                onChange={(e) => audioApi.seek(Number(e.target.value) * 1000).catch(() => {})}
                className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-white bg-white/25"
                style={{
                  background: `linear-gradient(to right, #ffffff ${progressPct}%, rgba(255,255,255,0.25) ${progressPct}%)`,
                }}
              />
              <div className="flex justify-between text-[11px] text-white/70 tabular-nums">
                <span>{fmtTime(positionSec)}</span>
                <span>-{fmtTime(remaining)}</span>
              </div>
            </div>

            {/* Controls */}
            <div className="flex items-center justify-between px-2">
              <button
                onClick={onToggleShuffle}
                className={`p-2 cursor-pointer ${shuffle ? "text-orange-300" : "text-white/60 hover:text-white"}`}
                title="Phát ngẫu nhiên"
              >
                <Shuffle className="w-5 h-5" />
              </button>
              <button onClick={onPrev} className="p-2 text-white/90 hover:text-white cursor-pointer">
                <SkipBack className="w-8 h-8 fill-current" />
              </button>
              <button
                onClick={onTogglePlay}
                className="w-16 h-16 rounded-full bg-white text-[#1a0d07] flex items-center justify-center shadow-lg hover:scale-105 transition-transform cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-8 h-8 fill-current" />
                ) : (
                  <Play className="w-8 h-8 fill-current ml-1" />
                )}
              </button>
              <button onClick={onNext} className="p-2 text-white/90 hover:text-white cursor-pointer">
                <SkipForward className="w-8 h-8 fill-current" />
              </button>
              <button
                onClick={onCycleRepeat}
                className={`p-2 cursor-pointer ${
                  repeatMode !== "off" ? "text-orange-300" : "text-white/60 hover:text-white"
                }`}
                title="Lặp lại"
              >
                {repeatMode === "one" ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
              </button>
            </div>
          </>
        ) : (
          /* Chế độ Lời bài hát đầy đủ */
          <div className="flex-1 flex flex-col bg-[#b84a14] rounded-2xl p-5 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/15">
              <span className="text-sm font-bold">Lời bài hát</span>
              <button
                onClick={() => setLyricsExpanded(false)}
                className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto pt-4 space-y-3 pr-1">
              {loadingLyrics && <p className="text-sm text-white/80">Đang tải lời bài hát...</p>}
              {!loadingLyrics && syncedLines.length > 0 && syncedLines.map((line, i) => {
                const isActive = i === activeIdx;
                return (
                  <button
                    key={`${line.time}-${i}`}
                    ref={isActive ? activeLineRef : null}
                    onClick={() => audioApi.seek(line.time * 1000).catch(() => {})}
                    className={`block w-full text-left transition-all cursor-pointer leading-snug ${
                      isActive
                        ? "text-white font-bold text-xl"
                        : i < activeIdx
                        ? "text-white/45 text-lg hover:text-white/80"
                        : "text-white/75 text-lg hover:text-white"
                    }`}
                  >
                    {line.text}
                  </button>
                );
              })}
              {!loadingLyrics && syncedLines.length === 0 && lyrics?.plainLyrics && (
                <pre className="whitespace-pre-wrap font-sans text-base leading-relaxed text-white/95">
                  {lyrics.plainLyrics}
                </pre>
              )}
              {!loadingLyrics && !lyrics && (
                <p className="text-sm text-white/80">Chưa tìm thấy lời đồng bộ cho bài này trên LRCLIB.</p>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Thẻ Bản xem trước lời bài hát ở đáy (giống ảnh Spotify) */}
      {!lyricsExpanded && (
        <div className="max-w-md w-full mx-auto px-4 pb-4">
          <button
            onClick={() => setLyricsExpanded(true)}
            className="w-full text-left rounded-2xl bg-[#c25219] hover:bg-[#cf5b20] transition-colors p-4 shadow-xl cursor-pointer"
          >
            <p className="text-xs font-bold text-white mb-2">Bản xem trước lời bài hát</p>
            {loadingLyrics ? (
              <p className="text-sm text-white/80">Đang tìm lời bài hát...</p>
            ) : syncedLines.length > 0 ? (
              <div className="space-y-1">
                <p className="text-base font-bold text-white line-clamp-1">
                  {activeIdx >= 0 ? syncedLines[activeIdx].text : syncedLines[0].text}
                </p>
                {syncedLines[activeIdx + 1] && (
                  <p className="text-sm text-white/70 line-clamp-1">
                    {syncedLines[activeIdx + 1].text}
                  </p>
                )}
              </div>
            ) : lyrics?.plainLyrics ? (
              <p className="text-sm text-white/90 line-clamp-2">{lyrics.plainLyrics}</p>
            ) : (
              <p className="text-sm text-white/75">Nhấn để mở lời bài hát (LRCLIB)</p>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
