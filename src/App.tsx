import { Route, Routes } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import { Privacy, Terms } from "./pages/Legal";
import Pay from "./pages/Pay";
import PayLink from "./pages/PayLink";

// TODO(planned, not built yet): merchant-facing integration docs page and a copy-paste prompt for
// Lovable / Emergent. Webhooks are also intentionally not built (merchants poll /invoice-status).
export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/dashboard" element={<Dashboard />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/pay/:invoiceId" element={<Pay />} />
      <Route path="/p/:linkId" element={<PayLink />} />
      <Route path="*" element={<Landing />} />
    </Routes>
  );
}
