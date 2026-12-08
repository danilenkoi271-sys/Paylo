import { useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";

export const DAYS = 14;
const dayKey = (d: Date) => d.toISOString().slice(0, 10);

export interface RevenueData {
  bars: { key: string; label: string; day: string; value: number }[];
  total: number; cur: string; max: number; thisWeek: number; lastWeek: number; loaded: boolean; empty: boolean;
}

/** Revenue per day for the last 14 days, read from the merchant's own paid invoices (row level security limits the
 *  query to them). Amounts are in the invoice currency; the most used currency is charted. */
export function useRevenue(refreshKey: number): RevenueData {
  const [rows, setRows] = useState<{ fiat_amount: string; fiat_currency: string; paid_at: string }[] | null>(null);

  useEffect(() => {
    const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
    supabase.from("invoices").select("fiat_amount, fiat_currency, paid_at").eq("status", "paid").gte("paid_at", since)
      .then(({ data }) => setRows((data ?? []) as never));
  }, [refreshKey]);

  return useMemo(() => {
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
      return { key: dayKey(d), label: d.toLocaleDateString(undefined, { month: "short", day: "numeric" }), day: String(d.getDate()), value: byDay[dayKey(d)] ?? 0 };
    });
    const sum = (a: number, b: number) => bars.slice(a, b).reduce((n, x) => n + x.value, 0);
    return { bars, total: sum(0, DAYS), cur, max: Math.max(...bars.map((b) => b.value), 1), thisWeek: sum(DAYS - 7, DAYS), lastWeek: sum(0, DAYS - 7), loaded: rows !== null, empty: rows !== null && rows.length === 0 };
  }, [rows]);
}

export const money = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Bar chart tile body: wide rounded bars, the busiest day highlighted with a tooltip like a banking app. */
export function RevenueBars({ data }: { data: RevenueData }) {
  const best = data.bars.reduce((bi, b, i, a) => (b.value > a[bi].value ? i : bi), data.bars.length - 1);
  const [hot, setHot] = useState<number | null>(null);
  const active = hot ?? best;
  const b = data.bars[active];
  return (
    <div className="flow">
      <div className="flow-bars">
        {data.bars.map((x, i) => (
          <button type="button" key={x.key} className={`fb ${i === active ? "on" : ""}`} onMouseEnter={() => setHot(i)} onMouseLeave={() => setHot(null)} onClick={() => setHot(i)} aria-label={`${x.label}: ${money(x.value)} ${data.cur}`}>
            {i === active && data.max > 0 && <span className="fb-tip"><b>{money(b.value)}</b><small>{b.label}</small></span>}
            <span className="fb-bar" style={{ height: `${x.value > 0 ? Math.max(10, (x.value / data.max) * 100) : 4}%` }} />
            <span className="fb-d">{x.day}</span>
          </button>
        ))}
      </div>
      {data.empty && <p className="rv-empty">No paid invoices yet.</p>}
    </div>
  );
}
