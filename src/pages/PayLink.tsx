import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { LogoMark } from "../components/Logo";
import { LegalFooterLinks } from "./Legal";
import { getLink, startLink, type LinkInfo } from "../lib/api";

/** Public landing page of a merchant payment link: shows what is being paid, then opens a fresh checkout. */
export default function PayLink() {
  const { linkId = "" } = useParams();
  const nav = useNavigate();
  const [info, setInfo] = useState<LinkInfo | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getLink(linkId)
      .then((l) => { setInfo(l); setState("ready"); })
      .catch((e) => setState(e?.httpStatus === 404 || e?.httpStatus === 400 ? "missing" : "error"));
  }, [linkId]);

  async function pay() {
    setBusy(true);
    try { nav(`/pay/${(await startLink(linkId)).invoice_id}`); }
    catch { setState("error"); setBusy(false); }
  }

  return (
    <div className="pay-wrap">
      <div className="pay-card">
        <div className="pay-top"><span className="brand"><LogoMark size={22} />payfi</span></div>
        {state === "loading" && <p className="muted" style={{ margin: "2rem 0" }}>Loading…</p>}
        {state === "missing" && <p style={{ margin: "2rem 0" }}>This payment link does not exist or was turned off.</p>}
        {state === "error" && <p style={{ margin: "2rem 0" }}>Could not start the checkout. Please try again.</p>}
        {state === "ready" && info && (
          <div className="link-body">
            <p className="pay-merchant">{info.business}</p>
            <h1 className="link-title">{info.title}</h1>
            <p className="pay-amount">{Number(info.amount).toFixed(2)}<small>{info.currency}</small></p>
            <button className="btn lg block" onClick={pay} disabled={busy}>{busy ? "Opening checkout…" : "Pay with Solana"}</button>
            <p className="muted small" style={{ marginTop: "0.9rem" }}>You will see the exact SOL amount on the next screen.</p>
          </div>
        )}
        <div className="pay-foot"><LegalFooterLinks /></div>
      </div>
    </div>
  );
}
