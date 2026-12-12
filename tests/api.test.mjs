import test from "node:test";
import assert from "node:assert/strict";
import healthFn from "../netlify/functions/health.mjs";
import dealsFn from "../netlify/functions/deals.mjs";
import actionFn from "../netlify/functions/deal-action.mjs";
import proofFn from "../netlify/functions/proof.mjs";
import {
  deriveDeliverableKey,
  fiberRpcCall,
  generateHtlcPair,
  sha256Buffer,
  verifyPreimage,
} from "../netlify/functions/_lib/fiber.mjs";

test("1. GET /api/health reports Fiber mode and database status", async () => {
  const res = await healthFn(new Request("http://localhost/api/health"));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.ok(body.database.totalDeals >= 3);
});

test("2. Cryptography: HKDF-SHA256 AES key is strictly distinct from public payment_hash", () => {
  const { preimage, paymentHash } = generateHtlcPair();
  const aesKey = deriveDeliverableKey(preimage, paymentHash);
  assert.equal(aesKey.length, 32);
  assert.notEqual("0x" + aesKey.toString("hex"), paymentHash.toLowerCase());
});

test("3. Fail-Closed RPC: unreachable FIBER_RPC_URL THROWS instead of silently falling back to sandbox", async () => {
  process.env.FIBER_RPC_URL = "http://127.0.0.1:19999";
  try {
    await assert.rejects(
      () => fiberRpcCall("new_invoice", { currency: "Fibt" }),
      /Live Fiber RPC \(new_invoice\) unreachable/
    );
  } finally {
    delete process.env.FIBER_RPC_URL;
  }
});

test("4. Full lifecycle with REAL file upload, SHA-256 fingerprint, role tokens & HKDF decrypt", async () => {
  const createRes = await dealsFn(
    new Request("http://localhost/api/deals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Patch Delivery", clientName: "Tunde", creatorName: "Chidi", usdEstimate: 25 }),
    })
  );
  assert.equal(createRes.status, 201);
  const { deal, roleTokens } = await createRes.json();
  assert.equal(deal.status, "AWAITING_PAYMENT");
  assert.equal(deal.asset, "CKB");
  assert.equal(deal.paymentPreimage, null);
  assert.ok(roleTokens.clientToken && roleTokens.creatorToken);

  // Unauthorized action without roleToken must return 403
  const unauthRes = await actionFn(
    new Request("http://localhost/api/deal-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dealId: deal.id, action: "confirm_payment" }),
    })
  );
  assert.equal(unauthRes.status, 403);

  // Client confirms payment Open -> Received (FUNDS_HELD)
  const payRes = await actionFn(
    new Request("http://localhost/api/deal-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dealId: deal.id, action: "confirm_payment", roleToken: roleTokens.clientToken }),
    })
  );
  assert.equal(payRes.status, 200);
  assert.equal((await payRes.json()).deal.status, "FUNDS_HELD");

  // Creator uploads real file bytes
  const realFileBytes = Buffer.from("diff --git a/Vault.sol b/Vault.sol\n- uint256 x;\n+ uint256 immutable x;\n", "utf8");
  const expectedFileHash = sha256Buffer(realFileBytes);
  const delRes = await actionFn(
    new Request("http://localhost/api/deal-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dealId: deal.id,
        action: "deliver",
        roleToken: roleTokens.creatorToken,
        deliveryTitle: "gas-fix.patch",
        fileMime: "text/plain",
        fileDataB64: realFileBytes.toString("base64"),
      }),
    })
  );
  assert.equal(delRes.status, 200);
  const delBody = await delRes.json();
  assert.equal(delBody.deal.status, "DELIVERED");
  assert.equal(delBody.deal.cleanDeliverableB64, null, "Plaintext file must NEVER leak before SETTLED!");
  assert.equal(delBody.deal.encryptedBundle.deliverableSha256, expectedFileHash);
  assert.equal(delBody.deal.encryptedBundle.isRealUploadedFile, true);

  // Client approves -> SETTLED + decrypted exact bytes
  const appRes = await actionFn(
    new Request("http://localhost/api/deal-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dealId: deal.id, action: "approve", roleToken: roleTokens.clientToken }),
    })
  );
  assert.equal(appRes.status, 200);
  const appBody = await appRes.json();
  assert.equal(appBody.deal.status, "SETTLED");
  assert.equal(appBody.deal.aes256Decrypted, true);
  assert.equal(Buffer.from(appBody.deal.cleanDeliverableB64, "base64").toString("utf8"), realFileBytes.toString("utf8"));
  assert.equal(verifyPreimage(appBody.deal.paymentPreimage, appBody.deal.paymentHash), true);
});

test("5. 1-Click Fresh Demo spawns a DELIVERED HKDF-AES-256-GCM locked deal for judges", async () => {
  const res = await dealsFn(
    new Request("http://localhost/api/deals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ freshDemo: true }),
    })
  );
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.deal.status, "DELIVERED");
  assert.equal(body.deal.paymentPreimage, null);
  assert.equal(body.deal.cleanDeliverableB64, null);
  assert.match(body.deal.encryptedBundle.keyDerivation, /HKDF-SHA256/);
  assert.equal(body.rpc.rpcRequest.params[0].currency, "Fibt");
});

test("6. Negative path: cancel Hold Invoice returns CANCELLED and never reveals preimage", async () => {
  const createRes = await dealsFn(
    new Request("http://localhost/api/deals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Cancelled Gig", clientName: "Alex", creatorName: "Sam", usdEstimate: 12 }),
    })
  );
  const { deal, roleTokens } = await createRes.json();
  const canRes = await actionFn(
    new Request("http://localhost/api/deal-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dealId: deal.id, action: "cancel", roleToken: roleTokens.clientToken }),
    })
  );
  assert.equal(canRes.status, 200);
  const canBody = await canRes.json();
  assert.equal(canBody.deal.status, "CANCELLED");
  assert.equal(canBody.deal.paymentPreimage, null);
});

test("7. GET /api/proof separates LIVE fnn v0.10.1 Testnet proofs from Hosted Sandbox counts", async () => {
  const res = await proofFn(new Request("http://localhost/api/proof"));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.liveTestnetProof.verifiedCalls.length, 3);
  assert.ok(body.summary.sandboxDemoDeals >= 3);
});

test("8. POST /api/proof verifies valid and rejects mismatched SHA-256 preimages", async () => {
  const { preimage, paymentHash } = generateHtlcPair();
  const okRes = await proofFn(
    new Request("http://localhost/api/proof", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preimage, paymentHash }),
    })
  );
  assert.equal((await okRes.json()).verified, true);

  const badRes = await proofFn(
    new Request("http://localhost/api/proof", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preimage, paymentHash: "0x" + "00".repeat(32) }),
    })
  );
  assert.equal((await badRes.json()).verified, false);
});
