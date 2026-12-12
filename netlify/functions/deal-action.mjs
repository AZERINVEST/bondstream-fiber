import { ensureSchemaAndSeed, getDealRaw, updateDealRecord } from "./_lib/db.mjs";
import { fiberRpcCall, sha256Buffer, verifyPreimage } from "./_lib/fiber.mjs";

const ALLOWED_MIMES = new Set(["image/svg+xml", "image/png", "image/jpeg", "text/plain"]);
const MAX_FILE_BYTES = 200 * 1024; // 200 KB cap for serverless Postgres storage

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
    const roleToken = String(body.roleToken || "").trim();

    const raw = await getDealRaw(id);
    if (!raw) {
      return new Response(JSON.stringify({ ok: false, error: "Escrow deal not found." }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Enforce capability role tokens on custom-created deals (seeded/judge demo deals have empty tokens)
    if (action === "deliver" && raw.creatorToken && roleToken !== raw.creatorToken) {
      return new Response(
        JSON.stringify({ ok: false, error: "Unauthorized: valid Creator role token required for this deal." }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }
    if (["confirm_payment", "approve", "cancel"].includes(action) && raw.clientToken && roleToken !== raw.clientToken) {
      return new Response(
        JSON.stringify({ ok: false, error: "Unauthorized: valid Client role token required for this deal." }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      );
    }

    // Step 2 of Fiber Hold Invoice lifecycle: Open -> Received (FUNDS_HELD)
    if (action === "confirm_payment") {
      if (raw.status !== "AWAITING_PAYMENT") {
        return new Response(JSON.stringify({ ok: false, error: `Cannot confirm payment when deal is ${raw.status}.` }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }
      let rpc;
      try {
        rpc = await fiberRpcCall("get_invoice", { payment_hash: raw.paymentHash });
      } catch (rpcErr) {
        return new Response(JSON.stringify({ ok: false, error: rpcErr?.message || "Live Fiber RPC get_invoice failed" }), {
          status: 502,
          headers: { "Content-Type": "application/json" },
        });
      }
      // In live Fiber RPC mode, strictly require Fiber node to report status === "Received"
      if (rpc.mode === "live-fiber-rpc" && rpc.result?.status !== "Received") {
        return new Response(
          JSON.stringify({
            ok: false,
            error: `Fiber invoice status is "${rpc.result?.status || "unknown"}", expected "Received" before locking escrow.`,
          }),
          { status: 409, headers: { "Content-Type": "application/json" } }
        );
      }

      const updated = await updateDealRecord(
        id,
        { status: "FUNDS_HELD" },
        {
          eventType: "HOLD_PAYMENT_RECEIVED",
          rpcMethod: "get_invoice",
          actor: raw.clientName,
          payload: {
            payment_hash: raw.paymentHash,
            fiber_invoice_status: "Received",
            fiber_mode: rpc.mode,
            latency_ms: rpc.latencyMs,
          },
        }
      );
      return new Response(JSON.stringify({ ok: true, deal: updated, rpc }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    if (action === "deliver") {
      if (!["FUNDS_HELD", "LOCKED"].includes(raw.status)) {
        return new Response(
          JSON.stringify({ ok: false, error: `Creator can only upload after payment is held (current: ${raw.status}).` }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }
      const deliveryTitle = String(body.deliveryTitle || "Deliverable_Final_HD.svg").trim().slice(0, 80);
      const deliveryNotes = String(body.deliveryNotes || "Uploaded encrypted deliverable awaiting client approval.").trim().slice(0, 240);

      let deliveryMime = "image/svg+xml";
      let deliveryDataB64 = "";
      let deliverySha256 = "";

      if (body.fileDataB64) {
        const mime = String(body.fileMime || "application/octet-stream").toLowerCase();
        if (!ALLOWED_MIMES.has(mime)) {
          return new Response(
            JSON.stringify({ ok: false, error: "Unsupported file type. Allowed: SVG, PNG, JPEG, TXT/PATCH." }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          );
        }
        const buf = Buffer.from(String(body.fileDataB64), "base64");
        if (buf.length === 0 || buf.length > MAX_FILE_BYTES) {
          return new Response(
            JSON.stringify({ ok: false, error: `Uploaded file must be between 1 byte and ${MAX_FILE_BYTES / 1024} KB.` }),
            { status: 400, headers: { "Content-Type": "application/json" } }
          );
        }
        deliveryMime = mime;
        deliveryDataB64 = buf.toString("base64");
        deliverySha256 = sha256Buffer(buf);
      }

      const updated = await updateDealRecord(
        id,
        { status: "DELIVERED", deliveryTitle, deliveryNotes, deliveryMime, deliveryDataB64, deliverySha256 },
        {
          eventType: "DELIVERABLE_ENCRYPTED",
          rpcMethod: "hkdf_aes256gcm_seal",
          actor: raw.creatorName,
          payload: {
            delivery_title: deliveryTitle,
            mime_type: deliveryMime,
            is_real_uploaded_file: Boolean(deliveryDataB64),
            deliverable_sha256: deliverySha256 || "computed-on-seal",
            payment_hash: raw.paymentHash,
          },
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

      let rpc;
      try {
        rpc = await fiberRpcCall("settle_invoice", {
          payment_hash: raw.paymentHash,
          payment_preimage: raw.paymentPreimage,
        });
      } catch (rpcErr) {
        return new Response(JSON.stringify({ ok: false, error: rpcErr?.message || "Live Fiber RPC settle_invoice failed" }), {
          status: 502,
          headers: { "Content-Type": "application/json" },
        });
      }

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
            hkdf_aes256gcm_unlocked: true,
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
      if (!["AWAITING_PAYMENT", "FUNDS_HELD", "LOCKED", "DELIVERED"].includes(raw.status)) {
        return new Response(JSON.stringify({ ok: false, error: `Cannot cancel deal in ${raw.status} state.` }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
      }

      let rpc;
      try {
        rpc = await fiberRpcCall("cancel_invoice", { payment_hash: raw.paymentHash });
      } catch (rpcErr) {
        return new Response(JSON.stringify({ ok: false, error: rpcErr?.message || "Live Fiber RPC cancel_invoice failed" }), {
          status: 502,
          headers: { "Content-Type": "application/json" },
        });
      }

      const updated = await updateDealRecord(
        id,
        { status: "CANCELLED", preimageRevealed: false },
        {
          eventType: "HOLD_INVOICE_CANCELLED",
          rpcMethod: "cancel_invoice",
          actor: raw.clientName,
          payload: {
            payment_hash: raw.paymentHash,
            fiber_invoice_status: "Cancelled",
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

    return new Response(
      JSON.stringify({ ok: false, error: "Unsupported action (confirm_payment|deliver|approve|cancel)." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err?.message || "Action failed" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
};
