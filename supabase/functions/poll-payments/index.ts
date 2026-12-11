// Retired. Removed for security (it was a public endpoint that made outbound requests on demand).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

Deno.serve(() =>
  new Response(JSON.stringify({ error: "gone" }), { status: 410, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } })
);
