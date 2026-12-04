import { Route, Routes } from "react-router-dom";
import Pay from "./pages/Pay";

// TODO(planned, not built yet): merchant-facing integration docs page and a copy-paste
// prompt for Lovable. Webhooks are also intentionally not built (merchants poll /invoice-status).
function Home() {
  return (
    <main className="card">
      <h1>Payoria</h1>
      <p className="muted">Hosted crypto checkout (test build). Customers arrive here from a merchant's site at /pay/&lt;invoice id&gt;.</p>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/pay/:invoiceId" element={<Pay />} />
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
