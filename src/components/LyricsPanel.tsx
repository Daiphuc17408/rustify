import { useEffect, useMemo, useRef, useState } from "react";
import { X, MicVocal, Search, Loader2 } from "lucide-react";
import { audioApi, lyricsApi, type LyricsResult } from "../services/tauri";

interface LyricLine { time: number; text: string; }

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

interface LyricsPanelProps {
  title: string;
  artist: string;
  durationSec: number;
  positionSec: number;
  autoScroll: boolean;
  onClose: () => void;
}

export function LyricsPanel({ title, artist, durationSec, positionSec, autoScroll, onClose }: LyricsPanelProps) {
  const [lyrics, setLyrics] = useState<LyricsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualQuery, setManualQuery] = useState(title);
  const activeRef = useRef<HTMLButtonElement | null>(null);

  const loadLyrics = async (qTitle: string, qArtist: string, dur?: number) => {
    if (!qTitle.trim()) { setLyrics(null); return; }
    setLoading(true);
    setError(null);
    try {
      setLyrics(await lyricsApi.fetch(qTitle, qArtist, dur));
    } catch (e) {
      setError(String(e));
      setLyrics(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setManualQuery(title);
    void loadLyrics(title, artist, durationSec);
  }, [title, artist]);

  const syncedLines = useMemo(() => (lyrics?.syncedLyrics ? parseLrc(lyrics.syncedLyrics) : []), [lyrics?.syncedLyrics]);
  const activeIdx = useMemo(() => {
    let idx = -1;
    for (let i = 0; i < syncedLines.length; i++) {
      if (positionSec >= syncedLines[i].time) idx = i; else break;
    }
    return idx;
  }, [syncedLines, positionSec]);

  useEffect(() => {
    if (autoScroll && activeRef.current) activeRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [activeIdx, autoScroll]);

  return (
    <aside className="w-80 shrink-0 bg-[#13161c] border-l border-[#262b36] flex flex-col">
      <div className="px-4 py-3 border-b border-[#262b36] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MicVocal className="w-4 h-4 text-orange-400" />
          <span className="text-sm font-semibold text-gray-100">Lời bài hát</span>
        </div>
        <button onClick={onClose} className="p-1 text-gray-400 hover:text-gray-100 cursor-pointer"><X className="w-4 h-4" /></button>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); void loadLyrics(manualQuery, "", durationSec); }} className="p-3 border-b border-[#262b36] flex gap-2">
        <input value={manualQuery} onChange={(e) => setManualQuery(e.target.value)} placeholder="Tìm lại tên bài..." className="flex-1 bg-[#1b1f27] border border-[#262b36] rounded-lg px-2.5 py-1.5 text-xs text-gray-100 focus:outline-none focus:border-orange-500" />
        <button type="submit" className="px-2.5 py-1.5 bg-[#262b36] hover:bg-orange-500/20 hover:text-orange-400 text-gray-200 rounded-lg cursor-pointer"><Search className="w-3.5 h-3.5" /></button>
      </form>
      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-2.5">
        {loading && <div className="flex items-center gap-2 text-xs text-gray-400 justify-center py-8"><Loader2 className="w-4 h-4 animate-spin text-orange-400" /><span>Đang tải lời...</span></div>}
        {!loading && error && <p className="text-xs text-red-400 text-center py-6">{error}</p>}
        {!loading && !error && !lyrics && <p className="text-xs text-gray-400 text-center py-8">Chưa tìm thấy lời trên LRCLIB. Hãy bỏ bớt chữ thừa (Remix/Official) ở ô trên rồi tìm lại.</p>}
        {!loading && lyrics?.instrumental && <p className="text-xs text-gray-400 text-center py-8">Bản nhạc không lời.</p>}
        {!loading && syncedLines.map((line, i) => (
          <button key={`${line.time}-${i}`} ref={i === activeIdx ? activeRef : null} onClick={() => void audioApi.seek(line.time).catch(() => {})}
            className={`block w-full text-left transition-all cursor-pointer rounded px-2 py-1 ${i === activeIdx ? "text-orange-400 font-bold text-base bg-orange-500/10" : i < activeIdx ? "text-gray-500 text-sm hover:text-gray-300" : "text-gray-300 text-sm hover:text-gray-100"}`}>
            {line.text}
          </button>
        ))}
        {!loading && syncedLines.length === 0 && lyrics?.plainLyrics && <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-gray-300">{lyrics.plainLyrics}</pre>}
      </div>
    </aside>
  );
}
