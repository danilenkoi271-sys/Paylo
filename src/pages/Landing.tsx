import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import Logo from "../components/Logo";
import Orb, { type OrbState } from "../components/Orb";
import { useReveal, useScrollVars } from "../hooks/useScroll";

// TODO(planned, not built yet): merchant-facing integration docs page and a copy-paste install prompt for
// Lovable / Emergent. Webhooks are intentionally not built (merchants confirm via /invoice-status).
// The "one click" messaging is product positioning; the one-click installer itself still has to be built.

const STEPS: { title: string; body: string; state: OrbState; rows: [string, string][] }[] = [
  { title: "Customer clicks pay", body: "They land on a small hosted checkout showing your business name and the price. Continuing locks the SOL amount for 15 minutes.",
    state: "idle", rows: [["Order", "24.00 USD"], ["Amount", "0.2831 SOL"], ["Locked for", "15 min"]] },
  { title: "We watch Solana", body: "They send SOL from any wallet, by QR code or copy and paste. Payoria checks the chain for that exact amount.",
    state: "waiting", rows: [["Status", "Waiting for payment"], ["Paid to", "Your wallet"], ["Checked", "Every ~20 s"]] },
  { title: "Paid", body: "Once the transfer is finalized the invoice is marked paid and the customer is sent to your success page. Your site confirms it with one status call.",
    state: "success", rows: [["Status", "Paid"], ["Settled to", "Your wallet, directly"], ["Next", "Redirect to your site"]] },
];

const FEATURES = [
  ["Set up in minutes", "Sign up, paste your wallet address, get an API key. No approval process and no SDK."],
  ["Built for AI app builders", "One HTTP call from Lovable, Emergent or any tool that can make a request."],
  ["Non-custodial", "Customers pay your address directly. Payoria never holds or moves your funds."],
  ["Server-side pricing", "Amounts and addresses are computed on the server, never taken from the browser."],
  ["Automatic detection", "Invoices are marked paid when the transfer is finalized on Solana, usually within a minute or two."],
  ["Keys stored as hashes", "API keys use strong randomness, are shown once, and only a hash is kept."],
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

  return (
    <>
      <div className="progress-bar" />
      <header className="nav">
        <div className="container nav-in">
          <Logo />
          <nav className="nav-links">
            <a className="l" href="#how">How it works</a>
            <a className="l" href="#integrate">Integrate</a>
            <a className="l" href="#why">Why Payoria</a>
            <Link className="btn sm ghost" to="/login">Log in</Link>
            <Link className="btn sm" to="/login">Sign up</Link>
          </nav>
        </div>
      </header>

      <main>
        <div className="container hero">
          <div>
            <h1 className="reveal in">The quickest, simplest way to accept SOL.</h1>
            <p className="lead reveal in" style={{ ["--d" as string]: "0.08s" }}>
              Install it into your Lovable or Emergent app in one click. Customers pay on a hosted checkout and the money goes straight to your wallet.
            </p>
            <div className="hero-cta reveal in" style={{ ["--d" as string]: "0.16s" }}>
              <Link className="btn lg" to="/login">Get started</Link>
              <a className="btn ghost lg" href="#how">How it works</a>
            </div>
            <p className="hero-note reveal in" style={{ ["--d" as string]: "0.24s" }}>Non-custodial. No monthly fee.</p>
          </div>
          <div className="hero-orb reveal in" style={{ ["--d" as string]: "0.1s" }}>
            <Orb size={280} state="idle" />
          </div>
        </div>

        <div className="container works reveal">
          <b>Works with</b><span>Lovable</span><span>Emergent</span><span>Any tool that can call an API</span>
        </div>

        <section className="block" id="how">
          <div className="container">
            <span className="eyebrow reveal">How it works</span>
            <h2 className="h2 reveal">From click to confirmed in three steps.</h2>
            <div className="showcase">
              <div className="showcase-sticky">
                <Orb size={200} state={STEPS[active].state} />
                <span className="cap">{STEPS[active].state}</span>
              </div>
              <div className="showcase-steps">
                {STEPS.map((s, i) => (
                  <div key={s.title} className={`step ${active === i ? "active" : ""}`} data-i={i} ref={(el) => { stepRefs.current[i] = el; }}>
                    <span className="n">0{i + 1}</span>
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
          <div className="container split">
            <div>
              <span className="eyebrow reveal">Integrate</span>
              <h2 className="h2 reveal">One call to create an invoice.</h2>
              <p className="lead reveal" style={{ marginTop: "1rem" }}>Create the invoice from your backend, send the customer to the checkout link, then confirm with a status check.</p>
            </div>
            <div className="codeblock reveal">
              <div className="code-top">POST /functions/v1/create-invoice</div>
              <pre>{`Authorization: Bearer pk_your_api_key

{ "amount": "24.00", "currency": "USD",
  "order_id": "order_1042" }

`}<span className="c">{"// response"}</span>{`
{ "invoice_id": "…",
  "checkout_url": ".../pay/…" }`}</pre>
            </div>
          </div>
        </section>

        <section className="block" id="why">
          <div className="container">
            <span className="eyebrow reveal">Why Payoria</span>
            <h2 className="h2 reveal">Only what a SOL checkout needs.</h2>
            <div className="flist">
              {FEATURES.map(([t, d], i) => (
                <div className="fitem reveal" key={t} style={{ ["--d" as string]: `${(i % 2) * 0.08}s` }}>
                  <h3>{t}</h3><p>{d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="block">
          <div className="container cta reveal">
            <h2 className="h2">Start accepting SOL today.</h2>
            <Link className="btn lg" to="/login">Create an account</Link>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-in">
          <Logo size={20} />
          <span>Test build. Payments are real SOL on the configured network, so use small amounts.</span>
        </div>
      </footer>
    </>
  );
}
