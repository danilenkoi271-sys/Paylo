import { isSolanaAddress, paymentUri } from "./coins.ts";

Deno.test("accepts real Solana addresses", () => {
  for (const a of ["A4xeiZQVRitu9C1cCFEtNYaPXS9tXRnt7qnkQvmnmRMh", "1nc1nerator11111111111111111111111111111111", "11111111111111111111111111111111"]) {
    if (!isSolanaAddress(a)) throw new Error(`should accept ${a}`);
  }
});
Deno.test("rejects junk", () => {
  for (const a of ["", "abc", "0OIl" + "1".repeat(40), "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq", "A4xeiZQVRitu9C1cCFEtNYaPXS9tXRnt7qnk", " A4xeiZQVRitu9C1cCFEtNYaPXS9tXRnt7qnkQvmnmRMh"]) {
    if (isSolanaAddress(a)) throw new Error(`should reject ${JSON.stringify(a)}`);
  }
});
Deno.test("payment uri", () => {
  if (paymentUri("ADDR", "1.5") !== "solana:ADDR?amount=1.5") throw new Error(paymentUri("ADDR", "1.5"));
});
