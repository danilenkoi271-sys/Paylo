// GET /invoice-status?id=<invoice uuid>  ->  { status }
// Public on purpose: the merchant's success page calls this. Returns the status and nothing else.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { db, type InvoiceRow } from "../_shared/db.ts";
import { expireIfStale } from "../_shared/expiry.ts";
import { json, preflight, UUID_RE } from "../_shared/http.ts";

Deno.serve(async (req) => {
  const pre = preflight(req);
  if (pre) return pre;
  if (req.method !== "GET") return json({ error: "method_not_allowed" }, 405);
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!UUID_RE.test(id)) return json({ error: "invalid_id" }, 400);
  const { data, error } = await db().from("invoices").select("*").eq("id", id).maybeSingle();
  if (error) return json({ error: "server_error" }, 500);
  if (!data) return json({ error: "not_found" }, 404);
  return json({ status: (await expireIfStale(data as InvoiceRow)).status });
});
