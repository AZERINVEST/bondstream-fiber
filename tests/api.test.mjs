import test from "node:test";
import assert from "node:assert/strict";
import healthFn from "../netlify/functions/health.mjs";
import dealsFn from "../netlify/functions/deals.mjs";
import actionFn from "../netlify/functions/deal-action.mjs";
import proofFn from "../netlify/functions/proof.mjs";
import { verifyPreimage } from "../netlify/functions/_lib/fiber.mjs";

test("GET /api/health reports Fiber mode and database status", async () => {
  const res = await healthFn(new Request("http://localhost/api/health"));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.ok(body.database.totalDeals >= 3);
});

test("POST /api/deals creates Hold Invoice and WITHHOLDS payment_preimage until settled", async () => {
  const res = await dealsFn(
    new Request("http://localhost/api/deals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Test Logo Micro-Escrow",
        clientName: "Nadia",
        creatorName: "Raka",
        usdEstimate: 15,
        asset: "CKB",
      }),
    })
  );
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.deal.status, "LOCKED");
  assert.equal(body.deal.paymentPreimage, null, "Preimage must be withheld before approval!");
  assert.match(body.deal.paymentHash, /^0x[0-9a-f]{64}$/);
});

test("Full HTLC lifecycle: deliver -> approve -> preimage revealed & SHA-256 verified", async () => {
  const createRes = await dealsFn(
    new Request("http://localhost/api/deals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "SVG Pack", clientName: "Tunde", creatorName: "Chidi", usdEstimate: 25 }),
    })
  );
  const { deal } = await createRes.json();

  const delRes = await actionFn(
    new Request("http://localhost/api/deal-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dealId: deal.id, action: "deliver", deliveryTitle: "Icons.svg" }),
    })
  );
  assert.equal(delRes.status, 200);
  const delBody = await delRes.json();
  assert.equal(delBody.deal.status, "DELIVERED");
  assert.equal(delBody.deal.paymentPreimage, null);
  assert.equal(delBody.deal.cleanDeliverableSvg, null, "Clean SVG must NEVER be leaked before settlement!");
  assert.equal(delBody.deal.encryptedBundle.algorithm, "AES-256-GCM");

  const appRes = await actionFn(
    new Request("http://localhost/api/deal-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dealId: deal.id, action: "approve" }),
    })
  );
  assert.equal(appRes.status, 200);
  const appBody = await appRes.json();
  assert.equal(appBody.deal.status, "SETTLED");
  assert.equal(appBody.sha256Verified, true);
  assert.equal(appBody.deal.aes256Decrypted, true);
  assert.match(appBody.deal.cleanDeliverableSvg, /UNLOCKED ORIGINAL/);
  assert.equal(verifyPreimage(appBody.deal.paymentPreimage, appBody.deal.paymentHash), true);
});

test("1-Click Fresh Demo spawns a DELIVERED AES-256-GCM locked deal for judges", async () => {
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
  assert.equal(body.deal.cleanDeliverableSvg, null);
  assert.equal(body.deal.encryptedBundle.algorithm, "AES-256-GCM");
  assert.equal(body.rpc.rpcRequest.params[0].currency, "Fibt");
  assert.equal(body.rpc.rpcRequest.params[0].hash_algorithm, "sha256");
});

test("Negative path: cancel Hold Invoice refunds client and never reveals preimage", async () => {
  const createRes = await dealsFn(
    new Request("http://localhost/api/deals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Cancelled Gig", clientName: "Alex", creatorName: "Sam", usdEstimate: 12 }),
    })
  );
  const { deal } = await createRes.json();

  const canRes = await actionFn(
    new Request("http://localhost/api/deal-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dealId: deal.id, action: "cancel" }),
    })
  );
  assert.equal(canRes.status, 200);
  const canBody = await canRes.json();
  assert.equal(canBody.deal.status, "REFUNDED");
  assert.equal(canBody.deal.paymentPreimage, null);
});

test("GET /api/proof returns public audit ledger and honest disclosure", async () => {
  const res = await proofFn(new Request("http://localhost/api/proof"));
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.ok(body.events.length >= 3);
  assert.ok(body.summary.honestDisclosure.realNow.length >= 3);
});
