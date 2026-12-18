import { useEffect, useState } from "react";
import { Disc3 } from "lucide-react";

export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [fading, setFading] = useState(false);
  const [logoOk, setLogoOk] = useState(true);
  useEffect(() => {
    const t1 = window.setTimeout(() => setFading(true), 850);
    const t2 = window.setTimeout(onDone, 1250);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, [onDone]);
  return (
    <div className={`fixed inset-0 z-50 bg-[#0f1115] flex flex-col items-center justify-center transition-opacity duration-400 ${fading ? "opacity-0 pointer-events-none" : "opacity-100"}`}>
      <div className="flex flex-col items-center gap-3">
        {logoOk ? (
          <img src="/rustify-logo.png" alt="Rustify" onError={() => setLogoOk(false)} className="w-24 h-24 rounded-2xl object-contain" />
        ) : (
          <div className="w-24 h-24 rounded-2xl bg-[#171512] border border-orange-500/30 flex items-center justify-center"><Disc3 className="w-12 h-12 text-orange-500" /></div>
        )}
        <div className="text-center">
          <h1 className="text-2xl font-bold tracking-[0.18em] text-gray-100">RUSTIFY</h1>
          <p className="text-xs text-orange-300/80 mt-1 tracking-wide">Your Music. Your Freedom.</p>
        </div>
        <div className="w-36 h-1 rounded-full bg-[#262b36] overflow-hidden mt-3">
          <div className={`h-full bg-orange-500 transition-all duration-700 ease-out ${fading ? "w-full" : "w-2/3"}`} />
        </div>
      </div>
    </div>
  );
}
