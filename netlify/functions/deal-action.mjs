import { ensureSchemaAndSeed, getDealRaw, updateDealRecord } from "./_lib/db.mjs";
import { fiberRpcCall, verifyPreimage } from "./_lib/fiber.mjs";

export default async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    await ensureSchemaAndSeed();
    const body = await req.json();
    const id = String(body.dealId || "").trim();
    const action = String(body.action || "").trim();

    const raw = await getDealRaw(id);
    if (!raw) {
      return new Response(JSON.stringify({ ok: false, error: "Escrow deal not found." }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (action === "deliver") {
      if (raw.status !== "LOCKED") {
        return new Response(JSON.stringify({ ok: false, error: `Cannot deliver when deal is ${raw.status}.` }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      const deliveryTitle = String(body.deliveryTitle || "Deliverable_Final_HD.svg").trim().slice(0, 80);
      const deliveryNotes = String(body.deliveryNotes || "Uploaded watermarked preview awaiting client approval.").trim().slice(0, 240);

      const updated = await updateDealRecord(
        id,
        { status: "DELIVERED", deliveryTitle, deliveryNotes },
        {
          eventType: "DELIVERABLE_UPLOADED",
          rpcMethod: "hold_invoice_awaiting_preimage",
          actor: raw.creatorName,
          payload: { delivery_title: deliveryTitle, payment_hash: raw.paymentHash, watermarked: true },
        }
      );
      return new Response(JSON.stringify({ ok: true, deal: updated }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (action === "approve") {
      if (raw.status !== "DELIVERED") {
        return new Response(JSON.stringify({ ok: false, error: "Creator must upload a deliverable before settlement." }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const valid = verifyPreimage(raw.paymentPreimage, raw.paymentHash);
      if (!valid) {
        return new Response(JSON.stringify({ ok: false, error: "HTLC preimage verification failed!" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }

      const rpc = await fiberRpcCall("settle_invoice", {
        payment_hash: raw.paymentHash,
        payment_preimage: raw.paymentPreimage,
      });

      const updated = await updateDealRecord(
        id,
        {
          status: "SETTLED",
          preimageRevealed: true,
          settlementMs: rpc.latencyMs,
        },
        {
          eventType: "PREIMAGE_SETTLED",
          rpcMethod: "settle_invoice",
          actor: raw.clientName,
          payload: {
            payment_hash: raw.paymentHash,
            payment_preimage: raw.paymentPreimage,
            sha256_verified: true,
            settlement_ms: rpc.latencyMs,
            fiber_mode: rpc.mode,
          },
        }
      );

      return new Response(JSON.stringify({ ok: true, deal: updated, sha256Verified: true, rpc }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (action === "cancel") {
      if (!["LOCKED", "DELIVERED"].includes(raw.status)) {
        return new Response(JSON.stringify({ ok: false, error: `Cannot cancel deal in ${raw.status} state.` }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      const rpc = await fiberRpcCall("cancel_invoice", { payment_hash: raw.paymentHash });
      const updated = await updateDealRecord(
        id,
        { status: "REFUNDED", preimageRevealed: false },
        {
          eventType: "HOLD_INVOICE_CANCELLED",
          rpcMethod: "cancel_invoice",
          actor: raw.clientName,
          payload: {
            payment_hash: raw.paymentHash,
            funds_returned_to_client: true,
            preimage_never_revealed: true,
            fiber_mode: rpc.mode,
          },
        }
      );

      return new Response(JSON.stringify({ ok: true, deal: updated, rpc }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: false, error: "Unsupported action (deliver|approve|cancel)." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || "Action failed" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
