import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import QrCode from "../components/QrCode";
import { ApiError, getInvoice, getStatus, selectCoin, type Coin, type InvoiceView } from "../lib/api";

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

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="ghost"
      onClick={() => {
        navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}

export default function Pay() {
  const { invoiceId = "" } = useParams();
  const [inv, setInv] = useState<InvoiceView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Coin | null>(null);
  const redirected = useRef(false);

  const load = useCallback(async () => {
    try {
      setInv(await getInvoice(invoiceId));
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError && e.httpStatus === 404 ? "not_found" : "load_failed");
    }
  }, [invoiceId]);

  useEffect(() => {
    void load();
  }, [load]);

  // While pending, watch the status endpoint. On a change, reload the full view (which carries the redirect URL).
  const status = inv?.status;
  useEffect(() => {
    if (status !== "pending") return;
    const t = setInterval(async () => {
      try {
        const s = await getStatus(invoiceId);
        if (s.status !== "pending") void load();
      } catch {
        /* transient: try again on the next tick */
      }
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

  async function choose(coin: Coin) {
    setBusy(coin);
    try {
      setInv(await selectCoin(invoiceId, coin));
      setError(null);
    } catch (e) {
      if (e instanceof ApiError && e.code === "coin_already_locked") await load();
      else setError(e instanceof ApiError && e.code === "price_unavailable" ? "price_unavailable" : "select_failed");
    } finally {
      setBusy(null);
    }
  }

  if (!inv) {
    return (
      <main className="card">
        <h1>Payoria</h1>
        <p className="muted">{error === "not_found" ? "This invoice does not exist." : error ? "Could not load this invoice. Please refresh." : "Loading…"}</p>
      </main>
    );
  }

  const header = (
    <>
      <p className="muted">Pay {inv.merchant_name}</p>
      <h1>
        {inv.fiat_amount} {inv.fiat_currency}
      </h1>
    </>
  );

  if (inv.status === "paid") {
    return (
      <main className="card">
        {header}
        <p className="ok">Payment received. Thank you!</p>
        <p className="muted">{inv.redirect_url ? "Returning you to the merchant…" : "You can close this page."}</p>
        {inv.redirect_url && <a href={inv.redirect_url}>Continue now</a>}
      </main>
    );
  }

  if (inv.status === "expired") {
    return (
      <main className="card">
        {header}
        <p className="warn">This invoice has expired.</p>
        <p className="muted">If you already sent a payment, contact the merchant. Otherwise return to their site and start a new checkout.</p>
      </main>
    );
  }

  // Pending, coin not yet chosen.
  if (!inv.lock) {
    return (
      <main className="card">
        {header}
        <h2>Choose a coin</h2>
        {inv.available_coins.length === 0 && <p className="warn">This merchant has not enabled any coins.</p>}
        <div className="coins">
          {inv.available_coins.map((c) => (
            <button key={c.coin} disabled={busy !== null} onClick={() => choose(c.coin)}>
              {busy === c.coin ? "Locking price…" : c.label}
            </button>
          ))}
        </div>
        {error && <p className="warn">{error === "price_unavailable" ? "Price feed unavailable, please try again in a moment." : "Something went wrong. Please try again."}</p>}
        <p className="muted small">The price is locked for 15 minutes after you choose.</p>
      </main>
    );
  }

  // Pending with a locked coin.
  const { lock } = inv;
  return (
    <main className="card">
      {header}
      <p className="muted">
        Pay with <strong>{lock.label}</strong> · price locked, expires in <strong className={left < 60 ? "warn" : ""}>{mmss(left)}</strong>
      </p>
      {left === 0 && <p className="warn">Time is up. Checking for a final payment…</p>}

      <QrCode value={lock.payment_uri} label={`${lock.label} payment QR code`} />

      <div className="field">
        <span className="muted small">Send exactly</span>
        <div className="row">
          <code className="big">
            {lock.amount} {lock.coin}
          </code>
          <CopyButton text={lock.amount} />
        </div>
      </div>
      <div className="field">
        <span className="muted small">To this address{lock.coin === "USDC" || lock.coin === "USDT" ? " (Solana network)" : ""}</span>
        <div className="row">
          <code className="addr">{lock.address}</code>
          <CopyButton text={lock.address} />
        </div>
      </div>

      <div className="notice">
        <strong>Pay the exact amount shown, to the last digit.</strong> The final digits are a small unique code that identifies your
        payment, so the amount may look slightly higher than expected. Do not round it. A different amount will not be recognized automatically.
        {lock.coin === "USDC" || lock.coin === "USDT" ? ` Send only ${lock.coin} on the Solana network.` : ""}
      </div>
      <p className="muted small">This page updates automatically when your payment is detected.</p>
    </main>
  );
}
