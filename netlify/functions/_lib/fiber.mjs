import crypto from "node:crypto";

export function isLiveFiberRpcConfigured() {
  return Boolean(process.env.FIBER_RPC_URL);
}

export function generateHtlcPair() {
  const preimage = "0x" + crypto.randomBytes(32).toString("hex");
  const paymentHash = sha256Hex(preimage);
  return { preimage, paymentHash };
}

export function sha256Hex(hexWithPrefix) {
  const clean = String(hexWithPrefix || "").replace(/^0x/i, "");
  const buf = Buffer.from(clean, "hex");
  return "0x" + crypto.createHash("sha256").update(buf).digest("hex");
}

export function sha256Buffer(buf) {
  return "0x" + crypto.createHash("sha256").update(buf).digest("hex");
}

export function verifyPreimage(preimage, expectedHash) {
  if (!preimage || !expectedHash) return false;
  try {
    return sha256Hex(preimage).toLowerCase() === String(expectedHash).toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Cryptographically sound AES-256-GCM key derivation via HKDF-SHA256.
 * Uses the SECRET 32-byte payment_preimage as IKM (never payment_hash!).
 * Because SHA-256 is one-way, knowing the public payment_hash CANNOT derive this key.
 */
export function deriveDeliverableKey(preimageHex, paymentHashHex) {
  const ikm = Buffer.from(String(preimageHex).replace(/^0x/i, ""), "hex");
  const salt = Buffer.from(String(paymentHashHex).replace(/^0x/i, ""), "hex");
  const info = Buffer.from("bondstream-deliverable-aes256gcm-v1", "utf8");
  return Buffer.from(crypto.hkdfSync("sha256", ikm, salt, info, 32));
}

function escXml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Fallback sample SVG used ONLY for pre-seeded demo deals when no custom file was uploaded.
 */
export function buildSampleDeliverableSvg(deal) {
  const [c1, c2] = (deal.deliveryPalette || "#10b981,#064e3b").split(",");
  const title = String(deal.title || "Deliverable");
  return `<svg class="artwork-svg" viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="g-${escXml(deal.id)}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${escXml(c2 || "#064e3b")}"/>
      <stop offset="100%" stop-color="#07100e"/>
    </linearGradient>
  </defs>
  <rect width="800" height="260" fill="url(#g-${escXml(deal.id)})"/>
  <circle cx="670" cy="60" r="110" fill="${escXml(c1 || "#10b981")}" opacity="0.24"/>
  <circle cx="140" cy="220" r="95" fill="${escXml(c1 || "#10b981")}" opacity="0.16"/>
  <rect x="34" y="34" width="732" height="192" rx="14" fill="none" stroke="${escXml(c1 || "#10b981")}" stroke-opacity="0.55" stroke-width="2"/>
  <text x="64" y="84" fill="${escXml(c1 || "#10b981")}" font-family="JetBrains Mono, monospace" font-size="15" font-weight="700">UNLOCKED ORIGINAL · ${escXml(deal.deliveryTitle || "HD_ASSET.svg")}</text>
  <text x="64" y="132" fill="#f8fafc" font-family="Inter, sans-serif" font-size="24" font-weight="800">${escXml(title.slice(0, 42))}${title.length > 42 ? "…" : ""}</text>
  <text x="64" y="170" fill="#cbd5e1" font-family="Inter, sans-serif" font-size="16">Created by ${escXml(deal.creatorName)} for ${escXml(deal.clientName)}</text>
  <text x="64" y="202" fill="#94a3b8" font-family="JetBrains Mono, monospace" font-size="13">Corridor: ${escXml(deal.corridor)} · Escrow: ${Number(deal.amountUnits).toLocaleString("en-US")} CKB · HKDF-AES-256-GCM Decrypted</text>
</svg>`;
}

/**
 * Encrypts raw deliverable bytes (real uploaded file or demo SVG) with AES-256-GCM
 * keyed by HKDF-SHA256(payment_preimage).
 */
export function encryptDeliverableBytes(rawBuffer, preimageHex, paymentHashHex) {
  const key = deriveDeliverableKey(preimageHex, paymentHashHex);
  const iv = Buffer.from(String(paymentHashHex).replace(/^0x/i, "").slice(0, 24), "hex");
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(rawBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const ciphertextHex = encrypted.toString("hex");
  return {
    algorithm: "AES-256-GCM",
    keyDerivation: "HKDF-SHA256(ikm=payment_preimage, salt=payment_hash, info='bondstream-deliverable-aes256gcm-v1')",
    deliverableSha256: sha256Buffer(rawBuffer),
    ivHex: "0x" + iv.toString("hex"),
    authTagHex: "0x" + authTag.toString("hex"),
    ciphertextBytes: encrypted.length,
    ciphertextPreview: "0x" + ciphertextHex.slice(0, 48) + "…",
    ciphertextB64: encrypted.toString("base64"),
  };
}

export function decryptDeliverableBytes(bundle, preimageHex, paymentHashHex) {
  const key = deriveDeliverableKey(preimageHex, paymentHashHex);
  const iv = Buffer.from(String(bundle.ivHex).replace(/^0x/i, ""), "hex");
  const authTag = Buffer.from(String(bundle.authTagHex).replace(/^0x/i, ""), "hex");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(Buffer.from(bundle.ciphertextB64, "base64")), decipher.final()]);
}

export function formatBech32LikeInvoice(amountUnits, paymentHash) {
  const shortHash = paymentHash.replace(/^0x/, "").slice(0, 38);
  return `fibt1ckb${amountUnits}q9${shortHash}`;
}

/**
 * STRICT FAIL-CLOSED Fiber JSON-RPC 2.0 Client (fnn v0.10.1):
 * - When FIBER_RPC_URL is configured: executes live RPC and THROWS on any network/RPC error.
 *   Never silently falls back to simulated success!
 * - When FIBER_RPC_URL is NOT configured: runs explicitly in Hosted HTLC Sandbox mode.
 */
export async function fiberRpcCall(method, params) {
  const start = Date.now();
  const rpcUrl = process.env.FIBER_RPC_URL;

  if (rpcUrl) {
    let res;
    try {
      res = await fetch(rpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: Date.now(), jsonrpc: "2.0", method, params: [params] }),
      });
    } catch (err) {
      throw new Error(`Live Fiber RPC (${method}) unreachable: ${err?.message || err}`);
    }
    if (!res.ok) {
      throw new Error(`Live Fiber RPC (${method}) returned HTTP ${res.status}`);
    }
    const json = await res.json();
    if (json.error) {
      throw new Error(`Live Fiber RPC (${method}) error ${json.error.code ?? ""}: ${json.error.message || JSON.stringify(json.error)}`);
    }
    return {
      mode: "live-fiber-rpc",
      latencyMs: Date.now() - start,
      result: json.result,
      rpcRequest: { jsonrpc: "2.0", method, params: [params] },
    };
  }

  return {
    mode: "hosted-htlc-sandbox",
    latencyMs: Math.max(8, Date.now() - start + 18),
    result: { status: "ok", simulatedTransport: true, cryptographicHtlc: "real-sha256-hkdf" },
    rpcRequest: { jsonrpc: "2.0", method, params: [params] },
  };
}
