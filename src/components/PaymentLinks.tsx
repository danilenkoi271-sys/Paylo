import { FormEvent, useCallback, useEffect, useState } from "react";
import CopyButton from "./CopyButton";
import QrCode from "./QrCode";
import { merchantCall } from "../lib/merchantApi";

interface LinkRow { id: string; title: string; fiat_amount: string; fiat_currency: string; url: string }

/** Create, copy, scan and turn off reusable payment links (each visit opens a fresh checkout for the fixed amount). */
export default function PaymentLinks() {
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [qr, setQr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setLinks((await merchantCall<{ links: LinkRow[] }>("list_links")).links); } catch { /* non-fatal */ }
    setLoaded(true);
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
    <div className="lk">
      <div className="lk-head">
        <h2>Payment links</h2>
        <p>Share a link or put it on a button. Every visit opens a fresh checkout for the fixed amount.</p>
      </div>

      <form onSubmit={add} className="lk-new">
        <label className="lk-f lk-f-t"><span>What is it for?</span>
          <input required maxLength={80} placeholder="Logo design" value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="lk-f lk-f-a"><span>Amount (USD)</span>
          <input required inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <button className="btn" disabled={busy}>{busy ? "…" : "Create link"}</button>
      </form>
      {err && <p className="err small" style={{ marginTop: ".6rem" }}>{err}</p>}

      {loaded && links.length === 0 && (
        <div className="lk-empty"><b>No links yet</b><span>Create your first one above. Great for invoices, tips and one-off sales.</span></div>
      )}
      <ul className="lk-list">
        {links.map((l) => (
          <li className="lk-card" key={l.id}>
            <div className="lk-top">
              <div className="lk-amt">{Number(l.fiat_amount).toFixed(2)}<small>{l.fiat_currency}</small></div>
              <div className="lk-meta"><b>{l.title}</b><code>{l.url.replace(/^https?:\/\//, "")}</code></div>
            </div>
            <div className="lk-act">
              <CopyButton text={l.url} />
              <button type="button" className="btn ghost sm" onClick={() => setQr(qr === l.id ? null : l.id)}>{qr === l.id ? "Hide QR" : "QR code"}</button>
              <button type="button" className="link danger" onClick={() => turnOff(l.id)}>Turn off</button>
            </div>
            {qr === l.id && <div className="lk-qr"><div><QrCode value={l.url} label={`QR code for ${l.title}`} /></div><span>Scan to open this checkout on a phone.</span></div>}
          </li>
        ))}
      </ul>
    </div>
  );
}
