import { useMemo, useState } from "react";
import CopyButton from "./CopyButton";
import { FUNCTIONS_URL } from "../lib/supabase";

interface Product { name: string; price: string }
const KEY_PLACEHOLDER = "PASTE_YOUR_API_KEY_HERE";

/** Builds one self-contained prompt for AI site builders (Lovable, Emergent...) that wires Payfi checkout into the
 *  merchant's site. The API key can only be included while it is on screen (we store just its hash). */
export function buildPrompt(opts: { apiKey: string | null; siteName: string; products: Product[] }): string {
  const key = opts.apiKey ?? KEY_PLACEHOLDER;
  const list = opts.products.filter((p) => p.name.trim() && Number(p.price) > 0)
    .map((p) => `- ${p.name.trim()}: ${Number(p.price).toFixed(2)} USD`).join("\n") || "- (add your products here)";
  return `Add a crypto checkout (Solana, paid through Payfi) to my website${opts.siteName.trim() ? ` "${opts.siteName.trim()}"` : ""}. Do exactly what is described here and do not change the design or anything unrelated.

PRODUCTS (each gets a "Buy now" button):
${list}

HOW IT WORKS
Payfi hosts the payment page. My site only creates an invoice and sends the customer there.

1. Store this as a SERVER-SIDE SECRET named PAYFI_API_KEY (an edge function / backend secret, NEVER in frontend code, never in the browser, never committed to code):
   ${key}

2. Create ONE backend function (e.g. "payfi-checkout") that the Buy buttons call with the product id. The server must look up the price itself from the product list above (never trust a price sent by the browser), then call:
   POST ${FUNCTIONS_URL}/create-invoice
   Headers: Authorization: Bearer <PAYFI_API_KEY>, Content-Type: application/json
   Body: { "amount": "<price>", "currency": "USD", "order_id": "<a unique random UUID that you generate for this order>", "success_url": "<my site URL>/thanks" }
   Response: { "invoice_id": "...", "checkout_url": "..." }
   Return checkout_url to the browser and redirect the customer to it (window.location.assign).

3. Save every order. Right after step 2 succeeds, store { order_id, invoice_id, expected amount, currency, product, fulfilled: false } in the site's database.

4. Create a /thanks page. Payfi sends the customer back to it as /thanks?invoice_id=<id> after paying. That URL is NOT proof of payment: anyone can paste ANY invoice id (for example one from a cheaper order, or one that was already used) into it. So verify on the SERVER, never in the browser:
   - Look up the saved order by invoice_id. If there is none, reject it.
   - Call GET ${FUNCTIONS_URL}/invoice-status?id=<invoice_id> from the backend with the header Authorization: Bearer <PAYFI_API_KEY>. It returns { "status", "order_id", "amount", "currency" }.
   - Only treat the order as paid when status is "paid" AND order_id equals the saved order_id AND amount and currency equal the saved expected amount. Deliver the product exactly once (set fulfilled = true in the same step).
   - If status is "pending", show "waiting for confirmation" and re-check every 5 seconds. Never trust the URL alone.

RULES
- The customer pays on Payfi's page, so do not build any payment form, wallet code or QR code.
- Do not call any other Payfi or Supabase endpoint, and do not create or change any database tables.
- Keep the existing look of my site; the buttons should match my current button style.
- When done, tell me where to paste the API key if the secret was not set automatically.`;
}

export default function InstallPrompt({ apiKey, onNeedKey, busy }: { apiKey: string | null; onNeedKey: () => void; busy: boolean }) {
  const [siteName, setSiteName] = useState("");
  const [products, setProducts] = useState<Product[]>([{ name: "", price: "" }]);
  const prompt = useMemo(() => buildPrompt({ apiKey, siteName, products }), [apiKey, siteName, products]);
  const set = (i: number, patch: Partial<Product>) => setProducts((ps) => ps.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  return (
    <div className="panel">
      <h2>Add Payfi to your site</h2>
      <p className="muted small">Fill in your products, copy the prompt, paste it into Lovable or Emergent. One prompt, nothing else needed.</p>
      <div className="form" style={{ marginTop: "0.9rem" }}>
        <label>Site name <span className="muted small">(optional)</span>
          <input value={siteName} maxLength={80} onChange={(e) => setSiteName(e.target.value)} placeholder="My shop" />
        </label>
        <div className="products">
          <span className="muted small">Products</span>
          {products.map((p, i) => (
            <div className="row product-row" key={i}>
              <input value={p.name} maxLength={80} placeholder="Product name" aria-label="Product name" onChange={(e) => set(i, { name: e.target.value })} />
              <input value={p.price} inputMode="decimal" placeholder="Price USD" aria-label="Price in USD" style={{ maxWidth: 110 }} onChange={(e) => set(i, { price: e.target.value })} />
              {products.length > 1 && <button type="button" className="btn ghost sm" aria-label="Remove product" onClick={() => setProducts((ps) => ps.filter((_, j) => j !== i))}>×</button>}
            </div>
          ))}
          <button type="button" className="btn ghost sm" style={{ justifySelf: "start" }} onClick={() => setProducts((ps) => [...ps, { name: "", price: "" }])}>+ Add product</button>
        </div>
      </div>

      {apiKey ? (
        <p className="ok small" style={{ marginTop: "0.9rem" }}>Your API key is included in the prompt below.</p>
      ) : (
        <div className="notice" style={{ marginTop: "0.9rem" }}>
          Your API key can't be shown again, so the prompt has a placeholder where it goes. To include it automatically, create a new key (the old one stops working).
          <div style={{ marginTop: "0.6rem" }}><button type="button" className="btn sm" disabled={busy} onClick={onNeedKey}>Create new key and fill it in</button></div>
        </div>
      )}

      <textarea className="prompt-box" readOnly value={prompt} rows={10} onFocus={(e) => e.currentTarget.select()} aria-label="Prompt to paste into your site builder" />
      <div className="row" style={{ marginTop: "0.6rem" }}>
        <CopyButton text={prompt} />
        <span className="muted small">{apiKey ? "Contains your secret key. Only paste it into your site builder." : "Paste your key where it says " + KEY_PLACEHOLDER + "."}</span>
      </div>
    </div>
  );
}
