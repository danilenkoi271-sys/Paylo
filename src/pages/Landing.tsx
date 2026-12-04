import SphereOrb from "../components/SphereOrb";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { LegalFooterLinks } from "./Legal";
import Logo, { LogoMark } from "../components/Logo";
import Orb from "../components/Orb";
import { CountUp, ScrubText, useReveal, useScrollVars, useScrub, useStep } from "../hooks/useScroll";

// Webhooks are intentionally not built (merchants confirm via /invoice-status).
// All numbers shown in the mock-ups are sample data, not real transactions.

const GLIDE_AT = 120;  // px from the top of the window where the orb leaves the phone

const TOOLS: { name: string; line: string }[] = [
  { name: "Lovable", line: "Paste the ready-made prompt from your dashboard and Lovable wires up the checkout for you." },
  { name: "Emergent", line: "Same prompt, same result: a Buy button, a hosted checkout and a thank-you page that verifies payment." },
  { name: "Bolt", line: "Anything that can send one HTTP request can create an invoice. Bolt can." },
  { name: "Replit", line: "Call create-invoice from your server, keep your API key as a secret, redirect the customer." },
  { name: "v0", line: "Generate the storefront, add one server action that creates the invoice." },
  { name: "Cursor", line: "Drop in a single function. No SDK, no wallet code, no webhooks to host." },
];

const STEPS = [
  { t: "Customer clicks pay", d: "A hosted checkout shows your business name and the price. Continuing locks the SOL amount for 15 minutes." },
  { t: "They send SOL", d: "From any wallet, by QR code or copy and paste. They press I have paid and Payfi checks the chain for that exact amount." },
  { t: "You get paid", d: "The invoice flips to paid, the customer lands on your success page, and your site confirms it with one status call." },
];

const FEATURES: [string, string][] = [
  ["Set up in minutes", "Sign up, paste your wallet address, get an API key. No approval process, no SDK."],
  ["Made for AI app builders", "One HTTP call from Lovable, Emergent or anything that can make a request."],
  ["Non-custodial", "Customers pay your address directly. Payfi never holds or moves your funds."],
  ["Server-side pricing", "Amounts and addresses are computed on the server, never taken from the browser."],
  ["Checked on demand", "Customers press I have paid and we look at the chain once. No background polling."],
  ["Keys stored as hashes", "API keys use strong randomness, are shown once, and only a hash is kept."],
];

const Arrow = ({ d }: { d: string }) => (<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>);
const Check = () => (<svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>);

/** The idle orb from thinking-orbs, turning slowly. Used everywhere the old gradient card was. */
function SlowOrb({ size, className = "" }: { size: number; className?: string }) {
  return <div className={className} aria-hidden="true"><Orb size={size} state="idle" speed={0.3} density={1.35} dotSize={1.6} /></div>;
}

function useOrbSize(max: number, vw: number) {
  const calc = () => Math.round(Math.min(max, window.innerWidth * vw, window.innerHeight * 0.46));
  const [n, setN] = useState(calc);
  useEffect(() => { const f = () => setN(calc()); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  return n;
}

function Phone({ slot }: { slot: React.RefObject<HTMLDivElement> }) {
  return (
    <div className="iphone" aria-hidden="true">
      <i className="ib ib-action" /><i className="ib ib-up" /><i className="ib ib-down" /><i className="ib ib-power" />
      <div className="iphone-bezel">
        <div className="iphone-screen">
          <div className="island"><i /></div>
          <div className="sbar">
            <span className="sb-time">9:41</span>
            <span className="sb-icons">
              <svg width="18" height="12" viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="0.8" /><rect x="5" y="5.5" width="3" height="6.5" rx="0.8" /><rect x="10" y="3" width="3" height="9" rx="0.8" /><rect x="15" y="0" width="3" height="12" rx="0.8" /></svg>
              <svg width="17" height="12" viewBox="0 0 17 12" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M1.2 4.3a10 10 0 0114.6 0" /><path d="M3.9 7.1a6.2 6.2 0 019.2 0" /><circle cx="8.5" cy="10.3" r="1.1" fill="currentColor" stroke="none" /></svg>
              <svg width="27" height="13" viewBox="0 0 27 13"><rect x="0.5" y="0.5" width="22" height="12" rx="3.6" fill="none" stroke="currentColor" opacity="0.45" /><rect x="2" y="2" width="19" height="9" rx="2.4" fill="currentColor" /><path d="M24.2 4.4v4.2c.9-.3 1.6-1.2 1.6-2.1s-.7-1.8-1.6-2.1z" fill="currentColor" opacity="0.5" /></svg>
            </span>
          </div>
          <div className="phone-head"><span className="av">P</span><span className="ph-r"><i /><i /></span></div>
          <div className="ph-orb" ref={slot} />
          <div className="ph-lab">Received this month</div>
          <div className="ph-bal">$<CountUp to={1284} /><span>.50</span></div>
          <div className="ph-acts">
            {[["Invoices", "M12 5v14M5 12h14"], ["Paid", "M5 12.5l4.5 4.5L19 7"], ["Keys", "M7 14a4 4 0 118 0M15 14h6"], ["Details", "M4 12s3-6 8-6 8 6 8 6-3 6-8 6-8-6-8-6z"]].map(([l, d]) => (
              <div key={l}><span><Arrow d={d} /></span>{l}</div>
            ))}
          </div>
          <div className="ph-list">
            <b>Recent</b>
            {[["order_1042", "+24.00", "paid"], ["order_1043", "+9.99", "paid"], ["order_1044", "59.00", "failed"]].map(([o, a, st]) => (
              <div key={o}><span>{o}</span><em className={st}>{st}</em><i>{a}</i></div>
            ))}
          </div>
          <span className="home-bar" />
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  useReveal();
  useScrollVars();
  const scrubRef = useRef<HTMLElement>(null);
  const stepsRef = useRef<HTMLElement>(null);
  useScrub(scrubRef);
  useScrub(stepsRef);
  const step = useStep(stepsRef, 3);
  const bigOrb = useOrbSize(560, 0.8);
  const slotA = useRef<HTMLDivElement>(null);
  const slotB = useRef<HTMLDivElement>(null);
  const glideRef = useRef<HTMLDivElement>(null);
  const glideInner = useRef<HTMLDivElement>(null);

  // One orb that glides from the phone to the big scroll section (and tilts/shrinks inside it).
  useEffect(() => {
    let raf = 0;
    const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const g = glideRef.current, gi = glideInner.current, A = slotA.current, B = slotB.current, S = scrubRef.current;
      if (!g || !gi || !A || !B || !S || document.hidden) return;
      const a = A.getBoundingClientRect(), b = B.getBoundingClientRect(), sc = S.getBoundingClientRect();
      const scrubTop = sc.top + window.scrollY;
      // The orb stays locked in its spot on the phone screen until that spot is about to scroll out of view
      // (its top reaches GLIDE_AT px from the top of the window). Only then does it glide to the big position,
      // arriving exactly when the scroll section's stage is in place.
      const docTopA = a.top + window.scrollY;
      const startScroll = Math.min(docTopA - GLIDE_AT, scrubTop - 200);
      const t = Math.min(1, Math.max(0, (window.scrollY - startScroll) / Math.max(1, scrubTop - startScroll)));
      const e = t * t * (3 - 2 * t);
      const big = b.width || 1;
      const x = lerp(a.left, b.left, e), y = lerp(a.top, b.top, e);
      const scale = lerp(a.width || 150, big, e) / big;
      g.style.width = g.style.height = `${big}px`;
      // Until it lands the orb is absolutely positioned in the document, so it scrolls natively with the page
      // (no lag behind the compositor); once it has landed in the sticky stage it is fixed to the viewport.
      const fixed = t >= 1;
      g.style.position = fixed ? "fixed" : "absolute";
      g.style.transform = `translate3d(${x}px, ${fixed ? y : y + window.scrollY}px, 0) scale(${scale})`;
      g.style.opacity = b.bottom < -50 || a.top > window.innerHeight + 400 && e < 0.01 ? "0" : "1";
      const p = parseFloat(S.style.getPropertyValue("--p")) || 0;
      gi.style.transform = `perspective(1400px) translate3d(${-0.14 * window.innerWidth * p}px, ${-0.03 * window.innerHeight * p}px, 0) rotateX(${18 * p}deg) rotateZ(${-24 * p}deg) scale(${1 - 0.3 * p})`;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const toolOrb = useOrbSize(300, 0.6);
  const [tool, setTool] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setTool((i) => (i + 1) % TOOLS.length), 3200);
    return () => clearInterval(t);
  }, [paused]);

  return (
    <>
      <div className="progress-bar" />
      {createPortal(<div className="glide" ref={glideRef} aria-hidden="true"><div ref={glideInner}><SphereOrb size={bigOrb} /></div></div>, document.body)}
      <header className="nav">
        <div className="container nav-in">
          <Logo />
          <nav className="pill-nav" aria-label="Sections">
            <a href="#top">Home</a><a href="#how">How it works</a><a href="#integrate">Integrate</a><a href="#why">Why Payfi</a>
          </nav>
          <div className="nav-r">
            <Link className="nav-login" to="/login">Log in</Link>
            <Link className="btn sm" to="/login">Get started</Link>
          </div>
        </div>
      </header>

      <main id="top">
        <section className="hero4">
          <div className="hero4-glow" aria-hidden="true" />
          <div className="container hero4-in">
            <span className="chip reveal in"><i /> No KYC · 0% fees · Solana</span>
            <h1 className="h-xl"><span><i>One checkout for</i></span><span><i>all your SOL.</i></span></h1>
            <p className="sub reveal in" style={{ ["--d" as string]: "0.4s" }}>Accept SOL on any site in one click. Built for Lovable, Emergent and every vibe-coded app, paid straight into your own wallet.</p>
            <div className="reveal in" style={{ ["--d" as string]: "0.5s" }}><Link className="btn lg" to="/login">Get started</Link></div>
          </div>
          <div className="hero4-phone"><Phone slot={slotA} /><span className="sample">sample data</span></div>
        </section>

        <section className="scrub" ref={scrubRef}>
          <div className="scrub-stage">
            <div className="scrub-glow" aria-hidden="true" />
            <div className="scrub-slot" ref={slotB} style={{ width: bigOrb, height: bigOrb }} />
            <ScrubText className="scrub-words" text="Payfi turns any site into a checkout that takes SOL straight into your wallet, with no identity checks and no fees on your sales." />
          </div>
        </section>

        <section className="block" id="perks">
          <div className="container">
            <h2 className="sec reveal">Everything you need.<br /><span className="dim">Nothing you don't.</span></h2>
          </div>
          <div className="rail" tabIndex={0} aria-label="Highlights">
            <article className="rcard">
              <span className="ico"><Check /></span>
              <h3>No KYC. <span className="dim">No documents, no approval queue, no waiting. Sign up with an email and a wallet address.</span></h3>
              <div className="viz viz-id"><div className="idc"><i /><u /><u /></div><div className="glowpill"><Check /> Identity check skipped</div></div>
            </article>
            <article className="rcard">
              <span className="ico"><Check /></span>
              <h3>0% fees. <span className="dim">Payfi takes nothing from your sales. The tiny Solana network fee is paid by the sender.</span></h3>
              <div className="viz viz-fee"><div className="ring r1"><CountUp to={0} suffix="%" /></div><div className="ring r2">SOL</div></div>
            </article>
            <article className="rcard">
              <span className="ico"><Check /></span>
              <h3>One call. <span className="dim">Create an invoice with a single request, or paste a ready-made prompt into your AI site builder.</span></h3>
              <div className="viz viz-code"><small>amount to charge</small><div className="inputpill">24.00<span className="caret" /> <em>USD</em></div></div>
            </article>
            <article className="rcard">
              <span className="ico"><Check /></span>
              <h3>Your wallet. <span className="dim">Funds go directly to you. Payfi never holds, moves or has access to them.</span></h3>
              <div className="viz viz-orb"><Orb size={150} state="idle" density={1.6} dotSize={1.6} /></div>
            </article>
          </div>
          <p className="container fine">We don't charge fees today and will give notice before that ever changes. We may ask for more information where the law requires it.</p>
        </section>

        <section className="block tools" id="works">
          <div className="container tools-in" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
            <div className="tools-copy">
              <h2 className="sec">Any app.<br />One integration.</h2>
              <p className="sub-l">{TOOLS[tool].line}</p>
              <div className="tool-pills">
                {TOOLS.map((t, i) => (
                  <button key={t.name} type="button" className={`tpill ${i === tool ? "on" : ""}`} onClick={() => setTool(i)}>{t.name}</button>
                ))}
              </div>
            </div>
            <div className="tools-card">
              <div className="tc-bg" aria-hidden="true" />
              <SlowOrb size={toolOrb} className="tc-orb" />
              <div className="floatpill" key={tool}><LogoMark size={20} /> {TOOLS[tool].name} <b>invoice created</b></div>
            </div>
          </div>
        </section>

        <section className="steps" id="how" ref={stepsRef}>
          <div className="steps-stage">
            <div className="container">
              <h2 className="sec">Get paid in three steps</h2>
              <div className="stepper">
                {STEPS.map((_, i) => (
                  <span key={i} className={`spill ${step >= i ? "on" : ""}`}>Step {i + 1}</span>
                ))}
                <span className="sline"><span className="sfill" /></span>
              </div>
              <div className="step-cards">
                {STEPS.map((s, i) => (
                  <article key={s.t} className={`scard ${step === i ? "act" : ""}`}>
                    <div className="sviz">
                      {i === 0 && <div className="mini-co"><b>2.99 <small>USD</small></b><span>Send exactly 0.0155435 SOL</span><div className="mini-btn">Pay with Solana</div></div>}
                      {i === 1 && <Orb size={150} state="waiting" density={0.9} dotSize={2.2} />}
                      {i === 2 && <Orb size={150} state="success" density={0.9} dotSize={2.2} />}
                    </div>
                    <h3>{s.t}</h3>
                    <p>{s.d}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="block" id="integrate">
          <div className="container">
            <h2 className="sec reveal">One call to create<br /><span className="dim">an invoice.</span></h2>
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
            <h2 className="sec reveal">Why Payfi</h2>
            <div className="feat">
              {FEATURES.map(([t, d], i) => (
                <div className="feat-item reveal" style={{ ["--d" as string]: `${(i % 3) * 0.07}s` }} key={t}>
                  <span className="ico"><Check /></span><h3>{t}</h3><p>{d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="block final">
          <div className="container">
            <div className="cta reveal">
              <div className="cta-glow" aria-hidden="true" />
              <h2>Ready to get paid in SOL?</h2>
              <p>Create an account in a minute. No documents, no fees.</p>
              <Link className="btn lg" to="/login">Get started</Link>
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
