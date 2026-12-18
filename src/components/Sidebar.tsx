import { useState } from "react";
import { Compass, Video, Home, Search, Library, ListMusic, Settings, Disc3 } from "lucide-react";

export type NavTab = "discover" | "youtube" | "home" | "search" | "library" | "playlists" | "settings";

export function Sidebar({ activeTab, onSelectTab }: { activeTab: NavTab; onSelectTab: (tab: NavTab) => void }) {
  const [logoOk, setLogoOk] = useState(true);
  const items: { id: NavTab; label: string; icon: typeof Home }[] = [
    { id: "discover", label: "Discover", icon: Compass },
    { id: "youtube", label: "YouTube", icon: Video },
    { id: "home", label: "Home", icon: Home },
    { id: "search", label: "Search", icon: Search },
    { id: "library", label: "Library", icon: Library },
    { id: "playlists", label: "Playlists", icon: ListMusic },
  ];
  return (
    <aside className="w-56 shrink-0 bg-[#13161c] border-r border-[#262b36] flex flex-col">
      <div className="px-4 py-4 flex items-center gap-2.5 border-b border-[#262b36]">
        {logoOk ? (
          <img src="/rustify-logo.png" alt="Rustify" onError={() => setLogoOk(false)} className="w-9 h-9 rounded-lg object-contain shrink-0" />
        ) : (
          <Disc3 className="w-7 h-7 text-orange-500 shrink-0" />
        )}
        <div>
          <h1 className="text-base font-bold tracking-wide text-gray-100 leading-none">RUSTIFY</h1>
          <p className="text-[11px] text-gray-400 mt-1">Your Music. Your Freedom.</p>
        </div>
      </div>
      <nav className="flex-1 p-3 space-y-1">
        {items.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => onSelectTab(id)}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${activeTab === id ? "bg-orange-500/15 text-orange-400" : "text-gray-400 hover:bg-[#1d212b] hover:text-gray-100"}`}>
            <Icon className="w-4 h-4 shrink-0" /><span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="px-3 pb-3 space-y-2">
        <div className="rounded-xl bg-[#171a21] border border-[#262b36] p-3 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Truy cập nhanh</p>
          <button
            onClick={() => onSelectTab("discover")}
            className="w-full text-left text-xs text-gray-300 hover:text-orange-400 transition-colors py-1 cursor-pointer"
          >
            🔥 Nhạc Việt mới nhất
          </button>
          <button
            onClick={() => onSelectTab("youtube")}
            className="w-full text-left text-xs text-gray-300 hover:text-orange-400 transition-colors py-1 cursor-pointer"
          >
            ▶️ Tìm V-Pop trên YouTube
          </button>
          <button
            onClick={() => onSelectTab("settings")}
            className="w-full text-left text-xs text-gray-300 hover:text-orange-400 transition-colors py-1 cursor-pointer"
          >
            ⏱️ Hẹn giờ tắt nhạc
          </button>
        </div>
        <div className="rounded-xl bg-gradient-to-br from-orange-500/10 to-transparent border border-orange-500/20 p-3">
          <p className="text-[11px] font-semibold text-orange-300">Mẹo nhỏ</p>
          <p className="text-[11px] text-gray-400 mt-1 leading-relaxed">
            Bấm <span className="text-gray-200 font-medium">Toàn màn hình</span> ở góc dưới phải để mở lời bài hát chạy chữ.
          </p>
        </div>
      </div>
      <div className="p-3 border-t border-[#262b36]">
        <button onClick={() => onSelectTab("settings")}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${activeTab === "settings" ? "bg-orange-500/15 text-orange-400" : "text-gray-400 hover:bg-[#1d212b] hover:text-gray-100"}`}>
          <Settings className="w-4 h-4 shrink-0" /><span>Settings</span>
        </button>
      </div>
    </aside>
  );
}
