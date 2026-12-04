import { FormEvent, useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import {
  COIN_FIELDS,
  merchantCall,
  MerchantApiError,
  type Coin,
  type InvoiceRow,
  type MerchantInfo,
} from "../lib/merchantApi";

function describe(e: unknown): string {
  if (!(e instanceof MerchantApiError)) return "Something went wrong.";
  if (e.problems) return Object.entries(e.problems).map(([k, v]) => `${k}: ${v}`).join("\n");
  const map: Record<string, string> = {
    invalid_name: "Please enter a business name.",
    invalid_success_url: "The success URL must start with https://",
    solana_rpc_unavailable: "Could not reach Solana to check your token account. Try again in a moment.",
    unauthorized: "Your session expired. Please log in again.",
    network_error: "Network error. Please try again.",
  };
  return map[e.code] ?? `Error: ${e.code}`;
}

function CopyBox({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="row">
      <code className="addr">{text}</code>
      <button
        type="button"
        className="ghost"
        onClick={() => navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}
      >
        {done ? "Copied" : "Copy"}
      </button>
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
  const [addrs, setAddrs] = useState<Partial<Record<Coin, string>>>({});
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [testAmount, setTestAmount] = useState("1.00");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "error" | "ok"; text: string } | null>(null);

  const loadInvoices = useCallback(async () => {
    try {
      setInvoices((await merchantCall<{ invoices: InvoiceRow[] }>("invoices")).invoices);
    } catch { /* non-fatal */ }
  }, []);

  const load = useCallback(async () => {
    const i = await merchantCall<MerchantInfo>("me");
    setInfo(i);
    setName(i.merchant?.name ?? "");
    setSuccessUrl(i.merchant?.success_url ?? "");
    setAddrs(i.addresses);
    if (i.merchant) void loadInvoices();
  }, [loadInvoices]);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return nav("/login", { replace: true });
      setEmail(data.session.user.email ?? "");
      try {
        await load();
      } catch (e) {
        setMsg({ kind: "error", text: describe(e) });
      }
      setReady(true);
    });
  }, [nav, load]);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy("save");
    setMsg(null);
    try {
      const r = await merchantCall<{ created: boolean; api_key?: string }>("save", { name, success_url: successUrl, addresses: addrs });
      if (r.api_key) setApiKey(r.api_key);
      setMsg({ kind: "ok", text: r.created ? "Account created. Copy your API key below." : "Saved." });
      await load();
    } catch (err) {
      setMsg({ kind: "error", text: describe(err) });
    } finally {
      setBusy(null);
    }
  }

  async function rotate() {
    if (!confirm("Create a new API key? The old key stops working immediately.")) return;
    setBusy("rotate");
    try {
      setApiKey((await merchantCall<{ api_key: string }>("rotate_key")).api_key);
      setMsg(null);
    } catch (err) {
      setMsg({ kind: "error", text: describe(err) });
    } finally {
      setBusy(null);
    }
  }

  async function testInvoice() {
    setBusy("test");
    setMsg(null);
    try {
      const r = await merchantCall<{ invoice_id: string }>("test_invoice", { amount: testAmount, currency: "USD" });
      window.open(`/pay/${r.invoice_id}`, "_blank");
      void loadInvoices();
    } catch (err) {
      setMsg({ kind: "error", text: describe(err) });
    } finally {
      setBusy(null);
    }
  }

  if (!ready) return <main className="card"><p className="muted">Loading…</p></main>;
  const hasMerchant = !!info?.merchant;

  return (
    <main className="card wide">
      <div className="row between">
        <h1>Payoria</h1>
        <button className="ghost" onClick={() => supabase.auth.signOut().then(() => nav("/login"))}>Log out</button>
      </div>
      <p className="muted left">{email} · network: <strong>{info?.network ?? "testnet"}</strong>{info?.network !== "mainnet" && " (test funds only)"}</p>

      {apiKey && (
        <div className="notice good left">
          <strong>Your API key. Copy it now, it is shown only once.</strong>
          <CopyBox text={apiKey} />
          <p className="small">Use it as <code>Authorization: Bearer &lt;key&gt;</code> when calling <code>create-invoice</code> from your backend.</p>
        </div>
      )}

      <form onSubmit={save} className="form left">
        <h2>{hasMerchant ? "Your business" : "Set up your business"}</h2>
        <label>
          Business name
          <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Success URL <span className="muted small">(optional, customers return here after paying)</span>
          <input type="url" placeholder="https://yourshop.com/thanks" value={successUrl} onChange={(e) => setSuccessUrl(e.target.value)} />
        </label>
        <h2>Where you receive payments</h2>
        <p className="muted small">Paste your own address for each coin you want to accept. Customers pay straight to it. Leave blank to turn a coin off.</p>
        {COIN_FIELDS.map((f) => (
          <label key={f.coin}>
            {f.label}
            <input
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              value={addrs[f.coin] ?? ""}
              onChange={(e) => setAddrs({ ...addrs, [f.coin]: e.target.value })}
            />
            <span className="muted small">{f.hint}</span>
          </label>
        ))}
        <button disabled={busy !== null}>{busy === "save" ? "Saving…" : hasMerchant ? "Save changes" : "Create account"}</button>
      </form>

      {msg && <p className={`${msg.kind === "error" ? "warn" : "ok"} left pre`}>{msg.text}</p>}

      {hasMerchant && (
        <>
          <section className="left">
            <h2>Try a test checkout</h2>
            <p className="muted small">Creates an invoice for your account and opens the customer checkout page in a new tab.</p>
            <div className="row">
              <input value={testAmount} onChange={(e) => setTestAmount(e.target.value)} inputMode="decimal" aria-label="Amount in USD" />
              <span className="muted">USD</span>
              <button type="button" disabled={busy !== null} onClick={testInvoice}>{busy === "test" ? "…" : "Open checkout"}</button>
            </div>
          </section>

          <section className="left">
            <div className="row between">
              <h2>Recent invoices</h2>
              <button type="button" className="ghost" onClick={loadInvoices}>Refresh</button>
            </div>
            {invoices.length === 0 && <p className="muted small">No invoices yet.</p>}
            {invoices.map((i) => (
              <div className="invoice" key={i.id}>
                <span>{i.fiat_amount} {i.fiat_currency}</span>
                <span className="muted small">{i.chosen_coin ? `${i.coin_amount} ${i.chosen_coin}` : "no coin chosen"}</span>
                <span className={i.status === "paid" ? "ok" : i.status === "expired" ? "warn" : "muted"}>{i.status}</span>
              </div>
            ))}
          </section>

          <section className="left">
            <h2>API key</h2>
            <p className="muted small">Lost your key? Creating a new one invalidates the old one.</p>
            <button type="button" className="ghost" disabled={busy !== null} onClick={rotate}>Create new API key</button>
          </section>
        </>
      )}
    </main>
  );
}
