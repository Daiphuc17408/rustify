import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Play, Search, KeyRound, Link2, Video, Loader2 } from "lucide-react";

interface YtResult {
  videoId: string;
  title: string;
  channel: string;
  thumbnail: string;
}

function parseYouTubeUrl(input: string): { kind: "video" | "playlist"; id: string } | null {
  const s = input.trim();
  if (!s) return null;
  // Playlist URL
  const pl = /[?&]list=([a-zA-Z0-9_-]+)/.exec(s);
  if (pl && s.includes("playlist")) return { kind: "playlist", id: pl[1] };
  // Video URL or youtu.be
  const v = /(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{11})/.exec(s);
  if (v) return { kind: "video", id: v[1] };
  // Raw 11-char ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return { kind: "video", id: s };
  if (pl) return { kind: "playlist", id: pl[1] };
  return null;
}

const KEY_STORAGE = "rustify_youtube_api_key";

export function YouTubeView() {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(KEY_STORAGE) ?? "");
  const [keyInput, setKeyInput] = useState(() => localStorage.getItem(KEY_STORAGE) ?? "");
  const [showKeyBox, setShowKeyBox] = useState(false);

  const [urlInput, setUrlInput] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<YtResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [embedPort, setEmbedPort] = useState<number | null>(null);
  useEffect(() => { invoke<number>("get_yt_embed_port").then(setEmbedPort).catch(() => {}); }, []);
  const [activeEmbed, setActiveEmbed] = useState<{ kind: "video" | "playlist"; id: string; title?: string } | null>(null);

  const saveKey = () => {
    const k = keyInput.trim();
    localStorage.setItem(KEY_STORAGE, k);
    setApiKey(k);
    setShowKeyBox(false);
  };

  const handlePlayUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = parseYouTubeUrl(urlInput);
    if (!parsed) {
      setError("Link hoặc ID YouTube không hợp lệ. Ví dụ: https://www.youtube.com/watch?v=... hoặc https://www.youtube.com/playlist?list=...");
      return;
    }
    setActiveEmbed({ ...parsed, title: "Đang phát từ link YouTube" });
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    if (!apiKey.trim()) {
      setShowKeyBox(true);
      setError("Để tìm kiếm trực tiếp trên YouTube, hãy nhập YouTube Data API v3 Key (miễn phí). Hoặc dán link YouTube ở ô bên trên để phát ngay.");
      return;
    }
    setSearching(true);
    setError(null);
    try {
      const url = new URL("https://youtube.googleapis.com/youtube/v3/search");
      url.searchParams.set("part", "snippet");
      url.searchParams.set("type", "video");
      url.searchParams.set("videoCategoryId", "10");
      url.searchParams.set("videoEmbeddable", "true"); // Music
      url.searchParams.set("maxResults", "12");
      url.searchParams.set("q", query.trim());
      url.searchParams.set("key", apiKey.trim());
      const res = await fetch(url.toString());
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error?.message || `HTTP ${res.status}`);
      }
      const items: YtResult[] = (data.items ?? [])
        .filter((it: { id?: { videoId?: string } }) => it.id?.videoId)
        .map((it: { id: { videoId: string }; snippet: { title: string; channelTitle: string; thumbnails?: { medium?: { url?: string } } } }) => ({
          videoId: it.id.videoId,
          title: it.snippet.title,
          channel: it.snippet.channelTitle,
          thumbnail: it.snippet.thumbnails?.medium?.url ?? "",
        }));
      setResults(items);
    } catch (err) {
      setError(`Lỗi YouTube API: ${String(err)}`);
    } finally {
      setSearching(false);
    }
  };

  const embedSrc = activeEmbed && embedPort
    ? activeEmbed.kind === "playlist"
      ? `http://127.0.0.1:${embedPort}/embed?list=${activeEmbed.id}`
      : `http://127.0.0.1:${embedPort}/embed?v=${activeEmbed.id}`
    : null;
  const externalUrl = activeEmbed
    ? activeEmbed.kind === "playlist"
      ? `https://www.youtube.com/playlist?list=${activeEmbed.id}`
      : `https://www.youtube.com/watch?v=${activeEmbed.id}`
    : null;

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Video className="w-6 h-6 text-red-500" />
          <div>
            <h2 className="text-2xl font-bold text-gray-100">YouTube Music (Chính thức)</h2>
            <p className="text-xs text-gray-400">Phát bằng trình nhúng IFrame chính thức của YouTube.</p>
          </div>
        </div>
        <button
          onClick={() => setShowKeyBox((v) => !v)}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[#1d212b] hover:bg-[#262b36] text-gray-200 border border-[#2e3442] flex items-center gap-1.5 cursor-pointer"
        >
          <KeyRound className="w-3.5 h-3.5 text-orange-400" />
          {apiKey ? "Đã gắn API Key" : "Thêm YouTube API Key"}
        </button>
      </div>

      {showKeyBox && (
        <div className="bg-[#171a21] border border-[#262b36] rounded-xl p-4 space-y-2.5">
          <p className="text-xs text-gray-300">
            Nhập <strong>YouTube Data API v3 Key</strong> (tạo miễn phí trên Google Cloud Console, lưu cục bộ trên máy bạn):
          </p>
          <div className="flex gap-2">
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="AIzaSy..."
              className="flex-1 bg-[#101318] border border-[#262b36] rounded-lg px-3 py-2 text-xs text-gray-100 focus:outline-none focus:border-orange-500"
            />
            <button onClick={saveKey} className="px-4 py-2 rounded-lg text-xs font-semibold bg-orange-500 hover:bg-orange-600 text-white cursor-pointer">
              Lưu Key
            </button>
          </div>
        </div>
      )}

      {/* Dán link YouTube phát ngay (không cần API key) */}
      <form onSubmit={handlePlayUrl} className="flex gap-2">
        <div className="relative flex-1">
          <Link2 className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Dán link bài hát / Playlist YouTube để phát ngay..."
            className="w-full bg-[#171a21] border border-[#262b36] rounded-lg pl-9 pr-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-orange-500"
          />
        </div>
        <button type="submit" className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#262b36] hover:bg-orange-500 text-white flex items-center gap-1.5 cursor-pointer transition-colors">
          <Play className="w-4 h-4" /> Phát link
        </button>
      </form>

      {/* Tìm kiếm qua YouTube Data API v3 */}
      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm bài hát Việt trên YouTube (vd: JustaTee, Sơn Tùng, HIEUTHUHAI...)"
            className="w-full bg-[#171a21] border border-[#262b36] rounded-lg pl-9 pr-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-orange-500"
          />
        </div>
        <button type="submit" disabled={searching} className="px-4 py-2 rounded-lg text-sm font-semibold bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white flex items-center gap-1.5 cursor-pointer">
          {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          Tìm
        </button>
      </form>

      {error && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">{error}</p>}

      {/* Trình phát nhúng chính thức */}
      {embedSrc && (
        <div className="bg-[#171a21] border border-[#262b36] rounded-xl overflow-hidden">
          <div className="aspect-video w-full bg-black">
            <iframe
              src={embedSrc}
              title={activeEmbed?.title ?? "YouTube Player"}
              className="w-full h-full border-0"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
          {activeEmbed?.title && (
            <div className="px-4 py-2.5 flex items-center justify-between gap-3"><span className="text-sm font-medium text-gray-200 truncate">{activeEmbed.title}</span>{externalUrl && <a href={externalUrl} target="_blank" rel="noopener" className="shrink-0 text-xs text-orange-400 hover:underline">Mở trên YouTube</a>}</div>
          )}
        </div>
      )}

      {/* Lưới kết quả */}
      {results.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {results.map((r) => (
            <button
              key={r.videoId}
              onClick={() => setActiveEmbed({ kind: "video", id: r.videoId, title: `${r.title} — ${r.channel}` })}
              className="text-left bg-[#171a21] border border-[#262b36] hover:border-orange-500/60 rounded-xl overflow-hidden transition-colors cursor-pointer group"
            >
              <div className="aspect-video bg-black overflow-hidden">
                {r.thumbnail && <img src={r.thumbnail} alt={r.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />}
              </div>
              <div className="p-3 space-y-1">
                <p className="text-xs font-semibold text-gray-100 line-clamp-2">{r.title}</p>
                <p className="text-[11px] text-gray-400 truncate">{r.channel}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
