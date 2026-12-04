// Retired. Merchants now sign up themselves in the dashboard (see merchant-api).
// Kept as a stub so old links fail clearly instead of running outdated multi-coin logic.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

Deno.serve(() =>
  new Response(JSON.stringify({ error: "gone", detail: "Use the merchant dashboard to create an account." }), {
    status: 410,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  })
);
