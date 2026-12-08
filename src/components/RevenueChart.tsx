import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

const DAYS = 14;
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

/** Small revenue-per-day chart for the last 14 days. Reads the merchant's own paid invoices (row level security
 *  limits the query to them). Amounts are in the invoice currency; the most used currency is charted. */
export default function RevenueChart({ refreshKey }: { refreshKey: number }) {
  const [rows, setRows] = useState<{ fiat_amount: string; fiat_currency: string; paid_at: string }[] | null>(null);

  useEffect(() => {
    const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
    supabase.from("invoices").select("fiat_amount, fiat_currency, paid_at").eq("status", "paid").gte("paid_at", since)
      .then(({ data }) => setRows((data ?? []) as never));
  }, [refreshKey]);

  const { bars, total, cur, max } = useMemo(() => {
    const counts: Record<string, number> = {};
    (rows ?? []).forEach((r) => { counts[r.fiat_currency] = (counts[r.fiat_currency] ?? 0) + 1; });
    const cur = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "USD";
    const byDay: Record<string, number> = {};
    (rows ?? []).filter((r) => r.fiat_currency === cur).forEach((r) => {
      const k = r.paid_at.slice(0, 10);
      byDay[k] = (byDay[k] ?? 0) + Number(r.fiat_amount);
    });
    const bars = Array.from({ length: DAYS }, (_, i) => {
      const d = new Date(Date.now() - (DAYS - 1 - i) * 86_400_000);
      return { key: dayKey(d), label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }), value: byDay[dayKey(d)] ?? 0 };
    });
    return { bars, total: bars.reduce((n, b) => n + b.value, 0), cur, max: Math.max(...bars.map((b) => b.value), 1) };
  }, [rows]);

  const W = 600, H = 120, gap = 8, bw = (W - gap * (DAYS - 1)) / DAYS;
  const [whole, frac] = total.toFixed(2).split(".");
  return (
    <div className="rv">
      <span className="rv-label">Revenue <em>· last {DAYS} days</em></span>
      <p className="rv-total"><span className="rv-cur">{cur === "USD" ? "$" : cur}</span>{Number(whole).toLocaleString("en-US")}<span className="rv-dec">.{frac}</span></p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Revenue per day, last ${DAYS} days`} className="rv-svg">
        <defs>
          <linearGradient id="rvbar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d9ccff" /><stop offset="1" stopColor="#7c4dff" /></linearGradient>
        </defs>
        {bars.map((b, i) => {
          const h = b.value > 0 ? Math.max(8, (b.value / max) * (H - 6)) : 4;
          return (
            <rect key={b.key} x={i * (bw + gap)} y={H - h} width={bw} height={h} rx={bw / 2.4} className={b.value > 0 ? "bar on" : "bar"} fill={b.value > 0 ? "url(#rvbar)" : undefined}>
              <title>{`${b.label}: ${b.value.toFixed(2)} ${cur}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="rv-axis"><span>{bars[0].label}</span><span>{bars[DAYS - 1].label}</span></div>
      {rows !== null && rows.length === 0 && <p className="rv-empty">No paid invoices yet. Your first payment will show up here.</p>}
    </div>
  );
}
