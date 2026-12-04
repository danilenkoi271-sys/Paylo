import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { LegalFooterLinks } from "./Legal";
import Logo from "../components/Logo";
import Orb, { type OrbState } from "../components/Orb";
import { useReveal, useScrollVars } from "../hooks/useScroll";

// TODO(planned, not built yet): merchant-facing integration docs page and a copy-paste install prompt for
// Lovable / Emergent. Webhooks are intentionally not built (merchants confirm via /invoice-status).
// The "one click" messaging is product positioning; the one-click installer itself still has to be built.

const STEPS: { title: string; body: string; state: OrbState; rows: [string, string][] }[] = [
  { title: "customer clicks pay", body: "A small hosted checkout shows your business name and the price. Continuing locks the SOL amount for 15 minutes.",
    state: "idle", rows: [["order", "24.00 USD"], ["amount", "0.2831 SOL"], ["locked", "15 min"]] },
  { title: "we watch solana", body: "They send SOL from any wallet, by QR code or copy and paste. Payfi checks the chain for that exact amount.",
    state: "waiting", rows: [["status", "waiting"], ["paid to", "your wallet"], ["checked", "every ~20s"]] },
  { title: "paid", body: "Once the transfer is finalized the invoice is marked paid and the customer is sent to your success page. Your site confirms it with one status call.",
    state: "success", rows: [["status", "paid"], ["settled to", "your wallet"], ["next", "redirect to site"]] },
];

const FEATURES: [string, string][] = [
  ["Set up in minutes", "Sign up, paste your wallet address, get an API key. No approval process, no SDK."],
  ["Made for AI app builders", "One HTTP call from Lovable, Emergent or anything that can make a request."],
  ["Non-custodial", "Customers pay your address directly. Payfi never holds or moves your funds."],
  ["Server-side pricing", "Amounts and addresses are computed on the server, never taken from the browser."],
  ["Automatic detection", "Invoices flip to paid when the transfer is finalized on Solana, usually within a minute or two."],
  ["Keys stored as hashes", "API keys use strong randomness, are shown once, and only a hash is kept."],
];

function useHeroSize() {
  const [s, setS] = useState(() => Math.min(640, Math.round(window.innerWidth * 0.9)));
  useEffect(() => {
    const f = () => setS(Math.min(640, Math.round(window.innerWidth * 0.9)));
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);
  return s;
}

export default function Landing() {
  useReveal();
  useScrollVars();
  const heroSize = useHeroSize();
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
        <section className="hero">
          <div className="hero-orb"><Orb size={heroSize} state="working" density={1} dotSize={1.4} /></div>
          <div className="container hero-copy">
            <h1><span><i>accept sol.</i></span><span><i>in one click.</i></span></h1>
            <p className="sub reveal in" style={{ ["--d" as string]: "0.4s" }}>The quickest, simplest payment processor. Built for Lovable, Emergent and every vibe-coded app.</p>
            <div className="hero-cta reveal in" style={{ ["--d" as string]: "0.5s" }}>
              <Link className="btn lg" to="/login">get started →</Link>
              <a className="btn ghost lg" href="#how">how it works</a>
            </div>
          </div>
        </section>

        <div className="container specs reveal">
          {[["network", "solana"], ["custody", "none"], ["detection", "~1 min"], ["works with", "lovable, emergent, any api"]].map(([k, v]) => (
            <div className="spec" key={k}><span>{k}</span>{v}</div>
          ))}
        </div>

        <section className="block" id="how">
          <div className="container">
            <div className="sec-head"><span className="tag reveal">[01] how it works</span><h2 className="reveal">click, pay, confirmed.</h2></div>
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
            <div className="sec-head"><span className="tag reveal">[02] integrate</span><h2 className="reveal">one call to create an invoice.</h2></div>
            <div className="split">
              <p className="lead reveal">Create the invoice from your backend, send the customer to the checkout link, then confirm with a status check.</p>
              <div className="codeblock reveal">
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
            <div className="sec-head"><span className="tag reveal">[03] why payfi</span><h2 className="reveal">only what a sol checkout needs.</h2></div>
            <div className="rows">
              {FEATURES.map(([t, d], i) => (
                <div className="row-item reveal" key={t}>
                  <span className="tag">0{i + 1}</span><h3>{t}</h3><p>{d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="block">
          <div className="container cta reveal">
            <h2>start accepting sol today.</h2>
            <Link className="btn lg" to="/login">create an account →</Link>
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
