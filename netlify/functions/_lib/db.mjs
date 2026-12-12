import pg from "pg";
import { getConnectionString as getNetlifyDbUrl } from "@netlify/database";
import { SEED_DEALS } from "./seed.mjs";
import {
  buildSampleDeliverableSvg,
  decryptDeliverableBytes,
  encryptDeliverableBytes,
} from "./fiber.mjs";

const { Pool } = pg;

let pool = null;
let schemaReady = false;
const memDeals = new Map();
const memEvents = [];
let memEvId = 1;

function getConnectionString() {
  try {
    const url = getNetlifyDbUrl();
    if (url) return url;
  } catch {
    // Offline test fallback
  }
  return process.env.NETLIFY_DB_URL || process.env.NETLIFY_DATABASE_URL || process.env.DATABASE_URL || "";
}

export function isDatabaseConfigured() {
  return Boolean(getConnectionString());
}

function getPool() {
  if (!pool) {
    const url = getConnectionString();
    if (!url) return null;
    pool = new Pool({
      connectionString: url,
      max: 5,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 8000,
      ssl: url.includes("localhost") ? false : { rejectUnauthorized: false },
    });
  }
  return pool;
}

function seedMemoryIfEmpty() {
  if (memDeals.size > 0) return;
  for (const d of SEED_DEALS) {
    memDeals.set(d.id, {
      deliveryMime: "image/svg+xml",
      deliveryDataB64: "",
      deliverySha256: "",
      isDemoSeed: true,
      clientToken: "",
      creatorToken: "",
      ...d,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    memEvents.push({
      id: memEvId++,
      dealId: d.id,
      eventType: d.status === "SETTLED" ? "PREIMAGE_SETTLED" : "HOLD_INVOICE_LOCKED",
      rpcMethod: d.status === "SETTLED" ? "settle_invoice" : "new_invoice",
      actor: d.clientName,
      payload: {
        payment_hash: d.paymentHash,
        amount_units: d.amountUnits,
        asset: "CKB",
        environment: "hosted-htlc-sandbox",
        ...(d.preimageRevealed ? { payment_preimage: d.paymentPreimage } : {}),
      },
      createdAt: new Date().toISOString(),
    });
  }
}

export async function ensureSchemaAndSeed() {
  const db = getPool();
  if (!db) {
    seedMemoryIfEmpty();
    return { mode: "memory-fallback" };
  }
  if (schemaReady) return { mode: "netlify-postgres" };

  await db.query(`
    CREATE TABLE IF NOT EXISTS bs_deals (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      corridor TEXT NOT NULL,
      client_name TEXT NOT NULL,
      creator_name TEXT NOT NULL,
      asset TEXT NOT NULL DEFAULT 'CKB',
      amount_units BIGINT NOT NULL,
      usd_estimate NUMERIC(10,2) NOT NULL,
      status TEXT NOT NULL DEFAULT 'AWAITING_PAYMENT',
      payment_hash TEXT NOT NULL,
      payment_preimage TEXT NOT NULL,
      preimage_revealed BOOLEAN NOT NULL DEFAULT FALSE,
      invoice_address TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      delivery_title TEXT NOT NULL DEFAULT '',
      delivery_notes TEXT NOT NULL DEFAULT '',
      delivery_palette TEXT NOT NULL DEFAULT '#10b981,#0f172a',
      delivery_mime TEXT NOT NULL DEFAULT 'image/svg+xml',
      delivery_data_b64 TEXT NOT NULL DEFAULT '',
      delivery_sha256 TEXT NOT NULL DEFAULT '',
      is_demo_seed BOOLEAN NOT NULL DEFAULT FALSE,
      client_token TEXT NOT NULL DEFAULT '',
      creator_token TEXT NOT NULL DEFAULT '',
      fiber_mode TEXT NOT NULL DEFAULT 'hosted-htlc-sandbox',
      settlement_ms INTEGER,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE bs_deals ADD COLUMN IF NOT EXISTS delivery_mime TEXT NOT NULL DEFAULT 'image/svg+xml';
    ALTER TABLE bs_deals ADD COLUMN IF NOT EXISTS delivery_data_b64 TEXT NOT NULL DEFAULT '';
    ALTER TABLE bs_deals ADD COLUMN IF NOT EXISTS delivery_sha256 TEXT NOT NULL DEFAULT '';
    ALTER TABLE bs_deals ADD COLUMN IF NOT EXISTS is_demo_seed BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE bs_deals ADD COLUMN IF NOT EXISTS client_token TEXT NOT NULL DEFAULT '';
    ALTER TABLE bs_deals ADD COLUMN IF NOT EXISTS creator_token TEXT NOT NULL DEFAULT '';
    CREATE TABLE IF NOT EXISTS bs_events (
      id SERIAL PRIMARY KEY,
      deal_id TEXT NOT NULL REFERENCES bs_deals(id) ON DELETE CASCADE,
      event_type TEXT NOT NULL,
      rpc_method TEXT NOT NULL,
      actor TEXT NOT NULL,
      payload_json JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const client = await db.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(88112026)");
    const countRes = await client.query("SELECT COUNT(*)::int AS c FROM bs_deals");
    if ((countRes.rows[0]?.c ?? 0) === 0) {
      for (const d of SEED_DEALS) {
        await client.query(
          `INSERT INTO bs_deals (
            id, title, corridor, client_name, creator_name, asset, amount_units, usd_estimate,
            status, payment_hash, payment_preimage, preimage_revealed, invoice_address, channel_id,
            delivery_title, delivery_notes, delivery_palette, is_demo_seed, fiber_mode, settlement_ms
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
          ON CONFLICT (id) DO NOTHING`,
          [
            d.id, d.title, d.corridor, d.clientName, d.creatorName, "CKB", d.amountUnits, d.usdEstimate,
            d.status, d.paymentHash, d.paymentPreimage, d.preimageRevealed, d.invoiceAddress, d.channelId,
            d.deliveryTitle, d.deliveryNotes, d.deliveryPalette, true, d.fiberMode, d.settlementMs,
          ]
        );
        await client.query(
          `INSERT INTO bs_events (deal_id, event_type, rpc_method, actor, payload_json)
           VALUES ($1,$2,$3,$4,$5)`,
          [
            d.id,
            d.status === "SETTLED" ? "PREIMAGE_SETTLED" : "HOLD_INVOICE_LOCKED",
            d.status === "SETTLED" ? "settle_invoice" : "new_invoice",
            d.clientName,
            JSON.stringify({
              payment_hash: d.paymentHash,
              amount_units: d.amountUnits,
              asset: "CKB",
              environment: "hosted-htlc-sandbox",
              ...(d.preimageRevealed ? { payment_preimage: d.paymentPreimage } : {}),
            }),
          ]
        );
      }
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    client.release();
  }

  schemaReady = true;
  return { mode: "netlify-postgres" };
}

export async function listDeals() {
  const db = getPool();
  if (!db) {
    seedMemoryIfEmpty();
    return Array.from(memDeals.values()).map(sanitizeDeal);
  }
  const res = await db.query("SELECT * FROM bs_deals ORDER BY created_at DESC");
  return res.rows.map(rowToDeal).map(sanitizeDeal);
}

export async function getDealRaw(id) {
  const db = getPool();
  if (!db) {
    seedMemoryIfEmpty();
    return memDeals.get(id) || null;
  }
  const res = await db.query("SELECT * FROM bs_deals WHERE id = $1", [id]);
  return res.rows[0] ? rowToDeal(res.rows[0]) : null;
}

export async function createDealRecord(deal, eventPayload) {
  const db = getPool();
  if (!db) {
    seedMemoryIfEmpty();
    const rec = {
      deliveryMime: "image/svg+xml",
      deliveryDataB64: "",
      deliverySha256: "",
      isDemoSeed: false,
      clientToken: "",
      creatorToken: "",
      ...deal,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    memDeals.set(rec.id, rec);
    memEvents.unshift({
      id: memEvId++,
      dealId: rec.id,
      eventType: "HOLD_INVOICE_CREATED",
      rpcMethod: "new_invoice",
      actor: rec.clientName,
      payload: eventPayload,
      createdAt: new Date().toISOString(),
    });
    return sanitizeDeal(rec);
  }

  const res = await db.query(
    `INSERT INTO bs_deals (
      id, title, corridor, client_name, creator_name, asset, amount_units, usd_estimate,
      status, payment_hash, payment_preimage, preimage_revealed, invoice_address, channel_id,
      delivery_title, delivery_notes, delivery_palette, delivery_mime, delivery_data_b64, delivery_sha256,
      is_demo_seed, client_token, creator_token, fiber_mode, settlement_ms
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25)
    RETURNING *`,
    [
      deal.id, deal.title, deal.corridor, deal.clientName, deal.creatorName, "CKB",
      deal.amountUnits, deal.usdEstimate, deal.status, deal.paymentHash, deal.paymentPreimage,
      false, deal.invoiceAddress, deal.channelId, deal.deliveryTitle || "", deal.deliveryNotes || "",
      deal.deliveryPalette, deal.deliveryMime || "image/svg+xml", deal.deliveryDataB64 || "",
      deal.deliverySha256 || "", Boolean(deal.isDemoSeed), deal.clientToken || "", deal.creatorToken || "",
      deal.fiberMode, null,
    ]
  );
  await db.query(
    `INSERT INTO bs_events (deal_id, event_type, rpc_method, actor, payload_json) VALUES ($1,$2,$3,$4,$5)`,
    [deal.id, "HOLD_INVOICE_CREATED", "new_invoice", deal.clientName, JSON.stringify(eventPayload)]
  );
  return sanitizeDeal(rowToDeal(res.rows[0]));
}

export async function updateDealRecord(id, patch, eventEntry) {
  const db = getPool();
  if (!db) {
    seedMemoryIfEmpty();
    const cur = memDeals.get(id);
    if (!cur) return null;
    const next = { ...cur, ...patch, updatedAt: new Date().toISOString() };
    memDeals.set(id, next);
    if (eventEntry) {
      memEvents.unshift({ id: memEvId++, dealId: id, ...eventEntry, createdAt: new Date().toISOString() });
    }
    return sanitizeDeal(next);
  }

  const cur = await getDealRaw(id);
  if (!cur) return null;
  const merged = { ...cur, ...patch };
  const res = await db.query(
    `UPDATE bs_deals SET
      status = $1,
      preimage_revealed = $2,
      delivery_title = $3,
      delivery_notes = $4,
      delivery_mime = $5,
      delivery_data_b64 = $6,
      delivery_sha256 = $7,
      settlement_ms = $8,
      updated_at = NOW()
     WHERE id = $9
     RETURNING *`,
    [
      merged.status,
      merged.preimageRevealed,
      merged.deliveryTitle,
      merged.deliveryNotes,
      merged.deliveryMime || "image/svg+xml",
      merged.deliveryDataB64 || "",
      merged.deliverySha256 || "",
      merged.settlementMs,
      id,
    ]
  );
  if (eventEntry) {
    await db.query(
      `INSERT INTO bs_events (deal_id, event_type, rpc_method, actor, payload_json) VALUES ($1,$2,$3,$4,$5)`,
      [id, eventEntry.eventType, eventEntry.rpcMethod, eventEntry.actor, JSON.stringify(eventEntry.payload)]
    );
  }
  return sanitizeDeal(rowToDeal(res.rows[0]));
}

export async function listProofEvents(limit = 25) {
  const db = getPool();
  if (!db) {
    seedMemoryIfEmpty();
    return memEvents.slice(0, limit);
  }
  const res = await db.query(
    "SELECT id, deal_id, event_type, rpc_method, actor, payload_json, created_at FROM bs_events ORDER BY id DESC LIMIT $1",
    [limit]
  );
  return res.rows.map((r) => ({
    id: r.id,
    dealId: r.deal_id,
    eventType: r.event_type,
    rpcMethod: r.rpc_method,
    actor: r.actor,
    payload: typeof r.payload_json === "string" ? JSON.parse(r.payload_json) : r.payload_json,
    createdAt: r.created_at,
  }));
}

export function sanitizeDeal(d) {
  // Never leak payment_preimage or plaintext deliverable before SETTLED!
  const hasDelivery = Boolean(d.deliveryTitle);
  const isCustomFile = Boolean(d.deliveryDataB64);
  const deliveryMime = d.deliveryMime || "image/svg+xml";
  let encryptedBundle = null;
  let cleanDeliverableB64 = null;
  let cleanDeliverableSvg = null;
  let aes256Decrypted = false;

  if (hasDelivery && d.paymentPreimage && d.paymentHash) {
    const rawBuf = isCustomFile
      ? Buffer.from(d.deliveryDataB64, "base64")
      : Buffer.from(buildSampleDeliverableSvg(d), "utf8");
    const enc = encryptDeliverableBytes(rawBuf, d.paymentPreimage, d.paymentHash);
    encryptedBundle = {
      algorithm: enc.algorithm,
      keyDerivation: enc.keyDerivation,
      deliverableSha256: d.deliverySha256 || enc.deliverableSha256,
      mimeType: deliveryMime,
      isRealUploadedFile: isCustomFile,
      ivHex: enc.ivHex,
      authTagHex: enc.authTagHex,
      ciphertextBytes: enc.ciphertextBytes,
      ciphertextPreview: enc.ciphertextPreview,
    };
    if (d.preimageRevealed) {
      const decBuf = decryptDeliverableBytes(enc, d.paymentPreimage, d.paymentHash);
      cleanDeliverableB64 = decBuf.toString("base64");
      if (deliveryMime === "image/svg+xml") {
        cleanDeliverableSvg = decBuf.toString("utf8");
      }
      aes256Decrypted = true;
    }
  }

  return {
    id: d.id,
    title: d.title,
    corridor: d.corridor,
    clientName: d.clientName,
    creatorName: d.creatorName,
    asset: "CKB",
    amountUnits: Number(d.amountUnits),
    usdEstimate: Number(d.usdEstimate),
    status: d.status,
    paymentHash: d.paymentHash,
    paymentPreimage: d.preimageRevealed ? d.paymentPreimage : null,
    preimageRevealed: Boolean(d.preimageRevealed),
    invoiceAddress: d.invoiceAddress,
    channelId: d.channelId,
    deliveryTitle: d.deliveryTitle,
    deliveryNotes: d.deliveryNotes,
    deliveryPalette: d.deliveryPalette,
    deliveryMime,
    isRealUploadedFile: isCustomFile,
    isDemoSeed: Boolean(d.isDemoSeed),
    requiresRoleToken: Boolean(d.clientToken || d.creatorToken),
    encryptedBundle,
    cleanDeliverableSvg,
    cleanDeliverableB64,
    aes256Decrypted,
    fiberMode: d.fiberMode,
    settlementMs: d.settlementMs,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

function rowToDeal(r) {
  return {
    id: r.id,
    title: r.title,
    corridor: r.corridor,
    clientName: r.client_name,
    creatorName: r.creator_name,
    asset: "CKB",
    amountUnits: Number(r.amount_units),
    usdEstimate: Number(r.usd_estimate),
    status: r.status,
    paymentHash: r.payment_hash,
    paymentPreimage: r.payment_preimage,
    preimageRevealed: Boolean(r.preimage_revealed),
    invoiceAddress: r.invoice_address,
    channelId: r.channel_id,
    deliveryTitle: r.delivery_title,
    deliveryNotes: r.delivery_notes,
    deliveryPalette: r.delivery_palette,
    deliveryMime: r.delivery_mime || "image/svg+xml",
    deliveryDataB64: r.delivery_data_b64 || "",
    deliverySha256: r.delivery_sha256 || "",
    isDemoSeed: Boolean(r.is_demo_seed),
    clientToken: r.client_token || "",
    creatorToken: r.creator_token || "",
    fiberMode: r.fiber_mode,
    settlementMs: r.settlement_ms,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}
