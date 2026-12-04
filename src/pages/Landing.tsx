import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Logo from "../components/Logo";
import Orb, { type OrbState } from "../components/Orb";
import { useReveal, useScrollVars } from "../hooks/useScroll";

// TODO(planned, not built yet): merchant-facing integration docs page and a copy-paste install prompt for
// Lovable / Emergent. Webhooks are intentionally not built (merchants confirm via /invoice-status).
// The "one click" and "works with Lovable/Emergent" messaging below is the product positioning; the
// one-click installer itself still has to be built.

const TOOLS = ["Lovable", "Emergent", "Bolt", "Cursor", "Replit", "v0", "Claude Code", "Any app that can call an API"];

const STEPS: { title: string; body: string; state: OrbState; rows: [string, string][] }[] = [
  { title: "Your customer hits Pay", body: "They land on a clean hosted checkout with your name and the price in their currency. One tap locks the SOL price for 15 minutes.", state: "idle",
    rows: [["Order", "$24.00 USD"], ["You receive", "0.2831 SOL"], ["Price locked", "15:00"]] },
  { title: "We watch the chain for you", body: "They send SOL from any wallet, by QR or copy-paste. The orb ripples while Payoria checks Solana for that exact payment.", state: "waiting",
    rows: [["Status", "Waiting for payment"], ["Network", "Solana"], ["Goes to", "Your own wallet"]] },
  { title: "Paid. Your site knows.", body: "As soon as the transfer is confirmed, the invoice flips to paid and the customer is sent back to your success page.", state: "success",
    rows: [["Status", "Paid ✓"], ["Settled to", "Your wallet, directly"], ["Redirect", "yourshop.com/thanks"]] },
];

const FEATURES = [
  { i: "⚡", t: "Quickest to set up", d: "Sign up, paste your wallet address, get an API key. No KYC forms, no waiting for approval, no SDK to wrangle." },
  { i: "🧩", t: "Made for vibe coding", d: "Built to drop into Lovable, Emergent and other AI app builders. Your app only needs to make one API call." },
  { i: "🔐", t: "Non-custodial", d: "Customers pay straight to the address you give us. Payoria never holds your money and cannot move it." },
  { i: "🔒", t: "Prices you can trust", d: "Amounts and addresses are computed on our server, never taken from the browser, and locked for 15 minutes." },
  { i: "🛰️", t: "Automatic detection", d: "We watch Solana for you and mark invoices paid, typically within a minute or two of the transfer." },
  { i: "🗝️", t: "Keys done right", d: "API keys are generated with strong randomness, shown once, and stored only as a hash." },
];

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

  const marquee = [...TOOLS, ...TOOLS];

  return (
    <>
      <div className="bg-aurora" /><div className="bg-grid" /><div className="progress-bar" />
      <header className="nav">
        <div className="container nav-in">
          <Logo />
          <nav className="nav-links">
            <a className="l" href="#how">How it works</a>
            <a className="l" href="#vibe">Vibe coding</a>
            <a className="l" href="#features">Features</a>
            <Link className="btn sm ghost" to="/login">Log in</Link>
            <Link className="btn sm" to="/login">Start free</Link>
          </nav>
        </div>
      </header>

      <main>
        <div className="container hero">
          <div>
            <span className="pill reveal in"><span className="dot" /> Solana payments, live</span>
            <h1 className="reveal in" style={{ ["--d" as string]: "0.05s" }}>
              The <span className="grad-text">quickest, simplest</span> way to accept SOL.
            </h1>
            <p className="lead reveal in" style={{ ["--d" as string]: "0.12s" }}>
              One-click install into your Lovable or Emergent app. Customers pay on a beautiful hosted checkout, the money lands straight in your own wallet.
            </p>
            <div className="hero-cta reveal in" style={{ ["--d" as string]: "0.2s" }}>
              <Link className="btn lg" to="/login">Get started in one click →</Link>
              <a className="btn ghost lg" href="#how">See how it works</a>
            </div>
            <div className="hero-trust reveal in" style={{ ["--d" as string]: "0.3s" }}>
              <span>Non-custodial</span><span>No monthly fee</span><span>Built for vibe coders</span>
            </div>
          </div>
          <div className="hero-orb reveal in" style={{ ["--d" as string]: "0.15s" }}>
            <Orb size={340} state="idle" />
          </div>
        </div>

        <div className="marquee reveal" id="vibe">
          <div className="marquee-track">
            {marquee.map((t, i) => (<span className="marquee-item" key={i}><i />{t}</span>))}
          </div>
        </div>

        <section className="block">
          <div className="container center">
            <span className="eyebrow reveal">Built for vibe coders</span>
            <h2 className="h2 reveal">Ship your app. <span className="grad-text">Get paid in SOL.</span></h2>
            <p className="lead center reveal">Payoria works with AI app builders like <strong>Lovable</strong> and <strong>Emergent</strong>, and any tool that can make an HTTP request. No payment expertise needed.</p>
            <div className="tool-row">
              {["Lovable", "Emergent", "Any API-capable builder"].map((t, i) => (
                <span key={t} className="tool-chip reveal" style={{ ["--d" as string]: `${i * 0.1}s` }}>✦ {t}</span>
              ))}
            </div>
          </div>
        </section>

        <section className="block" id="how">
          <div className="container">
            <span className="eyebrow reveal">How it works</span>
            <h2 className="h2 reveal">From click to confirmed,<br />in three calm steps.</h2>
            <div className="showcase">
              <div className="showcase-sticky reveal left">
                <Orb size={260} state={STEPS[active].state} />
                <p className="muted small" style={{ marginTop: "1.5rem" }}>Live preview of the checkout orb</p>
              </div>
              <div className="showcase-steps">
                {STEPS.map((s, i) => (
                  <div key={s.title} className={`step ${active === i ? "active" : ""}`} data-i={i} ref={(el) => { stepRefs.current[i] = el; }}>
                    <span className="num">{i + 1}</span>
                    <h3>{s.title}</h3>
                    <p>{s.body}</p>
                    <div className="mini-card">
                      {s.rows.map(([a, b]) => (<div className="row" key={a}><span className="muted">{a}</span><strong>{b}</strong></div>))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="block">
          <div className="container grid2" style={{ alignItems: "center", marginTop: 0 }}>
            <div>
              <span className="eyebrow reveal">One API call</span>
              <h2 className="h2 reveal">Your whole integration fits on a napkin.</h2>
              <p className="lead reveal" style={{ marginTop: "1.2rem" }}>Create an invoice from your backend, send the customer to the checkout link, then confirm with a status check. That is all.</p>
            </div>
            <div className="codeblock reveal right">
              <div className="code-top"><i /><i /><i /><span>create-invoice</span></div>
              <pre>{`POST /functions/v1/create-invoice
Authorization: Bearer pk_your_api_key

{ "amount": "24.00", "currency": "USD",
  "order_id": "order_1042" }

`}<span className="c">// response</span>{`
{ "invoice_id": "…",
  "checkout_url": ".../pay/…" }`}</pre>
            </div>
          </div>
        </section>

        <section className="block" id="features">
          <div className="container">
            <span className="eyebrow reveal">Why Payoria</span>
            <h2 className="h2 reveal">Everything you need.<br /><span className="grad-text">Nothing you don't.</span></h2>
            <div className="grid3">
              {FEATURES.map((f, i) => (
                <div className="gcard reveal" key={f.t} style={{ ["--d" as string]: `${(i % 3) * 0.1}s` }}>
                  <div className="ico">{f.i}</div>
                  <h3>{f.t}</h3>
                  <p>{f.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="block">
          <div className="container">
            <div className="cta-box reveal">
              <Orb size={150} state="success" />
              <h2 className="h2">Start accepting SOL today.</h2>
              <p className="lead center" style={{ margin: "1rem auto 2rem" }}>Create an account, paste your wallet address, and run a test checkout in minutes.</p>
              <Link className="btn lg" to="/login">Create your free account →</Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-in">
          <Logo size={22} />
          <span>Test build. Payments are real SOL on the configured network, use small amounts.</span>
        </div>
      </footer>
    </>
  );
}
