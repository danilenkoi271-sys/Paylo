import { FormEvent, useCallback, useEffect, useState } from "react";
import CopyButton from "./CopyButton";
import { merchantCall } from "../lib/merchantApi";

interface LinkRow { id: string; title: string; fiat_amount: string; fiat_currency: string; url: string }

/** Create, copy and turn off reusable payment links (each visit opens a fresh checkout for the fixed amount). */
export default function PaymentLinks() {
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try { setLinks((await merchantCall<{ links: LinkRow[] }>("list_links")).links); } catch { /* non-fatal */ }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function add(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    try {
      await merchantCall("create_link", { title, amount });
      setTitle(""); setAmount(""); await load();
    } catch (x) {
      const code = (x as { code?: string }).code;
      setErr(code === "invalid_amount" ? "Enter an amount like 9.99 (USD)." : code === "invalid_title" ? "Give the link a name." : code === "too_many_links" ? "You have reached 50 links." : "Could not create the link.");
    } finally { setBusy(false); }
  }

  async function turnOff(id: string) {
    if (!window.confirm("Turn this link off? Anyone who opens it will see that it no longer exists.")) return;
    await merchantCall("delete_link", { id }).catch(() => undefined);
    await load();
  }

  return (
    <div className="panel">
      <h2>Payment links</h2>
      <p className="muted small">Share a link or put it on a button. Every visit opens a fresh checkout for the amount below.</p>
      <form onSubmit={add} className="link-form">
        <input required maxLength={80} placeholder="What is it for? e.g. Logo design" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Link name" />
        <input required inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount in USD" style={{ maxWidth: 110 }} />
        <button className="btn" disabled={busy}>{busy ? "…" : "Create"}</button>
      </form>
      {err && <p className="err small" style={{ marginTop: "0.5rem" }}>{err}</p>}
      {links.length === 0 && <p className="muted small" style={{ marginTop: "0.8rem" }}>No links yet.</p>}
      <div className="link-list">
        {links.map((l) => (
          <div className="link-row" key={l.id}>
            <div><strong>{l.title}</strong><span className="muted small">{Number(l.fiat_amount).toFixed(2)} {l.fiat_currency}</span></div>
            <div className="row"><CopyButton text={l.url} /><button type="button" className="btn ghost sm" onClick={() => turnOff(l.id)}>Turn off</button></div>
          </div>
        ))}
      </div>
    </div>
  );
}
