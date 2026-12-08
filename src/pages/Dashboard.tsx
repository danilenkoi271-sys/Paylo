import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import CopyButton from "../components/CopyButton";
import InstallPrompt from "../components/InstallPrompt";
import Logo from "../components/Logo";
import { LegalFooterLinks } from "./Legal";
import Pos from "../components/Pos";
import PaymentLinks from "../components/PaymentLinks";
import SolPrice from "../components/SolPrice";
import SolLogo from "../components/SolLogo";
import { money, RevenueBars, useRevenue } from "../components/RevenueChart";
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

const pct = (a: number, b: number) => (b === 0 ? (a > 0 ? "new" : "0%") : `${a >= b ? "+" : ""}${(((a - b) / b) * 100).toFixed(1)}%`);
const pctOf = (a: number, t: number) => (t === 0 ? "0%" : `${Math.round((a / t) * 100)}%`);
const trend = (a: number, b: number) => (b === 0 ? (a > 0 ? "First revenue in two weeks" : "No revenue yet") : `${pct(a, b)} revenue`);

function Donut({ paid, pending, failed }: { paid: number; pending: number; failed: number }) {
  const total = paid + pending + failed, r = 52, C = 2 * Math.PI * r;
  let off = 0;
  const seg = [[paid, "#9be15d"], [pending, "#f5c26b"], [failed, "#ff8f8f"]] as const;
  return (
    <div className="donut">
      <svg viewBox="0 0 140 140" role="img" aria-label="Payment status split">
        <circle cx="70" cy="70" r={r} fill="none" stroke="#1d1b2c" strokeWidth="16" />
        {total > 0 && seg.map(([n, c], i) => { if (!n) return null; const len = (n / total) * C; const el = <circle key={i} cx="70" cy="70" r={r} fill="none" stroke={c} strokeWidth="16" strokeLinecap="round" strokeDasharray={`${Math.max(len - 6, 1)} ${C}`} strokeDashoffset={-off} transform="rotate(-90 70 70)" />; off += len; return el; })}
      </svg>
      <div><small>Total</small><b>{total}</b></div>
    </div>
  );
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
  const [tab, setTab] = useState<"home" | "payments" | "links" | "settings">("home");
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

  const rev = useRevenue(invoices.filter((i) => i.status === "paid").length);
  const stats = useMemo(() => {
    const paid = invoices.filter((i) => i.status === "paid");
    return { failed: invoices.filter((i) => shown(i) === "failed").length, paid: paid.length, pending: invoices.filter((i) => shown(i) === "pending").length };
  }, [invoices]);

  if (!ready) return (<><div className="auth-wrap"><p className="muted">Loading…</p></div></>);
  const hasMerchant = !!info?.merchant;
  const mainnet = info?.network === "mainnet";

  const renderFeed = (list: InvoiceRow[]) => (
    <ul className="feed">
      {list.map((i) => { const st = shown(i); return (
        <li key={i.id}>
          <span className={`fi ${st}`} aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              {st === "paid" ? <path d="M7 7l10 10M17 8v9H8" /> : st === "pending" ? <path d="M12 7v5l3 2" /> : <path d="M7 7l10 10M17 7L7 17" />}
            </svg>
          </span>
          <span className="fm"><b>{st === "paid" ? "Payment received" : st === "pending" ? "Awaiting payment" : "Payment failed"}</b>
            <small>{new Date(i.created_at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</small></span>
          <span className="fa"><b className={st}>{st === "paid" ? "+" : ""}{i.fiat_amount} <em>{i.fiat_currency}</em></b>
            <small>{i.chosen_coin ? `${i.coin_amount} SOL` : "no payment started"}</small></span>
        </li>); })}
    </ul>
  );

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
      <main className="container dash">
        {hasMerchant && (
          <nav className="tabs" aria-label="Dashboard sections">
            {([["home", "Home", "M4 11l8-7 8 7v9h-5v-6H9v6H4z"], ["payments", "Payments", "M4 7h16M4 12h16M4 17h10"], ["links", "Links", "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"], ["settings", "Settings", "M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6"]] as const).map(([k, label, d]) => (
              <button key={k} type="button" className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
                <span>{label}</span>
              </button>
            ))}
          </nav>
        )}

        {apiKey && (
          <div className="notice good" style={{ margin: "0 0 1rem" }}>
            <strong>Your API key. Copy it now, it is shown only once.</strong>
            <div className="row"><code className="addr">{apiKey}</code><CopyButton text={apiKey} /></div>
            <p className="small">Use it as <code>Authorization: Bearer &lt;key&gt;</code> when calling <code>create-invoice</code> from your backend.</p>
          </div>
        )}

        {hasMerchant && tab === "home" && (
          <div className="bento" key="home">
            <h1 className="bt-title">{info!.merchant!.name}</h1>

            <div className="bl">
            <section className="tile bal">
              <p className="t-label">Total revenue <span>last 14 days</span></p>
              <p className="bal-num">{money(rev.total)}<small>{rev.cur}</small></p>
              <p className="bal-sub">{trend(rev.thisWeek, rev.lastWeek)}{rev.lastWeek > 0 ? " vs the week before" : ""}</p>
              <div className="bal-act">
                <button type="button" className="pill dark" onClick={() => setTab("links")}>New payment</button>
                <button type="button" className="pill light" onClick={() => setMode("pos")}>Open POS</button>
              </div>
            </section>

            <section className="tile mini inc">
              <p className="t-label">Paid</p>
              <p className="mini-num">{stats.paid}</p>
              <p className="t-sub">{money(rev.thisWeek)} {rev.cur} this week <i className={`chip ${rev.thisWeek >= rev.lastWeek ? "up" : "down"}`}>{pct(rev.thisWeek, rev.lastWeek)}</i></p>
            </section>
            <section className="tile mini exp">
              <p className="t-label">Failed</p>
              <p className="mini-num">{stats.failed}</p>
              <p className="t-sub">{stats.pending} awaiting right now</p>
            </section>

            <section className="tile flowt">
              <div className="t-head"><p className="t-label">Revenue flow</p><span className="tag">Daily</span></div>
              <RevenueBars data={rev} />
            </section>

            <section className="tile statt">
              <div className="t-head"><p className="t-label">Payment status</p><span className="tag">All time</span></div>
              <div className="statt-in">
                <Donut paid={stats.paid} pending={stats.pending} failed={stats.failed} />
                <ul className="legend">
                  <li><i className="ok" />Paid <b>{pctOf(stats.paid, invoices.length)}</b></li>
                  <li><i className="wait" />Awaiting <b>{pctOf(stats.pending, invoices.length)}</b></li>
                  <li><i className="bad" />Failed <b>{pctOf(stats.failed, invoices.length)}</b></li>
                </ul>
              </div>
            </section>

            <section className="tile recent">
              <div className="t-head"><p className="t-label">Recent transactions <span>{invoices.length}</span></p><button type="button" className="link" onClick={() => setTab("payments")}>See all</button></div>
              {invoices.length === 0 ? <p className="muted small">No payments yet. Try a test checkout.</p> : renderFeed(invoices.slice(0, 4))}
            </section>
            </div>

            <aside className="tile wallet">
              <div className="t-head"><p className="t-label">Wallet</p><SolPrice /></div>
              <div className="cstack" aria-hidden="true"><i /><i /><i /></div>
              <div className="wcard">
                <SolLogo size={30} />
                <b>{solAddr ? `${solAddr.slice(0, 4)} •••• •••• ${solAddr.slice(-4)}` : "No wallet set"}</b>
                <span>{info!.merchant!.name}</span>
              </div>
              <ul className="qa">
                {([["Payment links", "links", "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"], ["Test checkout", "links", "M5 12h14M13 6l6 6-6 6"], ["API key", "settings", "M15 7a4 4 0 1 1-3.5 6L4 20.500V17h3v-3h3"]] as const).map(([l, t, d]) => (
                  <li key={l}><button type="button" onClick={() => setTab(t)}><span className="qi"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg></span>{l}<em>›</em></button></li>
                ))}
              </ul>
            </aside>

          </div>
        )}

        {hasMerchant && tab === "payments" && (
          <div className="narrow" key="payments">
            <div className="sect-h"><h2>Payments</h2><button type="button" onClick={loadInvoices}>Refresh</button></div>
            {invoices.length === 0 ? <p className="muted small">No payments yet.</p> : renderFeed(invoices)}
          </div>
        )}

        {hasMerchant && tab === "links" && (
          <div className="narrow" key="links">
            <div id="links"><PaymentLinks /></div>
            <div className="sect-h" style={{ marginTop: "2rem" }}><h2>Test checkout</h2></div>
            <div className="panel" id="test">
              <p className="muted small">Creates an invoice and opens the customer checkout in a new tab.</p>
              <div className="row" style={{ marginTop: "0.9rem" }}>
                <input value={testAmount} onChange={(e) => setTestAmount(e.target.value)} inputMode="decimal" aria-label="Amount in USD" style={{ maxWidth: 110 }} />
                <span className="muted">USD</span>
                <button type="button" className="btn" disabled={busy !== null} onClick={testInvoice}>{busy === "test" ? "…" : "Open checkout"}</button>
              </div>
            </div>
          </div>
        )}

        {(!hasMerchant || tab === "settings") && (
          <div className="narrow" key="settings">
            <div className="sect-h"><h2>{hasMerchant ? "Settings" : "Welcome to Payfi"}</h2></div>
            <form onSubmit={save} className="panel" id="business">
              <h3>{hasMerchant ? "Business" : "Set up your business"}</h3>
              <p className="muted small" style={{ marginBottom: ".3rem" }}>Signed in as {email}</p>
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
              <>
                <div className="panel" id="apikey">
                  <h3>API key</h3>
                  <p className="muted small">We only store a hash of your key, so it can't be shown again. Lost it? Creating a new one invalidates the old one.</p>
                  <button type="button" className="btn ghost sm" style={{ marginTop: "0.8rem" }} disabled={busy !== null} onClick={() => rotate()}>Create new API key</button>
                </div>
                <InstallPrompt apiKey={apiKey} busy={busy !== null} onNeedKey={() => rotate()} />
              </>
            )}
          </div>
        )}
      </main>
      )}
      {!(hasMerchant && mode === "pos") && <footer className="footer"><div className="container footer-in"><span>payfi</span><LegalFooterLinks /></div></footer>}
    </>
  );
}
