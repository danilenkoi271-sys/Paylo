import { useCallback, useEffect, useRef, useState } from "react";
import { merchantCall, MerchantApiError } from "../lib/merchantApi";

const MAX_CENTS = 100_000_000; // 1,000,000.00, the same ceiling the API enforces
const fmt = (cents: number) => (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Phase = { k: "entry" } | { k: "pay"; id: string } | { k: "done" };

/** In-store keypad: type a USD amount, press Charge, and the normal checkout opens on top. Uses the same
 *  invoice call and the same /pay page as the rest of the app, nothing payment-related is different here. */
export default function Pos({ business }: { business: string }) {
  const [cents, setCents] = useState(0);
  const [phase, setPhase] = useState<Phase>({ k: "entry" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const loads = useRef(0);

  const press = useCallback((d: string) => {
    setErr("");
    setCents((c) => {
      if (d === "C") return 0;
      if (d === "<") return Math.floor(c / 10);
      const n = c * 10 ** d.length + Number(d);
      return n > MAX_CENTS ? c : n;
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
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("<");
      else if (e.key === "Escape") press("C");
      else if (e.key === "Enter") void charge();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase.k, press, charge]);

  const newSale = () => { setCents(0); setPhase({ k: "entry" }); };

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
          <p className="muted">{business}</p>
          <button type="button" className="pos-go" onClick={newSale}>New sale</button>
        </div>
      </div>
    );
  }

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "<"];
  return (
    <div className="pos">
      <div className="pos-top">
        <span className="pos-biz">{business}</span>
        <span className="pos-label">Amount</span>
        <div className={`pos-amount ${cents >= 10_000_000 ? "long" : ""}`} aria-live="polite">
          <span className="pos-cur">$</span><b>{fmt(cents)}</b>
        </div>
        <span className="pos-hint">USD · customer pays in SOL</span>
      </div>
      <div className="pos-pad">
        {keys.map((k) => (
          <button key={k} type="button" className={`pos-key ${k === "C" || k === "<" ? "alt" : ""}`} onClick={() => press(k)} aria-label={k === "<" ? "Backspace" : k === "C" ? "Clear" : k}>
            {k === "<" ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5h10a2 2 0 012 2v10a2 2 0 01-2 2H9l-6-7 6-7z" /><path d="M12.5 10l4 4M16.5 10l-4 4" /></svg>
            ) : k === "C" ? "Clear" : k}
          </button>
        ))}
      </div>
      {err && <p className="pos-err">{err}</p>}
      <button type="button" className="pos-go" disabled={cents <= 0 || busy} onClick={charge}>
        {busy ? "Opening…" : cents > 0 ? `Charge $${fmt(cents)}` : "Enter an amount"}
      </button>
    </div>
  );
}
