import { useCallback, useEffect, useRef, useState } from "react";
import { merchantCall, MerchantApiError } from "../lib/merchantApi";

const MAX = 1_000_000; // same ceiling the API enforces
type Phase = { k: "entry" } | { k: "pay"; id: string } | { k: "done" };

const group = (s: string) => {
  const [i, f] = s.split(".");
  const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return f === undefined ? g : `${g}.${f}`;
};

/** In-store keypad: type a USD amount, press Charge, and the normal checkout opens on top. Uses the same
 *  invoice call and the same /pay page as the rest of the app, nothing payment-related is different here. */
export default function Pos({ business }: { business: string }) {
  const [raw, setRaw] = useState(""); // what the cashier typed, e.g. "12.5"
  const [phase, setPhase] = useState<Phase>({ k: "entry" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [price, setPrice] = useState<number | null>(null);
  const loads = useRef(0);

  const value = raw === "" || raw === "." ? 0 : Number(raw);
  const cents = Math.round(value * 100);

  // Live SOL price, for the "≈ SOL" line only. It does not touch the invoice.
  useEffect(() => {
    let alive = true;
    const load = () => { if (!document.hidden) merchantCall<{ usd: number }>("sol_price").then((r) => alive && setPrice(r.usd)).catch(() => undefined); };
    load();
    const t = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  const press = useCallback((k: string) => {
    setErr("");
    setRaw((s) => {
      if (k === "<") return s.slice(0, -1);
      if (k === "C") return "";
      if (k === ".") return s.includes(".") ? s : (s === "" ? "0." : s + ".");
      const next = s === "0" ? k : s + k;
      const [i, f] = next.split(".");
      if (i.length > 7 || (f !== undefined && f.length > 2)) return s;
      return Number(next) > MAX ? s : next;
    });
  }, []);

  const charge = useCallback(async () => {
    if (cents <= 0 || busy) return;
    setBusy(true); setErr("");
    try {
      const r = await merchantCall<{ invoice_id: string }>("test_invoice", { amount: (cents / 100).toFixed(2), currency: "USD" });
      loads.current = 0;
      setPhase({ k: "pay", id: r.invoice_id });
    } catch (e) {
      setErr(e instanceof MerchantApiError && e.code === "network_error" ? "Network error. Try again." : "Could not start the payment. Try again.");
    } finally { setBusy(false); }
  }, [cents, busy]);

  useEffect(() => {
    if (phase.k !== "entry") return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (/^[0-9.]$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("<");
      else if (e.key === "Escape") press("C");
      else if (e.key === "Enter") void charge();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase.k, press, charge]);

  const newSale = () => { setRaw(""); setPhase({ k: "entry" }); };

  if (phase.k === "pay") {
    return (
      <div className="pos-pay">
        <button type="button" className="btn ghost sm pos-close" onClick={newSale}>Cancel / new sale</button>
        <iframe
          title="Checkout"
          src={`/pay/${phase.id}`}
          // The first load is the checkout itself. A later load means the page redirected after payment.
          onLoad={() => { loads.current += 1; if (loads.current > 1) setPhase({ k: "done" }); }}
        />
      </div>
    );
  }

  if (phase.k === "done") {
    return (
      <div className="pos pos-center">
        <div className="pos-done">
          <span className="pos-tick">✓</span>
          <h2>Payment received</h2>
          <p>{business}</p>
          <button type="button" className="pos-go" onClick={newSale}>New sale</button>
        </div>
      </div>
    );
  }

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "<"];
  const shown = group(raw === "" ? "0" : raw);
  const sol = price && cents > 0 ? (cents / 100 / price) : null;
  return (
    <div className="pos">
      <div className="pos-in">
        <div className="pos-bar">
          <span className="pos-av">{business.trim().charAt(0).toUpperCase() || "P"}</span>
          <span className="pos-name"><b>{business}</b><small>Point of sale</small></span>
          <button type="button" className="pos-clear" onClick={() => press("C")} disabled={raw === ""}>Clear</button>
        </div>

        <div className="pos-top">
          <div className={`pos-amount ${shown.length > 9 ? "xl" : shown.length > 6 ? "long" : ""} ${raw === "" ? "empty" : ""}`} aria-live="polite">
            <span className="pos-cur">$</span><b>{shown}</b><i className="pos-caret" />
          </div>
          <div className="pos-sol">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M7 4v14M3 14l4 4 4-4M17 20V6M13 10l4-4 4 4" /></svg>
            <span>{sol !== null ? `≈ ${sol.toFixed(4)} SOL` : price ? "Customer pays in SOL" : "Customer pays in SOL"}</span>
          </div>
        </div>

        <div className="pos-asset">
          <span className="pos-sol-logo" aria-hidden="true" />
          <span className="pos-asset-t"><small>Customer pays with</small><b>Solana</b></span>
          <span className="pos-asset-p"><small>Price</small><b>{price ? `$${price.toFixed(2)}` : "…"}</b></span>
        </div>

        <div className="pos-pad">
          {keys.map((k) => (
            <button key={k} type="button" className="pos-key" onClick={() => press(k)} aria-label={k === "<" ? "Backspace" : k}>
              {k === "<" ? (
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5h10a2 2 0 012 2v10a2 2 0 01-2 2H9l-6-7 6-7z" /><path d="M12.5 10l4 4M16.5 10l-4 4" /></svg>
              ) : k}
            </button>
          ))}
        </div>

        {err && <p className="pos-err">{err}</p>}
        <button type="button" className="pos-go" disabled={cents <= 0 || busy} onClick={charge}>
          {busy ? "Opening…" : cents > 0 ? `Charge $${group((cents / 100).toFixed(2))}` : "Enter an amount"}
        </button>
      </div>
    </div>
  );
}
