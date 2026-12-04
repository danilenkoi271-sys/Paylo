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

  const W = 280, H = 64, gap = 3, bw = (W - gap * (DAYS - 1)) / DAYS;
  return (
    <div className="panel chart">
      <div className="row between">
        <h2>Revenue</h2>
        <span className="muted small">last {DAYS} days</span>
      </div>
      <p className="chart-total">{total.toFixed(2)} <small>{cur}</small></p>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Revenue per day, last ${DAYS} days`} className="chart-svg">
        {bars.map((b, i) => {
          const h = b.value > 0 ? Math.max(3, (b.value / max) * (H - 4)) : 1;
          return (
            <rect key={b.key} x={i * (bw + gap)} y={H - h} width={bw} height={h} rx={1.5} className={b.value > 0 ? "bar on" : "bar"}>
              <title>{`${b.label}: ${b.value.toFixed(2)} ${cur}`}</title>
            </rect>
          );
        })}
      </svg>
      <div className="chart-axis"><span>{bars[0].label}</span><span>{bars[DAYS - 1].label}</span></div>
      {rows !== null && rows.length === 0 && <p className="muted small" style={{ marginTop: "0.5rem" }}>No paid invoices yet.</p>}
    </div>
  );
}
