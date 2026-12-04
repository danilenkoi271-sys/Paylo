import { Link } from "react-router-dom";
import Logo from "../components/Logo";
import { LEGAL } from "../legal/config";
import { PRIVACY, TERMS } from "../legal/content";

export function LegalFooterLinks() {
  return (
    <span className="legal-links">
      <Link to="/terms">Terms</Link>
      <Link to="/privacy">Privacy</Link>
    </span>
  );
}

function LegalPage({ title, sections, other }: { title: string; sections: { title: string; body: React.ReactNode }[]; other: { to: string; label: string } }) {
  return (
    <>
      <header className="nav">
        <div className="container nav-in app">
          <Logo />
          <Link className="btn sm ghost" to="/">Back</Link>
        </div>
      </header>
      <main className="container legal">
        <h1>{title}</h1>
        <p className="muted small">Last updated {LEGAL.updated}</p>
        {sections.map((s) => (
          <section key={s.title}>
            <h2>{s.title}</h2>
            {s.body}
          </section>
        ))}
        <p className="muted small"><Link to={other.to}>{other.label}</Link></p>
      </main>
      <footer className="footer"><div className="container footer-in"><Logo size={22} /><LegalFooterLinks /></div></footer>
    </>
  );
}

export const Terms = () => <LegalPage title="Terms of Service" sections={TERMS} other={{ to: "/privacy", label: "Read the Privacy Policy" }} />;
export const Privacy = () => <LegalPage title="Privacy Policy" sections={PRIVACY} other={{ to: "/terms", label: "Read the Terms of Service" }} />;
