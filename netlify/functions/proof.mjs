import { ensureSchemaAndSeed, listDeals, listProofEvents } from "./_lib/db.mjs";
import { isLiveFiberRpcConfigured, verifyPreimage } from "./_lib/fiber.mjs";

const LIVE_FNN_TESTNET_PROOF = {
  capturedAt: "2026-12-12T12:06:54Z",
  binary: "fnn Fiber v0.10.1 (d9b6bbd 2026-11-14)",
  network: "Nervos Fiber Testnet (Fibt)",
  chainHash: "0x10639e0895502b5688a6be8cf69460d76541bfa4821629d86d62ba0aae3f9606",
  nodePubkey: "0237b03a25a8bd98fb35c6b406e63940982c700f6681e82dcc0c96690abb342330",
  verifiedCalls: [
    {
      method: "new_invoice",
      mode: "live-fiber-rpc",
      latencyMs: 9,
      currency: "Fibt",
      hash_algorithm: "sha256",
      payment_hash: "0x312b1dda5307021bac0dc73ca752b19a11a6dedf25da09a9ba8cbb17926a4cf1",
      invoice_address: "fibt100000000001p6c5av2jpk7gfw0pmm6vkk523mjx5q28tyyhg7pr0ans9r2f733hh3s6rnnx24a328e32tns7rjc7ce7ykhs0thlcdv9jvjyx8z4euf76w0gpe2kj66v7edgu3fnnldxc88ezmej8e2vrehh6ca4p4zgqz46sw83f4p0g0gcl7vuu6tmln7qpsyp0w89sxqde9lw557qr3utrmxl5hx65c32ay0pm3u0wd6dlpx645hnhpvkhahnvgv6pyqvsfahfs9jxq2r9a2rjtxtg56tvc32mh6h4f7eh5a2l47y6ce9xxas0vhxlhqwkuua8hfvnzpvsjvkqgs48200e3lta6e2vwukwar0m8sx6740e7kcepj0wc5xzrmqqzlczs2",
    },
    { method: "get_invoice", mode: "live-fiber-rpc", latencyMs: 5, status: "Open" },
    { method: "cancel_invoice", mode: "live-fiber-rpc", latencyMs: 3, status: "Cancelled" },
  ],
  scopeNote: "Proves real local fnn v0.10.1 JSON-RPC invoice creation, Open status inspection, and cancellation. End-to-end channel funding (Open -> Received -> Paid) requires two funded peer nodes on Fiber Testnet.",
};

export default async (req) => {
  try {
    await ensureSchemaAndSeed();

    if (req.method === "POST") {
      const body = await req.json();
      const verified = verifyPreimage(body.preimage, body.paymentHash);
      return new Response(JSON.stringify({ ok: true, verified }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    const [deals, events] = await Promise.all([listDeals(), listProofEvents(30)]);
    const liveDeals = deals.filter((d) => d.fiberMode === "live-fiber-rpc");
    const sandboxDeals = deals.filter((d) => d.fiberMode !== "live-fiber-rpc");

    return new Response(
      JSON.stringify({
        ok: true,
        liveTestnetProof: LIVE_FNN_TESTNET_PROOF,
        summary: {
          liveFiberDeals: liveDeals.length,
          sandboxDemoDeals: sandboxDeals.length,
          sandboxSettledDeals: sandboxDeals.filter((d) => d.status === "SETTLED").length,
          fiberMode: isLiveFiberRpcConfigured() ? "live-fiber-rpc" : "hosted-htlc-sandbox",
          honestDisclosure: {
            realNow: [
              "Real SHA-256 HTLC preimage/payment_hash generation & verification (crypto.createHash('sha256'))",
              "Real server-side AES-256-GCM encryption keyed via HKDF-SHA256(payment_preimage) — mathematically un-derivable from the public payment_hash; zero plaintext sent to browser before SETTLED",
              "Real creator file upload (SVG/PNG/JPEG/TXT up to 200 KB) with SHA-256 Deliverable Fingerprint & Exportable JSON Proof Receipt",
              "Strict fail-closed Fiber v0.10.1 JSON-RPC 2.0 client (FIBER_RPC_URL errors return HTTP 502, never silently fake success) + verified live fnn v0.10.1 Testnet calls",
              "Real Netlify Postgres persistence (bs_deals + bs_events) + per-deal Client/Creator capability tokens on new deals",
            ],
            simulatedOnHostedDemo: [
              "Trust model: Current prototype is Coordinator-Assisted Fiber Hold-Invoice Escrow (server holds payment_preimage until client approves). Non-custodial buyer-held preimage & Creator-node direct settlement are Phase 2 roadmap.",
              "Hosted transport: Because no shared public Fiber LSP RPC exists for the hackathon, the hosted web demo runs in explicitly labeled Hosted HTLC Sandbox mode (sandbox counts are separated from live testnet proofs above).",
              "Asset scope: CKB (Fibt) is active today. RUSD / cWBTC UDT channels (requiring udt_type_script) are clearly marked Roadmap.",
            ],
          },
        },
        events,
      }),
      { status: 200, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || "Proof ledger error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
