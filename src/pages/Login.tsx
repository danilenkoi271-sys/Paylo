import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Logo from "../components/Logo";
import Orb from "../components/Orb";
import { supabase } from "../lib/supabase";

export default function Login() {
  const nav = useNavigate();
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "info"; text: string } | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => data.session && nav("/dashboard", { replace: true }));
  }, [nav]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (!data.session) {
          setMsg({ kind: "info", text: "Account created. Check your email to confirm it, then log in." });
          setMode("login");
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      nav("/dashboard", { replace: true });
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="bg-aurora" /><div className="bg-grid" />
      <header className="nav"><div className="container nav-in"><Logo /><Link className="btn sm ghost" to="/">← Back</Link></div></header>
      <main className="auth-wrap">
        <div className="panel auth-card">
          <div className="row between">
            <div>
              <h1>{mode === "signup" ? "Create your account" : "Welcome back"}</h1>
              <p className="muted">{mode === "signup" ? "Start accepting SOL in minutes." : "Log in to your dashboard."}</p>
            </div>
            <Orb size={64} state="idle" />
          </div>
          <form onSubmit={submit} className="form">
            <label>Email
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label>Password
              <input type="password" required minLength={8} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <button className="btn block" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Sign up" : "Log in"}</button>
          </form>
          {msg && <p className={msg.kind === "error" ? "err" : "ok"} style={{ marginTop: "1rem" }}>{msg.text}</p>}
          <p className="muted small" style={{ marginTop: "1.2rem" }}>
            {mode === "signup" ? "Already have an account? " : "New here? "}
            <a href="#" onClick={(e) => { e.preventDefault(); setMode(mode === "signup" ? "login" : "signup"); setMsg(null); }}>
              {mode === "signup" ? "Log in" : "Sign up"}
            </a>
          </p>
        </div>
      </main>
    </>
  );
}
