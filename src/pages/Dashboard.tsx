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

function Amt({ v, cur = "USD" }: { v: number; cur?: string }) {
  const [i, d] = money(v).split(".");
  return <>{cur === "USD" ? "$" : ""}{i}<span className="dim">.{d}</span></>;
}
const chipPct = (a: number, b: number) => (b === 0 ? (a > 0 ? "new" : "0%") : `${(((a - b) / b) * 100).toFixed(0)}%`);

function Gauge({ paid, pending, failed }: { paid: number; pending: number; failed: number }) {
  const total = paid + pending + failed, r = 80, H = Math.PI * r, C = 2 * Math.PI * r;
  let off = 0;
  const seg = [[paid, "#a98bff"], [pending, "#6fd3e8"], [failed, "#ff9fc4"]] as const;
  return (
    <div className="gauge">
      <svg viewBox="0 0 200 108" role="img" aria-label="Payment status split">
        <circle cx="100" cy="100" r={r} fill="none" stroke="#24242d" strokeWidth="14" strokeDasharray={`${H} ${C}`} transform="rotate(180 100 100)" strokeLinecap="round" />
        {total > 0 && seg.map(([n, c], i) => { if (!n) return null; const len = (n / total) * H; const el = <circle key={i} cx="100" cy="100" r={r} fill="none" stroke={c} strokeWidth="14" strokeLinecap="round" strokeDasharray={`${Math.max(len - 8, 1)} ${C}`} strokeDashoffset={-off} transform="rotate(180 100 100)" />; off += len; return el; })}
      </svg>
      <div><b>{total}</b><small>payments</small></div>
    </div>
  );
}

function dayLabel(iso: string): string {
  const d = new Date(iso), t = new Date(); t.setHours(0, 0, 0, 0);
  const diff = Math.round((t.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000);
  return diff <= 0 ? "Today" : diff === 1 ? "Yesterday" : d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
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
  const [prefs, setPrefs] = usePrefs();
  const [uid, setUid] = useState("");
  const [avVer, setAvVer] = useState(() => Number(localStorage.getItem("payfi_avatar_v") || 0));
  const [fil, setFil] = useState<"all" | "paid" | "failed">("all");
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

  const renderFeed = (list: InvoiceRow[]) => {
    const groups: [string, InvoiceRow[]][] = [];
    list.forEach((i) => { const k = dayLabel(i.created_at); const g = groups.find((x) => x[0] === k); if (g) g[1].push(i); else groups.push([k, [i]]); });
    return groups.map(([label, rows]) => (
      <div className="day" key={label}>
        <p className="day-h">{label}</p>
        <ul className={`feed ${prefs.hideBalance ? "hide-amt" : ""}`}>
          {rows.map((i) => { const st = shown(i); return (
            <li key={i.id}>
              <span className={`fi ${st}`} aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
                  {st === "paid" ? <path d="M12 5v14M6 13l6 6 6-6" /> : st === "pending" ? <path d="M12 7v5l3 2" /> : <path d="M7 7l10 10M17 7L7 17" />}
                </svg>
              </span>
              <span className="fm"><b>{st === "paid" ? "Paid" : st === "pending" ? "Waiting" : "Failed"}</b>
                <small>{new Date(i.created_at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}{i.chosen_coin ? ` · ${i.coin_amount} SOL` : ""}</small></span>
              <span className="fa"><b className={st}>{st === "paid" ? "+" : ""}{i.fiat_amount} <em>{i.fiat_currency}</em></b></span>
            </li>); })}
        </ul>
      </div>
    ));
  };

  return (
    <div>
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

        {hasMerchant && tab === "home" && (() => {
          const total = invoices.length, goalPct = rev.lastWeek > 0 ? Math.min(100, (rev.thisWeek / rev.lastWeek) * 100) : 0;
          const incoming = invoices.filter((i) => shown(i) === "pending").reduce((n, i) => n + Number(i.fiat_amount), 0);
          const hist = visible.filter((i) => fil === "all" || (fil === "paid" ? shown(i) === "paid" : shown(i) === "failed")).slice(0, 5);
          const up = rev.thisWeek >= rev.lastWeek;
          const arrow = (to: "payments" | "links" | "settings") => <button type="button" className="nt-go" aria-label={`Open ${to}`} onClick={() => setTab(to)}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17L17 7M8 7h9v9" /></svg></button>;
          return (
          <div className={`nv ${prefs.hideBalance ? "hide-amt" : ""}`} key="home">
            <div className="nv-c nv-c1">
              <section className="nt"><p className="nt-l">Paid this week</p><p className="nt-n sens"><Amt v={rev.thisWeek} cur={rev.cur} /></p><span className={`nt-chip ${up ? "" : "neg"}`}>{up ? "▲" : "▼"} {chipPct(rev.thisWeek, rev.lastWeek)}</span></section>
              <section className="nt"><p className="nt-l">Failed</p><p className="nt-n">{stats.failed}<span className="dim"> of {total}</span></p><span className="nt-chip neg">{stats.pending} waiting</span></section>
              <section className="nt nt-gauge"><div className="nt-h"><p className="nt-l">Payment status</p>{arrow("payments")}</div>
                <Gauge paid={stats.paid} pending={stats.pending} failed={stats.failed} />
                <ul className="nt-leg"><li><i style={{ background: "#a98bff" }} />Paid<b>{total ? Math.round((stats.paid / total) * 100) : 0}%</b></li><li><i style={{ background: "#6fd3e8" }} />Waiting<b>{total ? Math.round((stats.pending / total) * 100) : 0}%</b></li><li><i style={{ background: "#ff9fc4" }} />Failed<b>{total ? Math.round((stats.failed / total) * 100) : 0}%</b></li></ul></section>
              <section className="nt"><p className="nt-l">Quick actions</p>
                <div className="qk">
                  <button type="button" onClick={() => setMode("pos")}><span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round"><path d="M5 5h.01M12 5h.01M19 5h.01M5 12h.01M12 12h.01M19 12h.01M5 19h.01M12 19h.01M19 19h.01" /></svg></span>Charge</button>
                  <button type="button" onClick={() => setTab("links")}><span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg></span>Link</button>
                  <button type="button" onClick={() => setTab("settings")}><span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6" /></svg></span>Settings</button>
                </div></section>
            </div>

            <div className="nv-c nv-c2">
              <section className="nt nt-hero">
                <div className="nt-h"><p className="nt-l">Total revenue <span>last 14 days</span></p>{arrow("payments")}</div>
                <p className="nt-big sens"><Amt v={rev.total} cur={rev.cur} />{rev.cur !== "USD" && <small>{rev.cur}</small>}</p>
                <div className="nt-foot">
                  <span className="chips sens"><i className="wh">{up ? "▲" : "▼"} {chipPct(rev.thisWeek, rev.lastWeek)}</i><i className="wh">{up ? "+" : "−"}{money(Math.abs(rev.thisWeek - rev.lastWeek))}</i></span>
                  <span className="spark sens" aria-hidden="true">{rev.bars.map((b) => <u key={b.key} style={{ height: `${b.value > 0 ? 18 + (b.value / rev.max) * 82 : 8}%` }} />)}</span>
                </div>
              </section>
              <div className="nv-row">
                <section className="nt nt-goal"><span className="goal-fill" style={{ width: `${goalPct}%` }} />
                  <div className="nt-h"><p className="nt-l">Weekly goal</p></div>
                  <p className="nt-n sens"><Amt v={rev.thisWeek} cur={rev.cur} /><span className="dim small"> /{rev.lastWeek > 0 ? `$${money(rev.lastWeek).slice(0, -3)}` : "—"}</span></p>
                  <small className="nt-s">{rev.lastWeek > 0 ? "Beat last week" : "No week to beat yet"}</small></section>
                <section className="nt nt-sol"><div className="nt-h"><p className="nt-l">SOL price</p><SolLogo size={26} /></div>
                  {prefs.livePrice ? <SolPrice /> : <p className="nt-n dim">Hidden</p>}</section>
              </div>
              <section className="nt"><div className="nt-h"><p className="nt-l">Revenue</p><span className="nt-tag">Daily</span></div>
                <div className="sens"><RevenueBars data={rev} /></div></section>
            </div>

            <div className="nv-c nv-c3">
              <section className="nt nt-hist">
                <div className="nt-h"><p className="nt-l">Transaction history</p>{arrow("payments")}</div>
                <div className="seg" role="tablist">{(["all", "paid", "failed"] as const).map((k) => <button key={k} type="button" className={fil === k ? "on" : ""} onClick={() => setFil(k)}>{k === "all" ? "All" : k === "paid" ? "Paid" : "Failed"}</button>)}</div>
                {hist.length === 0 ? <p className="muted small" style={{ marginTop: "1rem" }}>{invoices.length === 0 ? "Nothing yet. Charge in person or share a link." : "Nothing in this filter."}</p> : (
                  <ul className={`hl ${prefs.hideBalance ? "hide-amt" : ""}`}>
                    {hist.map((i) => { const st = shown(i); return (
                      <li key={i.id}>
                        <span className={`hl-i ${st}`}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">{st === "paid" ? <path d="M12 5v14M6 13l6 6 6-6" /> : st === "pending" ? <path d="M12 7v5l3 2" /> : <path d="M7 7l10 10M17 7L7 17" />}</svg></span>
                        <span className="hl-m"><b>{st === "paid" ? "Payment received" : st === "pending" ? "Waiting for payment" : "Payment failed"}</b><small>{new Date(i.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short" })} · {new Date(i.created_at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</small></span>
                        <span className={`hl-a ${st} fa`}>{st === "paid" ? "+" : ""}{i.fiat_amount}</span>
                      </li>); })}
                  </ul>
                )}
              </section>
              <section className="nt nt-card">
                <div className="nt-h"><SolLogo size={30} />{arrow("settings")}</div>
                <p className="nt-l" style={{ marginTop: "1.6rem" }}>Incoming</p>
                <p className="nt-big sm sens"><Amt v={incoming} cur={rev.cur} /></p>
                <div className="card-foot"><span>{solAddr ? `${solAddr.slice(0, 4)} •••• ${solAddr.slice(-4)}` : "No wallet set"}</span><span>{info!.merchant!.name}</span></div>
              </section>
            </div>
          </div>
          );
        })()}

        {hasMerchant && tab === "payments" && (
          <div className="narrow" key="payments">
            <div className="sect-h"><h2>All payments</h2><button type="button" onClick={loadInvoices}>Refresh</button></div>
            {invoices.length === 0 ? <p className="muted small">No payments yet.</p> : renderFeed(visible)}
          </div>
        )}

        {hasMerchant && tab === "links" && (
          <div className="narrow" key="links">
            <div id="links"><PaymentLinks /></div>
            <section className="sc" id="test">
              <div className="sc-b">
                <h3>Test checkout</h3>
                <p>See exactly what your customers see. Creates a real invoice and opens the checkout in a new tab.</p>
                <label className="fld">Amount (USD)
                  <input value={testAmount} onChange={(e) => setTestAmount(e.target.value)} inputMode="decimal" aria-label="Amount in USD" />
                </label>
              </div>
              <div className="sc-f"><span>Nothing is charged until someone pays.</span><button type="button" className="btn sm" disabled={busy !== null} onClick={testInvoice}>{busy === "test" ? "…" : "Open checkout"}</button></div>
            </section>
          </div>
        )}

        {(!hasMerchant || tab === "settings") && (
          <div className="st" key="settings">
            {hasMerchant && (
              <nav className="st-nav" aria-label="Settings sections">
                <div className="st-me"><Avatar uid={uid} name={name || "Payfi"} size={44} version={avVer} /><span><b>{name}</b><small>{email}</small></span></div>
                {([["profile", "Profile"], ["payouts", "Payouts"], ["prefs", "Preferences"], ["dev", "Developers"], ["account", "Account"]] as const).map(([k, l]) => (
                  <a key={k} href={`#st-${k}`} onClick={(e) => { e.preventDefault(); document.getElementById(`st-${k}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>{l}</a>
                ))}
              </nav>
            )}
            <div className="st-main">
              {!hasMerchant && <div className="lk-head"><h2>Welcome to Payfi</h2><p>Add your business and the wallet you want to be paid into. It takes a minute.</p></div>}
              <form onSubmit={save} className="st-form" id="business">
                <section className="sc" id="st-profile">
                  <div className="sc-b">
                    <h3>{hasMerchant ? "Profile" : "Your business"}</h3>
                    <p>The name and picture you see in your dashboard.</p>
                    {hasMerchant && (
                      <div className="pf">
                        <Avatar uid={uid} name={name || "Payfi"} size={72} version={avVer} />
                        <div className="pf-act">
                          <label className="btn ghost sm">{busy === "avatar" ? "Uploading…" : "Upload photo"}
                            <input type="file" accept="image/*" hidden disabled={busy !== null} onChange={(e) => { void uploadAvatar(e.target.files?.[0]); e.target.value = ""; }} />
                          </label>
                          {avVer > 0 && <button type="button" className="link" onClick={removeAvatar} disabled={busy !== null}>Remove</button>}
                          <small>JPG or PNG. Cropped to a square.</small>
                        </div>
                      </div>
                    )}
                    <label className="fld">Business name
                      <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
                    </label>
                  </div>
                  <div className="sc-f"><span>Signed in as {email}</span><button className="btn sm" disabled={busy !== null}>{busy === "save" ? "Saving…" : hasMerchant ? "Save" : "Create account"}</button></div>
                </section>

                <section className="sc" id="st-payouts">
                  <div className="sc-b">
                    <h3>Payouts</h3>
                    <p>Customers pay straight to your wallet. Payfi never holds your funds.</p>
                    <label className="fld">Solana wallet address
                      <input required spellCheck={false} autoCapitalize="off" autoCorrect="off" placeholder="Your SOL receiving address" value={solAddr} onChange={(e) => setSolAddr(e.target.value)} />
                    </label>
                    <label className="fld"><span>Return URL <em>optional</em></span>
                      <input type="url" placeholder="https://yourshop.com/thanks" value={successUrl} onChange={(e) => setSuccessUrl(e.target.value)} />
                    </label>
                  </div>
                  <div className="sc-f"><span>Customers land here after paying.</span><button className="btn sm" disabled={busy !== null}>{busy === "save" ? "Saving…" : hasMerchant ? "Save" : "Create account"}</button></div>
                </section>
                {msg && <p className={`${msg.kind === "error" ? "err" : "ok"} pre`} style={{ textAlign: "center" }}>{msg.text}</p>}
              </form>

              {hasMerchant && (
                <>
                  <section className="sc" id="st-prefs">
                    <div className="sc-b">
                      <h3>Preferences</h3>
                      <p>Saved on this device only.</p>
                      <div className="tgs">
                        {([
                          ["hideBalance", "Hide balance", "Blur revenue and amounts, handy in a shop."],
                          ["showFailed", "Show failed payments", "Include expired and failed payments in activity."],
                          ["livePrice", "Live SOL price", "Show the current price, refreshed every minute."],
                          ["calm", "Reduce motion", "Turn off animations and transitions."],
                        ] as const).map(([k, t, d]) => (
                          <div className="tg" key={k}>
                            <span><b>{t}</b><small>{d}</small></span>
                            <button type="button" role="switch" aria-checked={prefs[k]} aria-label={t} className={`sw ${prefs[k] ? "on" : ""}`} onClick={() => setPrefs({ [k]: !prefs[k] })}><i /></button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>

                  <section className="sc" id="st-dev">
                    <div className="sc-b">
                      <h3>API key</h3>
                      <p>For connecting your own website. Only a hash is stored, so the key can't be shown again. A new key replaces the old one.</p>
                    </div>
                    <div className="sc-f"><span>Keep it secret. Use it on your server only.</span><button type="button" className="btn ghost sm" disabled={busy !== null} onClick={() => rotate()}>Create new key</button></div>
                  </section>
                  <InstallPrompt apiKey={apiKey} busy={busy !== null} onNeedKey={() => rotate()} />

                  <section className="sc danger" id="st-account">
                    <div className="sc-b"><h3>Log out</h3><p>Sign out of Payfi on this device.</p></div>
                    <div className="sc-f"><span>{email}</span><button type="button" className="btn ghost sm" onClick={() => supabase.auth.signOut().then(() => nav("/login"))}>Log out</button></div>
                  </section>
                </>
              )}
            </div>
          </div>
        )}
      </main>
      )}
      {!(hasMerchant && mode === "pos") && <footer className="footer"><div className="container footer-in"><span>payfi</span><LegalFooterLinks /></div></footer>}
    </div>
  );
}
