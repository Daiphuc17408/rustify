import { useEffect, useState } from "react";
import { Loader2, Music, Play, RefreshCw, Search } from "lucide-react";
import { audiusApi, type OnlineTrack } from "../services/tauri";

const GENRES = ["All", "Electronic", "Hip-Hop/Rap", "Lo-Fi", "Pop", "Rock", "R&B/Soul", "Ambient"];
const TIMES: { id: "week" | "month" | "allTime"; label: string }[] = [
  { id: "week", label: "Tuần này" }, { id: "month", label: "Tháng này" }, { id: "allTime", label: "Mọi lúc" },
];
const VIET = [
  { label: "VN Mới Nhất", query: "vietnam" }, { label: "V-Pop", query: "vpop" },
  { label: "VinaHouse", query: "vinahouse" }, { label: "Remix Việt", query: "remix viet" },
  { label: "Nhạc Trẻ", query: "nhac tre" }, { label: "Ballad Việt", query: "ballad viet" },
  { label: "Chill Việt", query: "chill viet" }, { label: "Lo-Fi Việt", query: "lofi vietnam" },
  { label: "Rap Việt", query: "rap viet" },
];
const fmt = (n: number) => n >= 1e6 ? `${(n/1e6).toFixed(1)}M` : n >= 1e3 ? `${(n/1e3).toFixed(1)}K` : String(n);

export function DiscoverView({ loadingTrackId, currentTitle, onPlayOnline }: {
  loadingTrackId: string | null; currentTitle?: string; onPlayOnline: (t: OnlineTrack, list: OnlineTrack[]) => void;
}) {
  const [genre, setGenre] = useState("All");
  const [timeRange, setTimeRange] = useState<"week" | "month" | "allTime">("week");
  const [vietQuery, setVietQuery] = useState<string | null>(null);
  const [sortMethod, setSortMethod] = useState<"recent" | "popular">("recent");
  const [query, setQuery] = useState("");
  const [tick, setTick] = useState(0);
  const [autoUpdate, setAutoUpdate] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [tracks, setTracks] = useState<OnlineTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    const q = query.trim() || vietQuery || "";
    const run = async () => {
      setLoading(true); setError(null);
      try {
        const res = q ? await audiusApi.search(q, sortMethod, 25) : await audiusApi.trending(genre, timeRange, 25);
        if (!cancel) {
          setTracks(res);
          const now = new Date();
          setLastUpdated(`${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`);
        }
      } catch (e) { if (!cancel) setError(String(e)); }
      finally { if (!cancel) setLoading(false); }
    };
    const tm = window.setTimeout(() => void run(), query.trim() ? 300 : 0);
    return () => { cancel = true; window.clearTimeout(tm); };
  }, [genre, timeRange, vietQuery, sortMethod, query, tick]);

  useEffect(() => {
    if (!autoUpdate) return;
    const id = window.setInterval(() => setTick((x) => x + 1), 10 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [autoUpdate]);

  const isSearch = Boolean(query.trim() || vietQuery);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold">Discover</h2>
          <p className="text-sm text-gray-400 mt-0.5">
            {vietQuery ? `Nhạc Việt (${sortMethod === "recent" ? "mới đăng nhất" : "phổ biến nhất"})` : "Trending mới nhất & kho Nhạc Việt live từ Audius"}
            {lastUpdated && <span className="ml-2 text-xs text-gray-500">· Cập nhật {lastUpdated}</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-60">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
            <input value={query} onChange={(e) => { setQuery(e.target.value); if (e.target.value.trim()) setVietQuery(null); }}
              placeholder="Tìm bài hát online..." className="w-full bg-[#171a21] border border-[#262b36] rounded-lg pl-9 pr-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-orange-500" />
          </div>
          <button onClick={() => setAutoUpdate((v) => !v)}
            className={`px-2.5 py-2 rounded-lg border text-[11px] font-medium cursor-pointer ${autoUpdate ? "bg-orange-500/15 border-orange-500/40 text-orange-300" : "bg-[#171a21] border-[#262b36] text-gray-400"}`}>
            Auto: {autoUpdate ? "ON" : "OFF"}
          </button>
          <button onClick={() => setTick((x) => x + 1)} disabled={loading}
            className="p-2 rounded-lg bg-[#171a21] border border-[#262b36] text-gray-300 hover:text-orange-400 cursor-pointer disabled:opacity-40">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {!query.trim() && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {GENRES.map((g) => (
                <button key={g} onClick={() => { setVietQuery(null); setGenre(g); }}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer ${!vietQuery && genre === g ? "bg-orange-500 text-gray-950" : "bg-[#171a21] border border-[#262b36] text-gray-300 hover:bg-[#1f2430]"}`}>{g}</button>
              ))}
            </div>
            <div className="flex gap-1 bg-[#171a21] border border-[#262b36] rounded-full p-0.5">
              {!isSearch ? TIMES.map((t) => (
                <button key={t.id} onClick={() => setTimeRange(t.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer ${timeRange === t.id ? "bg-orange-500 text-gray-950" : "text-gray-400"}`}>{t.label}</button>
              )) : (["recent", "popular"] as const).map((m) => (
                <button key={m} onClick={() => setSortMethod(m)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer ${sortMethod === m ? "bg-orange-500 text-gray-950" : "text-gray-400"}`}>{m === "recent" ? "Mới nhất" : "Phổ biến"}</button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-orange-400 mr-1">VN Live:</span>
            {VIET.map((p) => (
              <button key={p.query} onClick={() => setVietQuery(p.query)}
                className={`px-3 py-1 rounded-full text-xs font-medium cursor-pointer ${vietQuery === p.query ? "bg-orange-500 text-gray-950" : "bg-[#1d1915] border border-orange-500/30 text-orange-200 hover:bg-orange-500/15"}`}>{p.label}</button>
            ))}
          </div>
        </div>
      )}

      {error && <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3 text-xs text-red-300">{error}</div>}
      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-gray-400"><Loader2 className="w-4 h-4 animate-spin text-orange-400" />Đang cập nhật nhạc...</div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
          {tracks.map((track) => {
            const isL = loadingTrackId === track.id;
            const isA = currentTitle === track.title;
            return (
              <button key={track.id} onClick={() => onPlayOnline(track, tracks)}
                className={`group text-left bg-[#171a21] border rounded-xl p-2.5 cursor-pointer ${isA ? "border-orange-500/60 bg-orange-500/10" : "border-[#262b36] hover:bg-[#1f2430]"}`}>
                <div className="relative aspect-square bg-gradient-to-br from-[#232834] to-[#14171f] rounded-lg overflow-hidden bg-[#0f1115] mb-2.5 flex items-center justify-center">
                  {track.cover_url ? <img src={track.cover_url} alt={track.title} loading="lazy" onError={(e) => { e.currentTarget.style.display = "none"; }} className="relative z-10 w-full h-full object-cover" /> : <Music className="w-8 h-8 text-gray-600" />}
                  <div className={`w-9 h-9 rounded-full bg-orange-500 text-gray-950 flex items-center justify-center absolute right-2 bottom-2 shadow-lg transition-opacity ${isL || isA ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}>
                    {isL ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                  </div>
                </div>
                <p className={`text-sm font-medium truncate ${isA ? "text-orange-400" : "text-gray-100"}`}>{track.title}</p>
                <p className="text-xs text-gray-400 truncate mt-0.5">{track.artist}</p>
                <p className="text-[11px] text-gray-500 truncate mt-1">{track.genre} · {fmt(track.play_count)} plays</p>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
