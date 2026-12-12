import crypto from "node:crypto";
import { createDealRecord, ensureSchemaAndSeed, listDeals } from "./_lib/db.mjs";
import { fiberRpcCall, formatBech32LikeInvoice, generateHtlcPair } from "./_lib/fiber.mjs";

const PALETTES = ["#10b981,#064e3b", "#38bdf8,#0c4a6e", "#f59e0b,#451a03", "#a855f7,#3b0764"];

export default async (req) => {
  try {
    await ensureSchemaAndSeed();

    if (req.method === "GET") {
      const deals = await listDeals();
      return new Response(JSON.stringify({ ok: true, deals }), {
        status: 200,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    if (req.method === "POST") {
      const body = await req.json();
      const isFreshDemo = Boolean(body.freshDemo);
      const title = isFreshDemo
        ? `Fresh Judge Demo Banner #${String(Date.now()).slice(-4)}`
        : String(body.title || "").trim().slice(0, 90);
      const clientName = isFreshDemo ? "Nadia (Judge Demo)" : String(body.clientName || "").trim().slice(0, 50);
      const creatorName = isFreshDemo ? "Raka (Creator)" : String(body.creatorName || "").trim().slice(0, 50);
      const corridor = isFreshDemo
        ? "Jakarta (ID) → Singapore (SG)"
        : String(body.corridor || "Jakarta (ID) → Global").trim().slice(0, 60);
      const usdEstimate = isFreshDemo ? 18 : Math.max(1, Math.min(500, Number(body.usdEstimate || 15)));
      // Honest asset policy: CKB (Fibt) is active today; UDT (RUSD/cWBTC) is roadmap until udt_type_script is live
      const asset = "CKB";
      const amountUnits = Math.round(usdEstimate * 100);

      if (!title || !clientName || !creatorName) {
        return new Response(
          JSON.stringify({ ok: false, error: "Title, client name, and creator name are required." }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      const { preimage, paymentHash } = generateHtlcPair();
      let rpc;
      try {
        rpc = await fiberRpcCall("new_invoice", {
          amount: "0x" + (BigInt(amountUnits) * 100000000n).toString(16),
          currency: "Fibt",
          description: `BondStream Hold Escrow: ${title}`,
          expiry: "0xe10",
          payment_hash: paymentHash,
          hash_algorithm: "sha256",
        });
      } catch (rpcErr) {
        return new Response(
          JSON.stringify({ ok: false, error: rpcErr?.message || "Live Fiber RPC new_invoice failed" }),
          { status: 502, headers: { "Content-Type": "application/json" } }
        );
      }

      const id = `deal-${Date.now().toString(36)}`;
      const invoiceAddress = rpc.result?.invoice_address || formatBech32LikeInvoice(amountUnits, paymentHash);
      // Issue capability tokens for custom deals (kept empty on 1-click judge demo so judges can test with zero friction)
      const clientToken = isFreshDemo ? "" : "cli_" + crypto.randomBytes(12).toString("hex");
      const creatorToken = isFreshDemo ? "" : "cre_" + crypto.randomBytes(12).toString("hex");

      // Faithful Fiber state machine: new custom invoice starts AWAITING_PAYMENT (Fiber status: Open)
      // until payment is received (FUNDS_HELD). 1-click Fresh Demo spawns directly at DELIVERED for judges.
      const deal = await createDealRecord(
        {
          id,
          title,
          corridor,
          clientName,
          creatorName,
          asset,
          amountUnits,
          usdEstimate,
          status: isFreshDemo ? "DELIVERED" : "AWAITING_PAYMENT",
          paymentHash,
          paymentPreimage: preimage,
          invoiceAddress,
          channelId: `0x${paymentHash.slice(2, 16)}...fiber`,
          deliveryTitle: isFreshDemo ? "JudgeDemo_PromoPack_HD.svg" : "",
          deliveryNotes: isFreshDemo
            ? "Encrypted on server with AES-256-GCM (key = HKDF-SHA256(payment_preimage)). Click Approve & Reveal Preimage to settle and decrypt."
            : "",
          deliveryPalette: PALETTES[Math.floor(Math.random() * PALETTES.length)],
          isDemoSeed: isFreshDemo,
          clientToken,
          creatorToken,
          fiberMode: rpc.mode,
        },
        {
          rpc: rpc.rpcRequest,
          fiber_mode: rpc.mode,
          fiber_invoice_status: "Open",
          payment_hash: paymentHash,
          invoice_address: invoiceAddress,
          latency_ms: rpc.latencyMs,
        }
      );

      return new Response(
        JSON.stringify({
          ok: true,
          deal,
          rpc,
          ...(clientToken ? { roleTokens: { clientToken, creatorToken } } : {}),
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || "Deals error" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
