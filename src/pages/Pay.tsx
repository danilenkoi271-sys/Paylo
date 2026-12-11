import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import CopyButton from "../components/CopyButton";
import { LogoMark } from "../components/Logo";
import Orb from "../components/Orb";
import QrCode from "../components/QrCode";
import { LegalFooterLinks } from "./Legal";
import { ApiError, checkPayment, getInvoice, getStatus, selectCoin, type InvoiceView } from "../lib/api";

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

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-6)}`;

function Shell({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <main className="pay-wrap">
      <div className="pay-card">
        <div className="pay-top">
          <span className="brand"><LogoMark size={20} /> payfi</span>
          {right}
        </div>
        {children}
        <p className="pay-legal"><LegalFooterLinks /></p>
      </div>
    </main>
  );
}

// True when this page sits inside a frame of a different origin (clickjacking / address-overlay risk).
function framedByOtherSite(): boolean {
  if (window.top === window.self) return false;
  try { return window.top!.location.origin !== window.location.origin; } catch { return true; }
}

export default function Pay() {
  const { invoiceId = "" } = useParams();
  const framed = framedByOtherSite();
  const [inv, setInv] = useState<InvoiceView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkNote, setCheckNote] = useState<string | null>(null);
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

  async function iHavePaid() {
    setChecking(true); setCheckNote(null);
    try {
      const r = await checkPayment(invoiceId);
      setInv(r);
      if (r.result === "not_found_yet") setCheckNote("Not seen on the blockchain yet. Give it a few seconds and press again.");
      else if (r.result === "throttled") setCheckNote(`Just checked. Try again in ${r.retry_after ?? 10} seconds.`);
      else if (r.result === "chain_unavailable") setCheckNote("The network is busy. Please try again in a moment.");
    } catch { setCheckNote("Could not check right now. Please try again."); }
    finally { setChecking(false); }
  }

  if (!inv) {
    return (
      <Shell>
        <div className="pay-center">
          <Orb size={56} state={error ? "expired" : "idle"} />
          <p className="muted small">{error === "not_found" ? "This invoice does not exist." : error ? "Could not load this invoice. Please refresh." : "Loading…"}</p>
        </div>
      </Shell>
    );
  }

  const head = (
    <div className="pay-head">
      <div><p className="pay-merchant">Pay {inv.merchant_name}</p><h1 className="pay-amount">{inv.fiat_amount}<small>{inv.fiat_currency}</small></h1></div>
    </div>
  );

  if (inv.status === "paid") {
    return (
      <Shell>
        {head}
        <div className="pay-center">
          <Orb size={72} state="success" />
          <p className="ok">Payment received</p>
          <p className="muted small" style={{ marginTop: "0.3rem" }}>{inv.redirect_url ? "Returning you to the merchant…" : "You can close this page."}</p>
          {inv.redirect_url && <p style={{ marginTop: "0.9rem" }}><a className="btn sm" href={inv.redirect_url}>Continue now</a></p>}
        </div>
      </Shell>
    );
  }

  if (inv.status === "expired") {
    return (
      <Shell>
        {head}
        <div className="pay-center">
          <Orb size={56} state="expired" />
          <p className="warn">This invoice has expired.</p>
          <p className="muted small" style={{ marginTop: "0.3rem" }}>If you already paid, contact the merchant. Otherwise start a new checkout on their site.</p>
        </div>
      </Shell>
    );
  }

  if (!inv.lock) {
    const noSol = inv.available_coins.length === 0;
    return (
      <Shell>
        {head}
        {noSol ? <p className="warn small">This merchant has not set up a Solana address yet.</p> : (
          <button className="btn block" disabled={busy} onClick={start}>{busy ? "Locking price…" : "Pay with Solana"}</button>
        )}
        {!noSol && (
          <div className="pay-status">
            <Orb size={28} state={error === "price_unavailable" ? "retrying" : busy ? "working" : "idle"} />
            <span>{error === "price_unavailable" ? "Price feed unavailable, try again in a moment." : error ? "Something went wrong. Please try again." : busy ? "Locking the SOL price…" : "Ready when you are."}</span>
          </div>
        )}
        <p className="pay-note">The SOL price is locked for 15 minutes once you continue.</p>
      </Shell>
    );
  }

  if (framed) {
    return (
      <Shell>
        <div className="pay-body" style={{ textAlign: "center" }}>
          <p>For your safety, this payment can’t be shown inside another website.</p>
          <a className="btn block" href={window.location.href} target="_blank" rel="noopener noreferrer">Open secure checkout</a>
        </div>
      </Shell>
    );
  }

  const { lock } = inv;
  return (
    <Shell right={<span className={`timer ${left < 60 ? "low" : ""}`}>{left === 0 ? "Time is up" : `Locked ${mmss(left)}`}</span>}>
      {head}
      <div className="pay-body">
        <div className="qr-frame"><QrCode value={lock.payment_uri} label="Solana payment QR code" /></div>
        <div className="facts">
          <div className="fact"><span className="lab">Send exactly</span><div className="v"><span>{lock.amount} SOL</span><CopyButton text={lock.amount} /></div></div>
          <div className="fact"><span className="lab">To address</span><div className="v"><span title={lock.address}>{short(lock.address)}</span><CopyButton text={lock.address} /></div></div>
        </div>
      </div>
      <div className="pay-actions">
        <button className="btn block" disabled={checking} onClick={iHavePaid}>{checking ? "Checking…" : "I have paid"}</button>
        <div className="pay-status"><Orb size={28} state={checking ? "working" : checkNote ? "retrying" : "waiting"} /><span>{checking ? "Checking the blockchain…" : checkNote ?? "Send the payment, then press the button."}</span></div>
      </div>
      <p className="pay-note">Send the exact amount, all digits. The last digits identify your payment. Use a wallet other than the receiving one. Payfi does not verify merchants: only pay businesses you trust.</p>
    </Shell>
  );
}
