import { useEffect, useRef, useState } from "react";
import { merchantCall } from "../lib/merchantApi";

const REFRESH_MS = 60_000;

/** Small live SOL/USD readout for the dashboard header. Refreshes about once a minute (paused while the tab is hidden). */
export default function SolPrice() {
  const [price, setPrice] = useState<number | null>(null);
  const [dir, setDir] = useState<"up" | "down" | "">("");
  const [at, setAt] = useState<Date | null>(null);
  const [stale, setStale] = useState(false);
  const prev = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      if (document.hidden) return;
      try {
        const r = await merchantCall<{ usd: number }>("sol_price");
        if (!alive) return;
        if (prev.current !== null && r.usd !== prev.current) setDir(r.usd > prev.current ? "up" : "down");
        prev.current = r.usd; setPrice(r.usd); setAt(new Date()); setStale(false);
      } catch { if (alive) setStale(true); }
    };
    void load();
    const t = setInterval(load, REFRESH_MS);
    const vis = () => { if (!document.hidden) void load(); };
    document.addEventListener("visibilitychange", vis);
    return () => { alive = false; clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, []);

  return (
    <div className="solprice" title="Updates about once a minute">
      <span className="sp-label">SOL</span>
      <b className={dir}>{price === null ? "…" : `$${price.toFixed(2)}`}{dir && <i>{dir === "up" ? "▲" : "▼"}</i>}</b>
      <span className="sp-sub">{stale ? "price unavailable" : at ? `updated ${at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : "loading"}</span>
    </div>
  );
}
