import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { LegalFooterLinks } from "./Legal";
import Logo from "../components/Logo";
import Orb, { type OrbState } from "../components/Orb";
import { CountUp, useReveal, useScrollVars } from "../hooks/useScroll";

// TODO(planned, not built yet): merchant-facing integration docs page and a copy-paste install prompt for
// Lovable / Emergent. Webhooks are intentionally not built (merchants confirm via /invoice-status).
// The "one click" messaging is product positioning; the one-click installer itself still has to be built.

const STEPS: { title: string; body: string; state: OrbState; rows: [string, string][] }[] = [
  { title: "customer clicks pay", body: "A small hosted checkout shows your business name and the price. Continuing locks the SOL amount for 15 minutes.",
    state: "idle", rows: [["order", "24.00 USD"], ["amount", "0.2831 SOL"], ["locked", "15 min"]] },
  { title: "they send sol", body: "They send SOL from any wallet, by QR code or copy and paste, then press I have paid. Payfi checks the chain once for that exact amount.",
    state: "waiting", rows: [["status", "checking"], ["paid to", "your wallet"], ["checked", "on I have paid"]] },
  { title: "paid", body: "Once the transfer is finalized the invoice is marked paid and the customer is sent to your success page. Your site confirms it with one status call.",
    state: "success", rows: [["status", "paid"], ["settled to", "your wallet"], ["next", "redirect to site"]] },
];

const FEATURES: [string, string][] = [
  ["Set up in minutes", "Sign up, paste your wallet address, get an API key. No approval process, no SDK."],
  ["Made for AI app builders", "One HTTP call from Lovable, Emergent or anything that can make a request."],
  ["Non-custodial", "Customers pay your address directly. Payfi never holds or moves your funds."],
  ["Server-side pricing", "Amounts and addresses are computed on the server, never taken from the browser."],
  ["Checked on demand", "Customers press I have paid and we look at the chain once. No background polling."],
  ["Keys stored as hashes", "API keys use strong randomness, are shown once, and only a hash is kept."],
];

const BUILT_FOR = ["lovable", "emergent", "bolt", "replit", "v0", "cursor", "any api"];

/** Sample data only: a stylised preview of the product, not real transactions. */
function Mock() {
  const bars = [18, 32, 26, 44, 38, 58, 50, 72, 64, 88, 76, 100];
  return (
    <div className="mock" aria-hidden="true">
      <div className="mcard m-left">
        <div className="mc-top"><i /> Invoices</div>
        {[["order_1042", "24.00", "paid"], ["order_1043", "9.99", "paid"], ["order_1044", "59.00", "waiting"], ["order_1045", "4.50", "expired"]].map(([o, a, st]) => (
          <div className="mrow" key={o}><span>{o}</span><b>{a}</b><em className={st}>{st}</em></div>
        ))}
      </div>
      <div className="mcard m-mid">
        <div className="mc-top"><i /> Revenue · 14 days</div>
        <div className="m-big">$<CountUp to={1284} />.50 <small>USD</small></div>
        <div className="m-bars">{bars.map((h, i) => <span key={i} style={{ height: `${h}%`, ["--i" as string]: i }} />)}</div>
      </div>
      <div className="mcard m-right">
        <div className="mc-top"><i /> Checkout</div>
        <div className="m-pay">Pay Coffee Co</div>
        <div className="m-amt">2.99 <small>USD</small></div>
        <div className="mrow"><span>send</span><b>0.0155435 SOL</b></div>
        <div className="m-btn">I have paid</div>
      </div>
      <span className="m-note">sample data</span>
    </div>
  );
}

export default function Landing() {
  useReveal();
  useScrollVars();
  const [active, setActive] = useState(0);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i)); }),
      { rootMargin: "-42% 0px -42% 0px" },
    );
    stepRefs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);

  return (
    <>
      <div className="progress-bar" />
      <header className="nav">
        <div className="container nav-in">
          <Logo />
          <nav className="nav-links">
            <a className="l" href="#how">how it works</a>
            <a className="l" href="#integrate">integrate</a>
            <a className="l" href="#why">why payfi</a>
            <Link className="btn sm ghost" to="/login">log in</Link>
            <Link className="btn sm" to="/login">sign up</Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="hero2">
          <div className="glow" aria-hidden="true"><span className="rays" /></div>
          <div className="container hero2-in">
            <span className="pill reveal in"><i /> no kyc · 0% fees · solana</span>
            <h1 className="hd">
              <span><i>Accept <em className="ser">SOL</em></i></span>
              <span><i>in <em className="ser">one</em> click.</i></span>
            </h1>
            <p className="sub reveal in" style={{ ["--d" as string]: "0.45s" }}>The quickest, simplest payment processor. Built for Lovable, Emergent and every vibe-coded app. Paid straight into your own wallet.</p>
            <div className="hero-cta reveal in" style={{ ["--d" as string]: "0.55s" }}>
              <Link className="btn lg" to="/login">Start free</Link>
              <a className="btn ghost lg" href="#how">How it works</a>
            </div>
            <div className="hstat hs-l1 reveal in" style={{ ["--d" as string]: "0.7s" }}><b><CountUp to={0} suffix="%" /></b><span>platform fees</span></div>
            <div className="hstat hs-l2 reveal in" style={{ ["--d" as string]: "0.8s" }}><b>No KYC</b><span>just a wallet</span></div>
            <div className="hstat hs-r1 reveal in" style={{ ["--d" as string]: "0.7s" }}><b><CountUp to={1} /> call</b><span>to create an invoice</span></div>
            <div className="hstat hs-r2 reveal in" style={{ ["--d" as string]: "0.8s" }}><b><CountUp to={15} /> min</b><span>price lock</span></div>
          </div>
          <Mock />
        </section>

        <section className="band">
          <div className="container band-grid">
            <div className="band-cell reveal from-left">
              <span className="tag">[ identity ]</span>
              <h2><em className="ser">No</em> KYC.</h2>
              <p>No documents, no approval queue, no waiting. Sign up with an email, paste your wallet address and start taking payments.</p>
            </div>
            <div className="band-cell reveal from-right" style={{ ["--d" as string]: "0.1s" }}>
              <span className="tag">[ fees ]</span>
              <h2 className="lime"><CountUp to={0} suffix="%" /> <em className="ser">fees.</em></h2>
              <p>Payfi takes nothing from your sales. Customers pay your wallet directly. Solana's tiny network fee is paid by the sender.</p>
            </div>
          </div>
          <p className="container band-foot">We don't charge fees today and will give notice before that ever changes. We may ask for more information where the law requires it.</p>
        </section>

        <div className="marquee reveal" aria-label="Works with">
          <div className="marquee-track">
            {[...BUILT_FOR, ...BUILT_FOR, ...BUILT_FOR].map((n, i) => <span key={i}>{n}<i>/</i></span>)}
          </div>
        </div>

        <section className="block" id="how">
          <div className="container">
            <div className="sec-head"><span className="tag reveal">[01] how it works</span><h2 className="reveal">Click, <em className="ser">pay</em>, confirmed.</h2></div>
            <div className="showcase">
              <div className="showcase-sticky">
                <Orb size={280} state={STEPS[active].state} density={2.4} dotSize={1.8} />
                <span className="cap">[ {STEPS[active].state} ]</span>
              </div>
              <div className="showcase-steps">
                {STEPS.map((s, i) => (
                  <div key={s.title} className={`step ${active === i ? "active" : ""}`} data-i={i} ref={(el) => { stepRefs.current[i] = el; }}>
                    <span className="tag">step 0{i + 1}</span>
                    <h3>{s.title}</h3>
                    <p>{s.body}</p>
                    <div className="kv">{s.rows.map(([a, b]) => (<div key={a}><span>{a}</span><b>{b}</b></div>))}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="block" id="integrate">
          <div className="container">
            <div className="sec-head"><span className="tag reveal">[02] integrate</span><h2 className="reveal">One call to create an <em className="ser">invoice.</em></h2></div>
            <div className="split">
              <p className="lead reveal from-left">Create the invoice from your backend, send the customer to the checkout link, then confirm with a status check. Or copy one ready-made prompt from your dashboard into Lovable or Emergent and let it wire everything up.</p>
              <div className="codeblock reveal from-right">
                <div className="code-top"><span>POST /functions/v1/create-invoice</span><span>json</span></div>
                <pre>{`Authorization: Bearer pk_your_api_key

{ "amount": "24.00", "currency": "USD",
  "order_id": "order_1042" }

`}<span className="c">{"// response"}</span>{`
{ "invoice_id": "…",
  "checkout_url": ".../pay/…" }`}</pre>
              </div>
            </div>
          </div>
        </section>

        <section className="block" id="why">
          <div className="container">
            <div className="sec-head"><span className="tag reveal">[03] why payfi</span><h2 className="reveal">Only what a <em className="ser">sol</em> checkout needs.</h2></div>
            <div className="rows">
              {FEATURES.map(([t, d], i) => (
                <div className="row-item reveal" style={{ ["--d" as string]: `${i * 0.05}s` }} key={t}>
                  <span className="tag">0{i + 1}</span><h3>{t}</h3><p>{d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="block final">
          <div className="container cta reveal">
            <h2>Start accepting <em className="ser">sol</em> today.</h2>
            <Link className="btn lg" to="/login">Create an account</Link>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-in">
          <Logo size={22} />
          <span className="footer-r"><span>test build · payments are real SOL, use small amounts</span><LegalFooterLinks /></span>
        </div>
      </footer>
    </>
  );
}
