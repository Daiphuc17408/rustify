import { useCallback, useEffect, useState } from "react";
import { FolderSearch, Heart, History, Plus, Search, Trash2 } from "lucide-react";
import { Sidebar, type NavTab } from "./components/Sidebar";
import { BottomPlayer } from "./components/BottomPlayer";
import { QueuePanel } from "./components/QueuePanel";
import { SettingsView } from "./components/SettingsView";
import { YouTubeView } from "./components/YouTubeView";
import { LyricsPanel } from "./components/LyricsPanel";
import { NowPlayingView } from "./components/NowPlayingView";
import { TrackList } from "./components/TrackList";
import { DiscoverView } from "./components/DiscoverView";
import { SplashScreen } from "./components/SplashScreen";
import { usePlayerStore } from "./stores/playerStore";
import {
  audiusApi,
  audioApi,
  libraryApi,
  type HistoryEntry,
  type PlaylistRecord,
  type OnlineTrack,
  type TrackRecord,
} from "./services/tauri";
import type { TrackSummary } from "./types/music";

function toSummary(t: TrackRecord): TrackSummary {
  return {
    id: t.path,
    title: t.title,
    artist: t.artist,
    album: t.album,
    durationMs: t.duration_ms,
    coverPath: t.cover_path,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>("discover");
  const [queueOpen, setQueueOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);
  const [folderInput, setFolderInput] = useState("/home/phuc/Music");
  const [scanMsg, setScanMsg] = useState<string | null>(null);
  const [loadingOnlineId, setLoadingOnlineId] = useState<string | null>(null);
  const [tracks, setTracks] = useState<TrackRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<TrackRecord[]>([]);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());
  const [favorites, setFavorites] = useState<TrackRecord[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistRecord[]>([]);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<TrackRecord[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const positionMs = usePlayerStore((s) => s.positionMs);
  const sleepEndAt = usePlayerStore((s) => s.sleepEndAt);
  const setSleepTimerFn = usePlayerStore((s) => s.setSleepTimer);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [autoScrollLyrics, setAutoScrollLyrics] = useState(true);
  const [nowTick, setNowTick] = useState(Date.now());
  const sleepRemainingSec =
    sleepEndAt && sleepEndAt > nowTick ? Math.ceil((sleepEndAt - nowTick) / 1000) : null;

  useEffect(() => {
    if (!sleepEndAt) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowTick(t);
      if (t >= sleepEndAt) {
        setSleepTimerFn(null);
        audioApi.pause().catch(() => {});
        usePlayerStore.getState().setPlaybackState("paused");
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepEndAt, setSleepTimerFn]);
  const playbackState = usePlayerStore((s) => s.playbackState);
  const queue = usePlayerStore((s) => s.queue);
  const setQueue = usePlayerStore((s) => s.setQueue);
  const setCurrentTrack = usePlayerStore((s) => s.setCurrentTrack);
  const setPlaybackState = usePlayerStore((s) => s.setPlaybackState);
  const setPositionMs = usePlayerStore((s) => s.setPositionMs);

  const refreshLibrary = useCallback(async () => {
    try {
      const [all, favs, pls, hist] = await Promise.all([
        libraryApi.listTracks(),
        libraryApi.listFavorites(),
        libraryApi.listPlaylists(),
        libraryApi.listRecentHistory(20),
      ]);
      setTracks(all);
      setFavorites(favs);
      setFavoriteIds(new Set(favs.map((t) => t.id)));
      setPlaylists(pls);
      setHistory(hist);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  useEffect(() => {
    if (!selectedPlaylistId) {
      setPlaylistTracks([]);
      return;
    }
    void libraryApi
      .listPlaylistTracks(selectedPlaylistId)
      .then(setPlaylistTracks)
      .catch(console.error);
  }, [selectedPlaylistId]);

  useEffect(() => {
    if (playbackState !== "playing") return;
    const timer = window.setInterval(async () => {
      try {
        const status = await audioApi.getStatus();
        setPositionMs(status.position_ms);
        if (status.duration_ms > 0 && currentTrack && currentTrack.durationMs !== status.duration_ms) {
          setCurrentTrack({ ...currentTrack, durationMs: status.duration_ms });
        }
        if (status.state !== playbackState) {
          setPlaybackState(status.state);
          if (status.state === "stopped" && playbackState === "playing") {
            stepTrack(1, true);
          }
        }
      } catch {
        // ignore transient error
      }
    }, 300);
    return () => window.clearInterval(timer);
  }, [playbackState, currentTrack, setCurrentTrack, setPlaybackState, setPositionMs]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }
    const t = window.setTimeout(() => {
      void libraryApi.searchTracks(q, 50).then(setSearchResults).catch(console.error);
    }, 150);
    return () => window.clearTimeout(t);
  }, [searchQuery]);

  const handleScan = async () => {
    const target = folderInput.trim();
    if (!target) return;
    setScanMsg("Đang quét thư mục...");
    try {
      const report = await libraryApi.scanFolder(target);
      setScanMsg(`Đã quét ${report.scanned} file · nhập ${report.imported} · lỗi ${report.failed}`);
      await refreshLibrary();
    } catch (err) {
      setScanMsg(String(err));
    }
  };


  const playOnlineTrack = async (track: OnlineTrack, list?: OnlineTrack[]) => {
    setLoadingOnlineId(track.id);
    try {
      const cachedPath = await audiusApi.playTrack(track.id, track.stream_url);
      const summary: TrackSummary = {
        id: cachedPath,
        title: track.title,
        artist: track.artist,
        album: track.genre,
        durationMs: track.duration_ms,
        coverPath: track.cover_url,
      };
      setCurrentTrack(summary);
      setPlaybackState("playing");
      if (list) {
        setQueue(
          list.map((item) => ({
            id: item.stream_url,
            title: item.title,
            artist: item.artist,
            album: item.genre,
            durationMs: item.duration_ms,
            coverPath: item.cover_url,
          }))
        );
      }
    } catch (err) {
      setScanMsg(String(err));
    } finally {
      setLoadingOnlineId(null);
    }
  };

  const playTrack = async (track: TrackRecord, contextList?: TrackRecord[]) => {
    try {
      await audioApi.playFile(track.path);
      setCurrentTrack(toSummary(track));
      setPlaybackState("playing");
      if (contextList) setQueue(contextList.map(toSummary));
      await libraryApi.recordPlayback(track.id, 0, false);
      setHistory(await libraryApi.listRecentHistory(20));
    } catch (err) {
      setScanMsg(String(err));
    }
  };

  const playFromQueue = async (item: TrackSummary) => {
    try {
      if (item.id.startsWith("http")) {
        const match = item.id.match(/\/tracks\/([^/]+)\/stream/);
        const tid = match ? match[1] : item.title;
        const cached = await audiusApi.playTrack(tid, item.id);
        setCurrentTrack({ ...item, id: cached });
      } else {
        await audioApi.playFile(item.id);
        setCurrentTrack(item);
      }
      setPlaybackState("playing");
    } catch (err) {
      setScanMsg(String(err));
    }
  };

  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeatMode = usePlayerStore((s) => s.repeatMode);

  const stepTrack = (delta: number, auto = false) => {
    if (!currentTrack || queue.length === 0) return;
    if (auto && repeatMode === "one") {
      void playFromQueue(currentTrack);
      return;
    }
    if (!currentTrack) return;
            const idx = queue.findIndex((t) => t.id === currentTrack.id);
    if (shuffle && queue.length > 1) {
      let rand = idx;
      while (rand === idx) rand = Math.floor(Math.random() * queue.length);
      void playFromQueue(queue[rand]);
      return;
    }
    const nextIdx = idx + delta;
    if (nextIdx >= queue.length) {
      if (repeatMode === "all" || !auto) {
        void playFromQueue(queue[0]);
      }
      return;
    }
    if (nextIdx < 0) {
      void playFromQueue(queue[queue.length - 1]);
      return;
    }
    void playFromQueue(queue[nextIdx]);
  };

  const handleToggleFavorite = async (trackId: string) => {
    await libraryApi.toggleFavorite(trackId);
    await refreshLibrary();
  };

  const handleCreatePlaylist = async () => {
    const name = newPlaylistName.trim();
    if (!name) return;
    const id = await libraryApi.createPlaylist(name);
    setNewPlaylistName("");
    setSelectedPlaylistId(id);
    await refreshLibrary();
  };

  const handleDeletePlaylist = async (id: string) => {
    await libraryApi.deletePlaylist(id);
    if (selectedPlaylistId === id) setSelectedPlaylistId(null);
    await refreshLibrary();
  };

  const handleAddToPlaylist = async (playlistId: string, trackId: string) => {
    await libraryApi.addTrackToPlaylist(playlistId, trackId);
    await refreshLibrary();
    if (selectedPlaylistId === playlistId) {
      setPlaylistTracks(await libraryApi.listPlaylistTracks(playlistId));
    }
  };

  const handleRemoveFromPlaylist = async (trackId: string) => {
    if (!selectedPlaylistId) return;
    await libraryApi.removeTrackFromPlaylist(selectedPlaylistId, trackId);
    setPlaylistTracks(await libraryApi.listPlaylistTracks(selectedPlaylistId));
    await refreshLibrary();
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#0f1115] text-gray-100">
      {showSplash && <SplashScreen onDone={() => setShowSplash(false)} />}
      <div className="flex-1 min-h-0 flex">
        <Sidebar activeTab={activeTab} onSelectTab={setActiveTab} />
        <main className="flex-1 min-w-0 overflow-y-auto p-6">
          <div className="w-full space-y-6">
            {activeTab === "discover" && (
              <DiscoverView
                loadingTrackId={loadingOnlineId}
                currentTitle={currentTrack?.title}
                onPlayOnline={(t, list) => void playOnlineTrack(t, list)}
              />
            )}
            {activeTab === "home" && (
              <>
                <div>
                  <h2 className="text-2xl font-bold">Home</h2>
                  <p className="text-sm text-gray-400 mt-1">
                    {tracks.length} bài trong thư viện · {favorites.length} yêu thích · {playlists.length} playlist
                  </p>
                </div>
                <div className="bg-[#171a21] border border-[#262b36] rounded-xl p-4 space-y-2.5">
                  <label className="text-xs font-medium text-gray-400 flex items-center gap-1.5">
                    <FolderSearch className="w-4 h-4 text-orange-400" />
                    Quét thư mục nhạc local
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={folderInput}
                      onChange={(e) => setFolderInput(e.target.value)}
                      className="flex-1 bg-[#0f1115] border border-[#262b36] rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-orange-500"
                    />
                    <button
                      onClick={() => void handleScan()}
                      className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-gray-950 text-sm font-medium cursor-pointer"
                    >
                      Quét ngay
                    </button>
                  </div>
                  {scanMsg && <p className="text-xs text-gray-300">{scanMsg}</p>}
                </div>
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-gray-300 flex items-center gap-2">
                    <History className="w-4 h-4 text-orange-400" />
                    Nghe gần đây
                  </h3>
                  <TrackList
                    tracks={history.slice(0, 8).map((h) => h.track)}
                    currentTrackPath={currentTrack?.id}
                    favoriteIds={favoriteIds}
                    playlists={playlists}
                    onPlay={(t, list) => void playTrack(t, list)}
                    onToggleFavorite={(id) => void handleToggleFavorite(id)}
                    onAddToPlaylist={(pid, tid) => void handleAddToPlaylist(pid, tid)}
                  />
                </div>
              </>
            )}
            {activeTab === "search" && (
              <>
                <h2 className="text-2xl font-bold">Search</h2>
                <div className="relative">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm bài hát, nghệ sĩ, album (có dấu hoặc không dấu)..."
                    className="w-full bg-[#171a21] border border-[#262b36] rounded-lg pl-9 pr-3 py-2.5 text-sm text-gray-100 focus:outline-none focus:border-orange-500"
                  />
                </div>
                <TrackList
                  tracks={searchResults}
                  currentTrackPath={currentTrack?.id}
                  favoriteIds={favoriteIds}
                  playlists={playlists}
                  onPlay={(t, list) => void playTrack(t, list)}
                  onToggleFavorite={(id) => void handleToggleFavorite(id)}
                  onAddToPlaylist={(pid, tid) => void handleAddToPlaylist(pid, tid)}
                />
              </>
            )}
            {activeTab === "library" && (
              <>
                <h2 className="text-2xl font-bold">Library ({tracks.length})</h2>
                <TrackList
                  tracks={tracks}
                  currentTrackPath={currentTrack?.id}
                  favoriteIds={favoriteIds}
                  playlists={playlists}
                  onPlay={(t, list) => void playTrack(t, list)}
                  onToggleFavorite={(id) => void handleToggleFavorite(id)}
                  onAddToPlaylist={(pid, tid) => void handleAddToPlaylist(pid, tid)}
                />
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-gray-300 flex items-center gap-2">
                    <Heart className="w-4 h-4 text-orange-400 fill-current" />
                    Yêu thích ({favorites.length})
                  </h3>
                  <TrackList
                    tracks={favorites}
                    currentTrackPath={currentTrack?.id}
                    favoriteIds={favoriteIds}
                    playlists={playlists}
                    onPlay={(t, list) => void playTrack(t, list)}
                    onToggleFavorite={(id) => void handleToggleFavorite(id)}
                  />
                </div>
              </>
            )}
            {activeTab === "playlists" && (
              <>
                <h2 className="text-2xl font-bold">Playlists</h2>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    placeholder="Tên playlist mới..."
                    className="flex-1 bg-[#171a21] border border-[#262b36] rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:border-orange-500"
                  />
                  <button
                    onClick={() => void handleCreatePlaylist()}
                    className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-gray-950 text-sm font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Tạo
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {playlists.map((pl) => (
                    <div
                      key={pl.id}
                      onClick={() => setSelectedPlaylistId(pl.id)}
                      className={`p-3 rounded-lg border flex items-center justify-between cursor-pointer ${
                        selectedPlaylistId === pl.id
                          ? "bg-orange-500/15 border-orange-500/50"
                          : "bg-[#171a21] border-[#262b36] hover:bg-[#1f2430]"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{pl.name}</p>
                        <p className="text-xs text-gray-400">{pl.track_count} bài</p>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDeletePlaylist(pl.id);
                        }}
                        className="p-1.5 text-gray-500 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
                {selectedPlaylistId && (
                  <TrackList
                    tracks={playlistTracks}
                    currentTrackPath={currentTrack?.id}
                    favoriteIds={favoriteIds}
                    playlists={playlists}
                    onPlay={(t, list) => void playTrack(t, list)}
                    onToggleFavorite={(id) => void handleToggleFavorite(id)}
                    onRemoveFromPlaylist={(tid) => void handleRemoveFromPlaylist(tid)}
                  />
                )}
              </>
            )}
            {activeTab === "youtube" && <YouTubeView />}
            {activeTab === "settings" && (
              <SettingsView
                sleepRemainingSec={sleepRemainingSec}
                onSetSleepTimer={(m: number) => { setNowTick(Date.now()); setSleepTimerFn(m); }}
                onClearSleepTimer={() => setSleepTimerFn(null)}
                autoScrollLyrics={autoScrollLyrics}
                onToggleAutoScrollLyrics={() => setAutoScrollLyrics((v) => !v)}
              />
            )}
          </div>
        </main>
        {queueOpen && <QueuePanel onSelectTrack={(t) => void playFromQueue(t)} />}
        {lyricsOpen && currentTrack && (
          <LyricsPanel
            title={currentTrack?.title ?? "Chưa chọn bài hát"}
            artist={currentTrack?.artist ?? "Chọn một bài ở Discover hoặc Home"}
            durationSec={((currentTrack?.durationMs ?? 0)) / 1000}
            positionSec={positionMs / 1000}
            autoScroll={autoScrollLyrics}
            onClose={() => setLyricsOpen(false)}
          />
        )}
      </div>
      <BottomPlayer
        queueOpen={queueOpen}
        onToggleQueue={() => setQueueOpen((prev) => !prev)}
        onNext={() => stepTrack(1)}
        onPrev={() => stepTrack(-1)}
      />
          {/* Nút nhanh: Mở Now Playing / Lời / Hẹn giờ tắt */}
      {!nowPlayingOpen && (
        <div className="px-4 py-1.5 bg-[#0f1115] border-t border-[#262b36] flex items-center justify-end gap-2 shrink-0">
          <button
            onClick={() => setLyricsOpen((v) => !v)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border shadow-lg cursor-pointer transition-colors ${
              lyricsOpen
                ? "bg-orange-500 text-white border-orange-400"
                : "bg-[#171a21] text-gray-200 border-[#2e3442] hover:border-orange-500/60"
            }`}
          >
            Lời bài hát
          </button>
          <button
            onClick={() => setActiveTab("settings")}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border shadow-lg cursor-pointer transition-colors tabular-nums ${
              sleepRemainingSec !== null
                ? "bg-orange-500/20 text-orange-300 border-orange-500/50"
                : "bg-[#171a21] text-gray-200 border-[#2e3442] hover:border-orange-500/60"
            }`}
          >
            {sleepRemainingSec !== null
              ? `Hẹn tắt ${Math.floor(sleepRemainingSec / 60)}:${String(sleepRemainingSec % 60).padStart(2, "0")}`
              : "Hẹn giờ"}
          </button>
          <button
            onClick={() => setNowPlayingOpen(true)}
            className="px-3 py-1.5 rounded-full text-xs font-semibold bg-orange-500 hover:bg-orange-600 text-white shadow-lg cursor-pointer transition-colors"
          >
            Toàn màn hình
          </button>
        </div>
      )}

      {nowPlayingOpen && (
        <NowPlayingView
          title={currentTrack?.title ?? "Chưa chọn bài hát"}
          artist={currentTrack?.artist ?? "Chọn một bài ở Discover hoặc Home"}
          coverUrl={((currentTrack as unknown as Record<string, string | null | undefined>)?.artworkUrl ?? (currentTrack as unknown as Record<string, string | null | undefined>)?.coverUrl ?? (currentTrack as unknown as Record<string, string | null | undefined>)?.artwork_url ?? (currentTrack as unknown as Record<string, string | null | undefined>)?.cover_url ?? (currentTrack as unknown as Record<string, string | null | undefined>)?.thumbnail) ?? null}
          sourceLabel="Đang phát từ Rustify"
          isPlaying={playbackState === "playing"}
          positionSec={positionMs / 1000}
          durationSec={((currentTrack?.durationMs ?? 0)) / 1000}
          sleepRemainingSec={sleepRemainingSec}
          onClose={() => setNowPlayingOpen(false)}
          onTogglePlay={() => {
            if (playbackState === "playing") {
              audioApi.pause().catch(() => {});
              setPlaybackState("paused");
            } else {
              audioApi.resume().catch(() => {});
              setPlaybackState("playing");
            }
          }}
          onPrev={() => {
            if (!currentTrack) return;
            const idx = queue.findIndex((t) => t.id === currentTrack.id);
            if (idx > 0) void playFromQueue(queue[idx - 1]);
          }}
          onNext={() => {
            if (!currentTrack) return;
            const idx = queue.findIndex((t) => t.id === currentTrack.id);
            if (idx >= 0 && idx + 1 < queue.length) void playFromQueue(queue[idx + 1]);
          }}
          onSetSleepTimer={(m: number) => { setNowTick(Date.now()); setSleepTimerFn(m); }}
          onClearSleepTimer={() => setSleepTimerFn(null)}
        />
      )}
</div>
  );
}
