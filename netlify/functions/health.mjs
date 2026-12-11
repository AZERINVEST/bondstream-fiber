import { ensureSchemaAndSeed, isDatabaseConfigured, listDeals } from "./_lib/db.mjs";
import { isLiveFiberRpcConfigured } from "./_lib/fiber.mjs";

export default async () => {
  const start = Date.now();
  try {
    const schema = await ensureSchemaAndSeed();
    const deals = await listDeals();
    return new Response(
      JSON.stringify({
        ok: true,
        service: "BondStream — Trustless Fiber Hold-Invoice Micro-Escrow",
        fiber: {
          mode: isLiveFiberRpcConfigured() ? "live-fiber-rpc" : "hosted-htlc-sandbox",
          rpcConfigured: isLiveFiberRpcConfigured(),
          cryptographicHtlc: "real-sha256-preimage-lock",
          publicRelayPeers: [
            "fiber-testnet-public-bottle (wss://bottle.fiber.channel:443)",
            "fiber-testnet-public-bracer (wss://bracer.fiber.channel:443)",
          ],
        },
        database: {
          configured: isDatabaseConfigured(),
          mode: schema.mode,
          latencyMs: Date.now() - start,
          totalDeals: deals.length,
        },
        timestamp: new Date().toISOString(),
      }),
      { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || "Health error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
