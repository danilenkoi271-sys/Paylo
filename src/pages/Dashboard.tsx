import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import CopyButton from "../components/CopyButton";
import InstallPrompt from "../components/InstallPrompt";
import Logo from "../components/Logo";
import { LegalFooterLinks } from "./Legal";
import Pos from "../components/Pos";
import PaymentLinks from "../components/PaymentLinks";
import SolPrice from "../components/SolPrice";
import RevenueChart from "../components/RevenueChart";
import { supabase } from "../lib/supabase";
import { merchantCall, MerchantApiError, type InvoiceRow, type MerchantInfo } from "../lib/merchantApi";

function describe(e: unknown): string {
  if (!(e instanceof MerchantApiError)) return "Something went wrong.";
  if (e.problems) return Object.values(e.problems).join("\n");
  const map: Record<string, string> = {
    invalid_name: "Please enter a business name.",
    invalid_success_url: "The success URL must start with https://",
    unauthorized: "Your session expired. Please log in again.",
    network_error: "Network error. Please try again.",
  };
  return map[e.code] ?? `Error: ${e.code}`;
}

const GRACE_MS = 0;
/** What the merchant sees: unpaid invoices past their expiry read as "failed", never as "awaiting". */
function shown(i: InvoiceRow): "paid" | "pending" | "failed" {
  if (i.status === "paid") return "paid";
  if (i.status === "expired") return "failed";
  const exp = (i as InvoiceRow & { expires_at?: string }).expires_at;
  if (exp && new Date(exp).getTime() + GRACE_MS <= Date.now()) return "failed";
  // Older than 15 minutes and still pending: the checkout lock is over.
  return Date.now() - new Date(i.created_at).getTime() > 15 * 60_000 ? "failed" : "pending";
}

export default function Dashboard() {
  const nav = useNavigate();
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [info, setInfo] = useState<MerchantInfo | null>(null);
  const [name, setName] = useState("");
  const [successUrl, setSuccessUrl] = useState("");
  const [solAddr, setSolAddr] = useState("");
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [testAmount, setTestAmount] = useState("1.00");
  const [mode, setModeState] = useState<"dash" | "pos">(() => (localStorage.getItem("payfi_mode") === "pos" ? "pos" : "dash"));
  const setMode = (m: "dash" | "pos") => { localStorage.setItem("payfi_mode", m); setModeState(m); };
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  const loadInvoices = useCallback(async () => {
    try { setInvoices((await merchantCall<{ invoices: InvoiceRow[] }>("invoices")).invoices); } catch { /* non-fatal */ }
  }, []);

  const load = useCallback(async () => {
    const i = await merchantCall<MerchantInfo>("me");
    setInfo(i);
    setName(i.merchant?.name ?? "");
    setSuccessUrl(i.merchant?.success_url ?? "");
    setSolAddr(i.addresses.SOL ?? "");
    if (i.merchant) void loadInvoices();
  }, [loadInvoices]);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return nav("/login", { replace: true });
      setEmail(data.session.user.email ?? "");
      try { await load(); } catch (e) { setMsg({ kind: "error", text: describe(e) }); }
      setReady(true);
    });
  }, [nav, load]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy("save"); setMsg(null);
    try {
      const r = await merchantCall<{ created: boolean; api_key?: string }>("save", { name, success_url: successUrl, addresses: { SOL: solAddr } });
      if (r.api_key) setApiKey(r.api_key);
      setMsg({ kind: "ok", text: r.created ? "Account created. Copy your API key above." : "Saved." });
      await load();
    } catch (err) { setMsg({ kind: "error", text: describe(err) }); } finally { setBusy(null); }
  }

  async function rotate(skipConfirm = false) {
    if (!skipConfirm && !confirm("Create a new API key? The old key stops working immediately.")) return;
    setBusy("rotate");
    try { setApiKey((await merchantCall<{ api_key: string }>("rotate_key")).api_key); setMsg(null); }
    catch (err) { setMsg({ kind: "error", text: describe(err) }); } finally { setBusy(null); }
  }

  async function testInvoice() {
    setBusy("test"); setMsg(null);
    try {
      const r = await merchantCall<{ invoice_id: string }>("test_invoice", { amount: testAmount, currency: "USD" });
      window.open(`/pay/${r.invoice_id}`, "_blank");
      void loadInvoices();
    } catch (err) { setMsg({ kind: "error", text: describe(err) }); } finally { setBusy(null); }
  }

  const stats = useMemo(() => {
    const paid = invoices.filter((i) => i.status === "paid");
    return { failed: invoices.filter((i) => shown(i) === "failed").length, paid: paid.length, pending: invoices.filter((i) => shown(i) === "pending").length };
  }, [invoices]);

  if (!ready) return (<><div className="auth-wrap"><p className="muted">Loading…</p></div></>);
  const hasMerchant = !!info?.merchant;
  const mainnet = info?.network === "mainnet";

  return (
    <>
      
      <header className="nav">
        <div className="container nav-in app">
          <Logo to="/dashboard" />
          <div className="row">
            {hasMerchant && (
              <button key={mode} type="button" className="view-toggle" onClick={() => setMode(mode === "pos" ? "dash" : "pos")} aria-label={mode === "pos" ? "Switch to dashboard" : "Switch to POS"}>
                <svg className="vt-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {mode === "pos" ? <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /> : <path d="M5 5h.01M12 5h.01M19 5h.01M5 12h.01M12 12h.01M19 12h.01M5 19h.01M12 19h.01M19 19h.01" strokeWidth="3.6" />}
                </svg>
                <span className="vt-label">{mode === "pos" ? "Dashboard" : "POS"}</span>
              </button>
            )}
            <span className={`net-badge ${mainnet ? "" : "test"}`}><i />{mainnet ? "Solana mainnet" : "Solana devnet (test)"}</span>
            {!(hasMerchant && mode === "pos") && <button className="btn sm ghost" onClick={() => supabase.auth.signOut().then(() => nav("/login"))}>Log out</button>}
          </div>
        </div>
      </header>

      {hasMerchant && mode === "pos" ? <Pos business={info!.merchant!.name} /> : (
      <main className="container dash view-in">
        <div className="dp-head">
          <div>
            <h1>{hasMerchant ? info!.merchant!.name : "Welcome to Payfi"}</h1>
            <p>{email}</p>
          </div>
          {hasMerchant && <SolPrice />}
        </div>

        {hasMerchant && (
          <section className="dp-kpis">
            <div className="dp-card"><RevenueChart refreshKey={stats.paid} /></div>
            <div className="dp-card dp-counts">
              <h3>Payments</h3>
              <dl>
                <div><dt><i className="ok" />Paid</dt><dd>{stats.paid}</dd></div>
                <div><dt><i className="wait" />Awaiting</dt><dd>{stats.pending}</dd></div>
                <div><dt><i className="bad" />Failed</dt><dd>{stats.failed}</dd></div>
              </dl>
            </div>
          </section>
        )}

        {apiKey && (
          <div className="notice good" style={{ margin: "1.2rem 0 0" }}>
            <strong>Your API key. Copy it now, it is shown only once.</strong>
            <div className="row"><code className="addr">{apiKey}</code><CopyButton text={apiKey} /></div>
            <p className="small">Use it as <code>Authorization: Bearer &lt;key&gt;</code> when calling <code>create-invoice</code> from your backend.</p>
          </div>
        )}

        <div className="dash-grid">
          {hasMerchant && (
            <div className="stack main">
              <div className="panel" id="invoices">
                <div className="row between"><h2>Recent payments</h2><button type="button" className="btn ghost sm" onClick={loadInvoices}>Refresh</button></div>
                {invoices.length === 0 && <p className="muted small" style={{ marginTop: "0.6rem" }}>No payments yet. Try a test checkout.</p>}
                {invoices.length > 0 && (
                  <table className="dt">
                    <thead><tr><th>Amount</th><th className="hide-sm">SOL</th><th className="hide-sm">Date</th><th>Status</th></tr></thead>
                    <tbody>
                      {invoices.map((i) => (
                        <tr key={i.id}>
                          <td className="amt">{i.fiat_amount} <small>{i.fiat_currency}</small></td>
                          <td className="hide-sm muted">{i.chosen_coin ? i.coin_amount : "—"}</td>
                          <td className="hide-sm muted">{new Date(i.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                          <td><span className={`status ${shown(i)}`}>{shown(i)}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
              <div id="links"><PaymentLinks /></div>
            </div>
          )}
          <div className="stack side">
            {hasMerchant && (
              <div className="panel" id="test">
                <h2>Test checkout</h2>
                <p className="muted small">Creates an invoice and opens the customer checkout in a new tab.</p>
                <div className="row" style={{ marginTop: "0.9rem" }}>
                  <input value={testAmount} onChange={(e) => setTestAmount(e.target.value)} inputMode="decimal" aria-label="Amount in USD" style={{ maxWidth: 110 }} />
                  <span className="muted">USD</span>
                  <button type="button" className="btn" disabled={busy !== null} onClick={testInvoice}>{busy === "test" ? "…" : "Open checkout"}</button>
                </div>
              </div>
            )}
            <form onSubmit={save} className="panel" id="business">
              <h2>{hasMerchant ? "Business" : "Set up your business"}</h2>
              <p className="muted small">Customers pay straight to your Solana wallet. Payfi never holds your funds.</p>
              <div className="form">
                <label>Business name
                  <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
                </label>
                <label>Solana wallet address
                  <input required spellCheck={false} autoCapitalize="off" autoCorrect="off" placeholder="Your SOL receiving address" value={solAddr} onChange={(e) => setSolAddr(e.target.value)} />
                </label>
                <label>Success URL <span className="muted small">(optional, customers return here after paying)</span>
                  <input type="url" placeholder="https://yourshop.com/thanks" value={successUrl} onChange={(e) => setSuccessUrl(e.target.value)} />
                </label>
                <button className="btn" disabled={busy !== null}>{busy === "save" ? "Saving…" : hasMerchant ? "Save changes" : "Create account"}</button>
              </div>
              {msg && <p className={`${msg.kind === "error" ? "err" : "ok"} pre`} style={{ marginTop: "1rem" }}>{msg.text}</p>}
            </form>

            {hasMerchant && (
              <div className="panel" id="apikey">
                <h2>API key</h2>
                <p className="muted small">We only store a hash of your key, so it can't be shown again. Lost it? Creating a new one invalidates the old one.</p>
                <button type="button" className="btn ghost sm" style={{ marginTop: "0.8rem" }} disabled={busy !== null} onClick={() => rotate()}>Create new API key</button>
              </div>
            )}
            {hasMerchant && <InstallPrompt apiKey={apiKey} busy={busy !== null} onNeedKey={() => rotate()} />}
          </div>
        </div>
      </main>
      )}
      {!(hasMerchant && mode === "pos") && <footer className="footer"><div className="container footer-in"><span>payfi</span><LegalFooterLinks /></div></footer>}
    </>
  );
}
