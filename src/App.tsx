import { Link, Route, Routes } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import Login from "./pages/Login";
import Pay from "./pages/Pay";

// TODO(planned, not built yet): merchant-facing integration docs page and a copy-paste
// prompt for Lovable. Webhooks are also intentionally not built (merchants poll /invoice-status).
function Home() {
  return (
    <main className="card">
      <h1>Payoria</h1>
      <p className="muted">Hosted crypto checkout (test build). Accept BTC, LTC, SOL, USDC and USDT straight into your own wallets.</p>
      <p>
        <Link to="/login">Merchant sign up / log in</Link>
      </p>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/pay/:invoiceId" element={<Pay />} />
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
