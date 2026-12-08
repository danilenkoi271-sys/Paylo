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
import Avatar, { avatarPath, squareJpeg } from "../components/Avatar";
import { usePrefs } from "../lib/prefs";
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
  const [prefs, setPrefs] = usePrefs();
  const [uid, setUid] = useState("");
  const [avVer, setAvVer] = useState(() => Number(localStorage.getItem("payfi_avatar_v") || 0));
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
      setUid(data.session.user.id);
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
  async function uploadAvatar(file: File | undefined) {
    if (!file || !uid) return;
    setBusy("avatar"); setMsg(null);
    try {
      if (!file.type.startsWith("image/")) throw new Error("Please choose an image.");
      const blob = await squareJpeg(file);
      const { error } = await supabase.storage.from("avatars").upload(avatarPath(uid), blob, { upsert: true, contentType: "image/jpeg", cacheControl: "3600" });
      if (error) throw error;
      const v = Date.now(); localStorage.setItem("payfi_avatar_v", String(v)); setAvVer(v);
      setMsg({ kind: "ok", text: "Profile picture updated." });
    } catch (err) { setMsg({ kind: "error", text: err instanceof Error ? err.message : "Upload failed." }); } finally { setBusy(null); }
  }
  async function removeAvatar() {
    setBusy("avatar");
    await supabase.storage.from("avatars").remove([avatarPath(uid)]);
    localStorage.setItem("payfi_avatar_v", "0"); setAvVer(0); setBusy(null);
  }

  const visible = invoices.filter((i) => prefs.showFailed || shown(i) !== "failed");
  const stats = useMemo(() => {
    const paid = invoices.filter((i) => i.status === "paid");
    return { failed: invoices.filter((i) => shown(i) === "failed").length, paid: paid.length, pending: invoices.filter((i) => shown(i) === "pending").length };
  }, [invoices]);

  if (!ready) return (<><div className="auth-wrap"><p className="muted">Loading…</p></div></>);
  const hasMerchant = !!info?.merchant;
  const mainnet = info?.network === "mainnet";

  const renderFeed = (list: InvoiceRow[]) => (
    <ul className={`feed ${prefs.hideBalance ? "hide-amt" : ""}`}>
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
      <main className={`container dash ${prefs.calm ? "calm" : ""}`}>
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
          <div className={`ph ${prefs.hideBalance ? "hide-amt" : ""}`} key="home">
            <div className="ph-top">
              <span className="acct"><Avatar uid={uid} name={info!.merchant!.name} size={34} version={avVer} /><span><b>{info!.merchant!.name}</b><small>{solAddr ? `${solAddr.slice(0, 4)}…${solAddr.slice(-4)}` : "No wallet set"}</small></span></span>
              <span className={`net-dot ${mainnet ? "" : "test"}`}><i />{mainnet ? "Mainnet" : "Devnet"}</span>
            </div>

            <div className="ph-bal">
              <p className="ph-cap">Revenue · last 14 days</p>
              <p className="ph-num sens">{rev.cur === "USD" ? <sup>$</sup> : null}{money(rev.total)}{rev.cur !== "USD" && <small>{rev.cur}</small>}</p>
              <p className="ph-delta sens"><span className={rev.thisWeek >= rev.lastWeek ? "up" : "down"}>{rev.thisWeek >= rev.lastWeek ? "+" : "−"}{money(Math.abs(rev.thisWeek - rev.lastWeek))}{rev.lastWeek > 0 && ` ${pct(rev.thisWeek, rev.lastWeek)}`}</span><em>vs previous week</em></p>
            </div>

            <div className="acts">
              {([["Charge", "M5 5h.01M12 5h.01M19 5h.01M5 12h.01M12 12h.01M19 12h.01M5 19h.01M12 19h.01M19 19h.01", () => setMode("pos"), true], ["Links", "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1", () => setTab("links"), false], ["History", "M12 7v5l3 2M21 12a9 9 0 1 1-3-6.7M21 4v5h-5", () => setTab("payments"), false], ["Settings", "M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6", () => setTab("settings"), false]] as const).map(([l, d, fn, pri]) => (
                <button key={l} type="button" className={pri ? "act pri" : "act"} onClick={fn}>
                  <span><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={l === "Charge" ? 3.4 : 2} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg></span>{l}
                </button>
              ))}
            </div>

            <div className="trio">
              <div><i className="ok" /><b>{stats.paid}</b><span>Paid</span></div>
              <div><i className="wait" /><b>{stats.pending}</b><span>Awaiting</span></div>
              <div><i className="bad" /><b>{stats.failed}</b><span>Failed</span></div>
            </div>

            <section className="ph-card">
              <div className="t-head"><p className="t-label">Revenue flow</p><span className="tag">Daily</span></div>
              <div className="sens"><RevenueBars data={rev} /></div>
            </section>

            <section>
              <div className="sect-h"><h2>Assets</h2></div>
              <div className="ph-card row-card">
                <SolLogo size={42} />
                <span className="rc-m"><b>Solana</b><small>Receiving currency</small></span>
                {prefs.livePrice ? <SolPrice /> : <span className="muted small">Price hidden</span>}
              </div>
            </section>

            <section>
              <div className="sect-h"><h2>Activity</h2><button type="button" onClick={() => setTab("payments")}>See all</button></div>
              <div className="ph-card list-card">
                {invoices.length === 0 ? <p className="muted small" style={{ padding: ".4rem .4rem" }}>No payments yet. Try a test checkout under Links.</p> : renderFeed(visible.slice(0, 5))}
              </div>
            </section>
          </div>
        )}

        {hasMerchant && tab === "payments" && (
          <div className="narrow" key="payments">
            <div className="sect-h"><h2>Payments</h2><button type="button" onClick={loadInvoices}>Refresh</button></div>
            {invoices.length === 0 ? <p className="muted small">No payments yet.</p> : renderFeed(visible)}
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
          <div className="narrow set" key="settings">
            {!hasMerchant && <div className="sect-h"><h2>Welcome to Payfi</h2></div>}
            <form onSubmit={save} className="set-form" id="business">
              <div className="set-hero">
                <div className="set-av">
                  <Avatar uid={uid} name={name || "Payfi"} size={96} version={avVer} />
                  {hasMerchant && (
                    <label className="set-cam" title="Change picture">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" /></svg>
                      <input type="file" accept="image/*" hidden disabled={busy !== null} onChange={(e) => { void uploadAvatar(e.target.files?.[0]); e.target.value = ""; }} />
                    </label>
                  )}
                </div>
                <b>{name || "Your business"}</b>
                <small>{email}</small>
                {hasMerchant && avVer > 0 && <button type="button" className="link" onClick={removeAvatar} disabled={busy !== null}>Remove picture</button>}
              </div>

              <p className="set-h">Business</p>
              <div className="set-card">
                <label className="set-row"><span>Name</span>
                  <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="Business name" />
                </label>
                <label className="set-row"><span>Wallet</span>
                  <input required spellCheck={false} autoCapitalize="off" autoCorrect="off" placeholder="Your SOL receiving address" value={solAddr} onChange={(e) => setSolAddr(e.target.value)} />
                </label>
                <label className="set-row"><span>Return URL</span>
                  <input type="url" placeholder="https://yourshop.com/thanks (optional)" value={successUrl} onChange={(e) => setSuccessUrl(e.target.value)} />
                </label>
              </div>
              <p className="set-note">Customers pay straight to this wallet. Payfi never holds your funds.</p>
              <button className="btn set-save" disabled={busy !== null}>{busy === "save" ? "Saving…" : hasMerchant ? "Save changes" : "Create account"}</button>
              {msg && <p className={`${msg.kind === "error" ? "err" : "ok"} pre`} style={{ marginTop: ".8rem", textAlign: "center" }}>{msg.text}</p>}
            </form>

            {hasMerchant && (
              <>
                <p className="set-h">Preferences <em>this device only</em></p>
                <div className="set-card">
                  {([
                    ["hideBalance", "Hide balance", "Blur revenue and amounts, handy in a shop."],
                    ["showFailed", "Show failed payments", "Include expired and failed payments in activity."],
                    ["livePrice", "Live SOL price", "Show the current price, refreshed every minute."],
                    ["calm", "Reduce motion", "Turn off animations and transitions."],
                  ] as const).map(([k, t, d]) => (
                    <div className="set-row tog" key={k}>
                      <span><b>{t}</b><small>{d}</small></span>
                      <button type="button" role="switch" aria-checked={prefs[k]} aria-label={t} className={`sw ${prefs[k] ? "on" : ""}`} onClick={() => setPrefs({ [k]: !prefs[k] })}><i /></button>
                    </div>
                  ))}
                </div>

                <p className="set-h">Developers</p>
                <div className="set-card" id="apikey">
                  <div className="set-row tog">
                    <span><b>API key</b><small>Only a hash is stored, so it can't be shown again. A new key replaces the old one.</small></span>
                    <button type="button" className="btn ghost sm" disabled={busy !== null} onClick={() => rotate()}>New key</button>
                  </div>
                </div>
                <InstallPrompt apiKey={apiKey} busy={busy !== null} onNeedKey={() => rotate()} />

                <p className="set-h">Account</p>
                <div className="set-card">
                  <button type="button" className="set-row tog danger" onClick={() => supabase.auth.signOut().then(() => nav("/login"))}><span><b>Log out</b><small>{email}</small></span><em>›</em></button>
                </div>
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
