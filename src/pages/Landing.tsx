import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { LegalFooterLinks } from "./Legal";
import Logo from "../components/Logo";
import Orb, { type OrbState } from "../components/Orb";
import { CountUp, useReveal, useScrollVars } from "../hooks/useScroll";

// Webhooks are intentionally not built (merchants confirm via /invoice-status).

const STEPS: { title: string; body: string; state: OrbState; rows: [string, string][] }[] = [
  { title: "Customer clicks pay", body: "A small hosted checkout shows your business name and the price. Continuing locks the SOL amount for 15 minutes.",
    state: "idle", rows: [["Order", "24.00 USD"], ["Amount", "0.2831 SOL"], ["Locked for", "15 min"]] },
  { title: "They send SOL", body: "They send SOL from any wallet, by QR code or copy and paste, then press I have paid. Payfi checks the chain once for that exact amount.",
    state: "waiting", rows: [["Status", "Checking"], ["Paid to", "Your wallet"], ["Checked", "On I have paid"]] },
  { title: "You get paid", body: "Once the transfer is finalized the invoice is marked paid and the customer is sent to your success page. Your site confirms it with one status call.",
    state: "success", rows: [["Status", "Paid"], ["Settled to", "Your wallet"], ["Next", "Redirect to site"]] },
];

const FEATURES: [string, string][] = [
  ["Set up in minutes", "Sign up, paste your wallet address, get an API key. No approval process, no SDK."],
  ["Made for AI app builders", "One HTTP call from Lovable, Emergent or anything that can make a request."],
  ["Non-custodial", "Customers pay your address directly. Payfi never holds or moves your funds."],
  ["Server-side pricing", "Amounts and addresses are computed on the server, never taken from the browser."],
  ["Checked on demand", "Customers press I have paid and we look at the chain once. No background polling."],
  ["Keys stored as hashes", "API keys use strong randomness, are shown once, and only a hash is kept."],
];

const BUILT_FOR = ["Lovable", "Emergent", "Bolt", "Replit", "v0", "Cursor", "Any API"];

const Check = () => (<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>);

/** Sample data only: a stylised preview of the product, not real transactions. */
function Scene() {
  const bars = [30, 44, 36, 58, 50, 72, 64, 90];
  return (
    <div className="scene" aria-hidden="true">
      <span className="blob b1" /><span className="blob b2" />
      <div className="ccard">
        <div className="cc-top"><span className="cc-brand">Coffee Co</span><span className="cc-timer">14:32</span></div>
        <div className="cc-amt">2.99 <small>USD</small></div>
        <div className="cc-mid"><Orb size={86} state="working" density={1.6} dotSize={1.5} /><div className="cc-facts"><span>Send exactly</span><b>0.0155435 SOL</b><span>To address</span><b>A4xe…nmRMh</b></div></div>
        <div className="cc-btn">I have paid</div>
      </div>
      <div className="sticker st-rev"><span>Revenue</span><b>$<CountUp to={1284} />.50</b><div className="mini">{bars.map((h, i) => <i key={i} style={{ height: `${h}%`, ["--i" as string]: i }} />)}</div></div>
      <div className="sticker st-paid"><Check /> Payment received</div>
      <div className="sticker st-fee"><b>0%</b> fees</div>
      <span className="scene-note">sample data</span>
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
            <a className="l" href="#how">How it works</a>
            <a className="l" href="#integrate">Integrate</a>
            <a className="l" href="#why">Why Payfi</a>
            <Link className="btn sm ghost" to="/login">Log in</Link>
            <Link className="btn sm" to="/login">Sign up</Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="hero3">
          <div className="container hero3-in">
            <div className="hero3-copy">
              <span className="badge reveal in"><i /> Solana payments, made simple</span>
              <h1 className="hd">
                <span><i>Get paid in SOL,</i></span>
                <span><i>the <mark>easy</mark> way.</i></span>
              </h1>
              <p className="sub reveal in" style={{ ["--d" as string]: "0.4s" }}>The quickest payment processor for Lovable, Emergent and every vibe-coded app. Customers pay straight into your own wallet.</p>
              <div className="hero-cta reveal in" style={{ ["--d" as string]: "0.5s" }}>
                <Link className="btn lg" to="/login">Start for free</Link>
                <a className="btn ghost lg" href="#how">See how it works</a>
              </div>
              <ul className="ticks reveal in" style={{ ["--d" as string]: "0.6s" }}>
                <li><Check /> No KYC</li><li><Check /> 0% fees</li><li><Check /> You hold the funds</li>
              </ul>
            </div>
            <Scene />
          </div>
        </section>

        <div className="marquee reveal" aria-label="Works with">
          <div className="marquee-track">
            {[...BUILT_FOR, ...BUILT_FOR, ...BUILT_FOR].map((n, i) => <span key={i}>{n}</span>)}
          </div>
        </div>

        <section className="block" id="perks">
          <div className="container">
            <h2 className="sec reveal">Everything you need,<br />nothing you don't.</h2>
            <div className="bento">
              <div className="tile t-lilac big reveal from-left">
                <span className="tile-tag">Identity</span>
                <h3>No KYC.</h3>
                <p>No documents, no approval queue, no waiting. Sign up with an email, paste your wallet address and start taking payments.</p>
              </div>
              <div className="tile t-lime big reveal from-right" style={{ ["--d" as string]: "0.08s" }}>
                <span className="tile-tag">Fees</span>
                <h3><CountUp to={0} suffix="%" /> fees.</h3>
                <p>Payfi takes nothing from your sales. Solana's tiny network fee is paid by the sender.</p>
              </div>
              <div className="tile t-sky reveal" style={{ ["--d" as string]: "0.05s" }}>
                <span className="tile-tag">Integration</span>
                <h3><CountUp to={1} /> call</h3>
                <p>One request creates an invoice. Or paste a ready-made prompt into your AI site builder.</p>
              </div>
              <div className="tile t-peach reveal" style={{ ["--d" as string]: "0.1s" }}>
                <span className="tile-tag">Custody</span>
                <h3>Your wallet</h3>
                <p>Funds go directly to you. Payfi never holds or moves them.</p>
              </div>
              <div className="tile t-butter reveal" style={{ ["--d" as string]: "0.15s" }}>
                <span className="tile-tag">Price lock</span>
                <h3><CountUp to={15} /> min</h3>
                <p>The SOL price is locked once the customer starts paying.</p>
              </div>
            </div>
            <p className="fine reveal">We don't charge fees today and will give notice before that ever changes. We may ask for more information where the law requires it.</p>
          </div>
        </section>

        <section className="block alt" id="how">
          <div className="container">
            <h2 className="sec reveal">Click, pay, <mark>done.</mark></h2>
            <div className="showcase">
              <div className="showcase-sticky">
                <div className="orb-card">
                  <Orb size={250} state={STEPS[active].state} density={2.4} dotSize={1.8} />
                  <span className="cap">{STEPS[active].state === "success" ? "Paid" : STEPS[active].state === "waiting" ? "Checking" : "Ready"}</span>
                </div>
              </div>
              <div className="showcase-steps">
                {STEPS.map((s, i) => (
                  <div key={s.title} className={`step ${active === i ? "active" : ""}`} data-i={i} ref={(el) => { stepRefs.current[i] = el; }}>
                    <span className="num">{i + 1}</span>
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
            <h2 className="sec reveal">One call to create<br />an invoice.</h2>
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

        <section className="block alt" id="why">
          <div className="container">
            <h2 className="sec reveal">Why <mark>Payfi.</mark></h2>
            <div className="feat">
              {FEATURES.map(([t, d], i) => (
                <div className="feat-item reveal" style={{ ["--d" as string]: `${(i % 3) * 0.07}s` }} key={t}>
                  <span className="dot"><Check /></span><h3>{t}</h3><p>{d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="block final">
          <div className="container">
            <div className="cta reveal">
              <h2>Ready to get paid in SOL?</h2>
              <p>Create an account in a minute. No documents, no fees.</p>
              <Link className="btn dark lg" to="/login">Create an account</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-in">
          <Logo size={22} />
          <span className="footer-r"><span>Test build · payments are real SOL, use small amounts</span><LegalFooterLinks /></span>
        </div>
      </footer>
    </>
  );
}
