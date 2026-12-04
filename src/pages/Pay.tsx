import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import CopyButton from "../components/CopyButton";
import { LogoMark } from "../components/Logo";
import Orb, { type OrbState } from "../components/Orb";
import QrCode from "../components/QrCode";
import { ApiError, getInvoice, getStatus, selectCoin, type InvoiceView } from "../lib/api";

const STATUS_POLL_MS = 5000;
const REDIRECT_DELAY_MS = 2500;

function useCountdown(expiresAt: string | undefined, active: boolean) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!expiresAt || !active) return;
    const tick = () => setLeft(Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [expiresAt, active]);
  return left;
}
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

function Steps({ at }: { at: 1 | 2 | 3 }) {
  const cls = (n: number) => (at > n ? "done" : at === n ? "on" : "");
  const labels = ["Review", "Pay", "Done"];
  return (
    <div className="steps" aria-label={`Step ${at} of 3`}>
      {labels.map((l, i) => (
        <span key={l} style={{ display: "contents" }}>
          <span className={cls(i + 1)}><b>{at > i + 1 ? "✓" : i + 1}</b>{l}</span>
          {i < 2 && <em />}
        </span>
      ))}
    </div>
  );
}

function Shell({ children, orb, merchant }: { children: React.ReactNode; orb: OrbState; merchant?: string }) {
  return (
    <>
      <div className="bg-aurora" />
      <main className="pay-wrap">
        <div className="pay-card">
          <div className="pay-top">
            <span className="row" style={{ gap: "0.45rem", fontWeight: 800 }}><LogoMark size={22} /> Payoria</span>
            <span className="secure">🔒 Secure checkout</span>
          </div>
          <div className="pay-orb"><Orb size={150} state={orb} /></div>
          {merchant && <p className="pay-merchant">Pay {merchant}</p>}
          {children}
        </div>
      </main>
    </>
  );
}

export default function Pay() {
  const { invoiceId = "" } = useParams();
  const [inv, setInv] = useState<InvoiceView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const redirected = useRef(false);

  const load = useCallback(async () => {
    try { setInv(await getInvoice(invoiceId)); setError(null); }
    catch (e) { setError(e instanceof ApiError && e.httpStatus === 404 ? "not_found" : "load_failed"); }
  }, [invoiceId]);
  useEffect(() => { void load(); }, [load]);

  // While pending, watch the status endpoint. On a change, reload the full view (which carries the redirect URL).
  const status = inv?.status;
  useEffect(() => {
    if (status !== "pending") return;
    const t = setInterval(async () => {
      try { const s = await getStatus(invoiceId); if (s.status !== "pending") void load(); } catch { /* retry next tick */ }
    }, STATUS_POLL_MS);
    return () => clearInterval(t);
  }, [status, invoiceId, load]);

  // Paid: send the customer back to the merchant. The merchant must still verify via /invoice-status.
  useEffect(() => {
    if (inv?.status === "paid" && inv.redirect_url && !redirected.current) {
      redirected.current = true;
      const url = inv.redirect_url;
      const t = setTimeout(() => window.location.assign(url), REDIRECT_DELAY_MS);
      return () => clearTimeout(t);
    }
  }, [inv]);

  const left = useCountdown(inv?.expires_at, inv?.status === "pending" && !!inv?.lock);

  async function start() {
    setBusy(true);
    try { setInv(await selectCoin(invoiceId, "SOL")); setError(null); }
    catch (e) {
      if (e instanceof ApiError && e.code === "coin_already_locked") await load();
      else setError(e instanceof ApiError && e.code === "price_unavailable" ? "price_unavailable" : "select_failed");
    } finally { setBusy(false); }
  }

  if (!inv) {
    return (
      <Shell orb={error ? "expired" : "idle"}>
        <p className="pay-status muted">{error === "not_found" ? "This invoice does not exist." : error ? "Could not load this invoice. Please refresh." : "Loading…"}</p>
      </Shell>
    );
  }

  const amount = (
    <h1 className="pay-amount">{inv.fiat_amount} <span className="muted" style={{ fontSize: "1.2rem" }}>{inv.fiat_currency}</span></h1>
  );

  if (inv.status === "paid") {
    return (
      <Shell orb="success" merchant={inv.merchant_name}>
        {amount}
        <Steps at={3} />
        <p className="pay-status ok">Payment received. Thank you!</p>
        <p className="muted small">{inv.redirect_url ? "Returning you to the merchant…" : "You can close this page."}</p>
        {inv.redirect_url && <p style={{ marginTop: "1rem" }}><a className="btn" href={inv.redirect_url}>Continue now</a></p>}
      </Shell>
    );
  }

  if (inv.status === "expired") {
    return (
      <Shell orb="expired" merchant={inv.merchant_name}>
        {amount}
        <p className="pay-status warn">This invoice has expired.</p>
        <p className="muted small">If you already sent a payment, contact the merchant. Otherwise return to their site and start a new checkout.</p>
      </Shell>
    );
  }

  if (!inv.lock) {
    const noSol = inv.available_coins.length === 0;
    return (
      <Shell orb="idle" merchant={inv.merchant_name}>
        {amount}
        <Steps at={1} />
        {noSol ? (
          <p className="warn">This merchant has not set up a Solana address yet.</p>
        ) : (
          <button className="btn lg block" disabled={busy} onClick={start}>{busy ? "Locking your price…" : "Pay with Solana"}</button>
        )}
        {error && <p className="warn" style={{ marginTop: "0.9rem" }}>{error === "price_unavailable" ? "Price feed unavailable, please try again in a moment." : "Something went wrong. Please try again."}</p>}
        <p className="pay-foot">Your price is locked for 15 minutes once you continue.</p>
      </Shell>
    );
  }

  const { lock } = inv;
  return (
    <Shell orb="waiting" merchant={inv.merchant_name}>
      {amount}
      <Steps at={2} />
      <div className={`timer ${left < 60 ? "low" : ""}`}>⏱ Price locked · {mmss(left)}</div>
      {left === 0 && <p className="warn small" style={{ marginBottom: "0.8rem" }}>Time is up. Checking for a final payment…</p>}
      <p className="pay-status">Waiting for your payment…</p>

      <div className="qr-frame"><QrCode value={lock.payment_uri} label="Solana payment QR code" /></div>

      <div className="field">
        <span className="lab">Send exactly</span>
        <div className="row"><code className="big">{lock.amount} SOL</code><CopyButton text={lock.amount} /></div>
      </div>
      <div className="field">
        <span className="lab">To this address</span>
        <div className="row"><code className="addr">{lock.address}</code><CopyButton text={lock.address} /></div>
      </div>

      <div className="notice pay-notice">
        <strong>Pay the exact amount, to the last digit.</strong> The final digits are a small unique code that identifies your payment, so it may look slightly
        higher than expected. Don't round it, a different amount won't be recognized automatically. Send from a wallet other than the receiving one.
      </div>
      <p className="pay-foot">This page updates automatically when your payment is detected.</p>
    </Shell>
  );
}
