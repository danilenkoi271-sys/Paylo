import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import CopyButton from "../components/CopyButton";
import InstallPrompt from "../components/InstallPrompt";
import Logo from "../components/Logo";
import { LegalFooterLinks } from "./Legal";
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
    const total = paid.reduce((n, i) => n + Number(i.fiat_amount), 0);
    return { paid: paid.length, pending: invoices.filter((i) => i.status === "pending").length, total, cur: paid[0]?.fiat_currency ?? "USD" };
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
            <span className={`net-badge ${mainnet ? "" : "test"}`}><i />{mainnet ? "Solana mainnet" : "Solana devnet (test)"}</span>
            <button className="btn sm ghost" onClick={() => supabase.auth.signOut().then(() => nav("/login"))}>Log out</button>
          </div>
        </div>
      </header>

      <main className="container dash">
        <div className="dash-head">
          <div>
            <h1>{hasMerchant ? info!.merchant!.name : "Welcome to Payfi"}</h1>
            <p className="muted">{email}</p>
          </div>
        </div>

        {apiKey && (
          <div className="notice good" style={{ marginBottom: "1.2rem" }}>
            <strong>Your API key. Copy it now, it is shown only once.</strong>
            <div className="row"><code className="addr">{apiKey}</code><CopyButton text={apiKey} /></div>
            <p className="small">Use it as <code>Authorization: Bearer &lt;key&gt;</code> when calling <code>create-invoice</code> from your backend.</p>
          </div>
        )}

        {hasMerchant && (
          <div className="stats">
            <div className="stat"><span className="muted small">Paid invoices</span><b>{stats.paid}</b></div>
            <div className="stat"><span className="muted small">Total received</span><b >{stats.total.toFixed(2)} {stats.cur}</b></div>
            <div className="stat"><span className="muted small">Awaiting payment</span><b>{stats.pending}</b></div>
          </div>
        )}

        <div className="dash-grid">
          <div className="stack">
            <form onSubmit={save} className="panel">
              <h2>{hasMerchant ? "Your business" : "Set up your business"}</h2>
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
              <div className="panel">
                <h2>API key</h2>
                <p className="muted small">We only store a hash of your key, so it can't be shown again. Lost it? Creating a new one invalidates the old one.</p>
                <button type="button" className="btn ghost sm" style={{ marginTop: "0.8rem" }} disabled={busy !== null} onClick={() => rotate()}>Create new API key</button>
              </div>
            )}
            {hasMerchant && <InstallPrompt apiKey={apiKey} busy={busy !== null} onNeedKey={() => rotate()} />}
          </div>

          {hasMerchant && (
            <div className="stack">
              <RevenueChart refreshKey={stats.paid} />
              <div className="panel">
                <h2>Try a test checkout</h2>
                <p className="muted small">Creates an invoice and opens the customer checkout in a new tab.</p>
                <div className="row" style={{ marginTop: "0.9rem" }}>
                  <input value={testAmount} onChange={(e) => setTestAmount(e.target.value)} inputMode="decimal" aria-label="Amount in USD" style={{ maxWidth: 120 }} />
                  <span className="muted">USD</span>
                  <button type="button" className="btn" disabled={busy !== null} onClick={testInvoice}>{busy === "test" ? "…" : "Open checkout"}</button>
                </div>
              </div>

              <div className="panel">
                <div className="row between"><h2>Recent invoices</h2><button type="button" className="btn ghost sm" onClick={loadInvoices}>Refresh</button></div>
                {invoices.length === 0 && <p className="muted small" style={{ marginTop: "0.6rem" }}>No invoices yet. Try a test checkout above.</p>}
                <div className="table">
                  {invoices.map((i) => (
                    <div className="trow" key={i.id}>
                      <strong>{i.fiat_amount} {i.fiat_currency}</strong>
                      <span className="muted small">{i.chosen_coin ? `${i.coin_amount} SOL` : "no payment started"}</span>
                      <span className={`status ${i.status}`}>{i.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
      <footer className="footer"><div className="container footer-in"><span>payfi</span><LegalFooterLinks /></div></footer>
    </>
  );
}
