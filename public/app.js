const state = {
  view: "client",
  deals: [],
  activeDealId: null,
  proof: null,
};

const $ = (id) => document.getElementById(id);

function esc(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function getRoleTokens(dealId) {
  try {
    return JSON.parse(sessionStorage.getItem(`bs_tokens_${dealId}`) || "{}");
  } catch {
    return {};
  }
}

function saveRoleTokens(dealId, tokens) {
  if (!tokens) return;
  try {
    sessionStorage.setItem(`bs_tokens_${dealId}`, JSON.stringify(tokens));
  } catch {}
}

function showBanner(msg, type = "info") {
  const el = $("statusBanner");
  el.textContent = msg;
  el.className = `banner ${type}`;
}

function highlightJson(obj) {
  const raw = JSON.stringify(obj, null, 2);
  return esc(raw).replace(
    /(&quot;(?:\\.|[^&])*?&quot;(?=\s*:))|(&quot;(?:\\.|[^&])*?&quot;)|\b(true|false)\b|\b(null)\b|(-?\d+(?:\.\d+)?)/g,
    (m, key, str, bool, nul, num) => {
      if (key) return `<span class="jk">${key}</span>`;
      if (str) return `<span class="js">${str}</span>`;
      if (bool) return `<span class="jb">${bool}</span>`;
      if (nul) return `<span class="jnull">${nul}</span>`;
      if (num) return `<span class="jn">${num}</span>`;
      return m;
    }
  );
}

async function fetchHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    if (data.ok) {
      const fMode = data.fiber.rpcConfigured ? "LIVE FIBER RPC" : "HKDF HTLC · SANDBOX";
      const dbMode = data.database.configured ? "POSTGRES LIVE" : "LOCAL";
      $("modeText").textContent = `${fMode} · ${dbMode}`;
    }
  } catch {
    $("modeText").textContent = "OFFLINE";
  }
}

async function loadDeals() {
  const res = await fetch("/api/deals");
  const data = await res.json();
  if (!data.ok) return;
  state.deals = data.deals;
  if (!state.activeDealId || !state.deals.some((d) => d.id === state.activeDealId)) {
    state.activeDealId = state.deals[0]?.id || null;
  }
  renderDealList();
  renderVault();
}

async function loadProof() {
  const res = await fetch("/api/proof");
  const data = await res.json();
  if (!data.ok) return;
  state.proof = data;
  renderProof();
}

function setView(view) {
  state.view = view;
  document.querySelectorAll(".tab-btn").forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-view") === view);
  });

  if (view === "proof") {
    $("workspaceView").classList.add("hidden");
    $("proofView").classList.remove("hidden");
    window.history.replaceState({}, "", "/proof");
    loadProof();
  } else {
    $("proofView").classList.add("hidden");
    $("workspaceView").classList.remove("hidden");
    if (state.activeDealId) {
      window.history.replaceState({}, "", `/deal/${encodeURIComponent(state.activeDealId)}`);
    }
    renderVault();
  }
}

function renderDealList() {
  const el = $("dealList");
  el.innerHTML = state.deals
    .map(
      (d) => `
    <button type="button" class="deal-item ${d.id === state.activeDealId ? "active" : ""}" data-deal-id="${esc(d.id)}">
      <div class="di-top">
        <span class="di-title">${esc(d.title)}</span>
        <span class="st-badge st-${esc(d.status)}">${esc(d.status)}</span>
      </div>
      <div class="di-meta">
        <span>${esc(d.corridor)}</span>
        <span>$${Number(d.usdEstimate).toFixed(0)} (${d.amountUnits.toLocaleString("en-US")} CKB)</span>
      </div>
    </button>`
    )
    .join("");

  el.querySelectorAll("[data-deal-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeDealId = btn.getAttribute("data-deal-id");
      if (state.view !== "proof") {
        window.history.replaceState({}, "", `/deal/${encodeURIComponent(state.activeDealId)}`);
      }
      renderDealList();
      renderVault();
    });
  });
}

function buildLockedPreviewSvg(deal) {
  const enc = deal.encryptedBundle || {};
  return `
  <svg class="artwork-svg" viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <pattern id="grid-${esc(deal.id)}" width="24" height="24" patternUnits="userSpaceOnUse">
        <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(245,158,11,0.14)" stroke-width="1"/>
      </pattern>
    </defs>
    <rect width="800" height="260" fill="#091311"/>
    <rect width="800" height="260" fill="url(#grid-${esc(deal.id)})"/>
    <rect x="34" y="24" width="732" height="212" rx="14" fill="rgba(7,16,14,0.88)" stroke="#f59e0b" stroke-opacity="0.55" stroke-width="2" stroke-dasharray="8 6"/>
    <text x="64" y="66" fill="#f59e0b" font-family="JetBrains Mono, monospace" font-size="13.5" font-weight="700">🔒 AES-256-GCM ENCRYPTED (${enc.isRealUploadedFile ? "REAL UPLOADED FILE" : "DEMO ASSET"}) · ZERO PLAINTEXT IN DOM</text>
    <text x="64" y="106" fill="#f8fafc" font-family="Inter, sans-serif" font-size="21" font-weight="800">${esc(deal.deliveryTitle || "Encrypted_Asset")} (${enc.ciphertextBytes || 0} bytes · ${esc(enc.mimeType || "svg")})</text>
    <text x="64" y="140" fill="#38bdf8" font-family="JetBrains Mono, monospace" font-size="11.5">FILE SHA-256: ${esc(enc.deliverableSha256 || "0x...")}</text>
    <text x="64" y="166" fill="#94a3b8" font-family="JetBrains Mono, monospace" font-size="11.5">CIPHERTEXT: ${esc(enc.ciphertextPreview || "0x...")}</text>
    <text x="64" y="192" fill="#94a3b8" font-family="JetBrains Mono, monospace" font-size="11.5">IV: ${esc(enc.ivHex || "0x...")} · AUTH_TAG: ${esc(enc.authTagHex || "0x...")}</text>
    <text x="64" y="218" fill="#34d399" font-family="JetBrains Mono, monospace" font-size="11.5">KEY: HKDF-SHA256(payment_preimage) — Cannot be derived from public payment_hash!</text>
  </svg>`;
}

function renderUnlockedAsset(deal) {
  if (deal.cleanDeliverableSvg) return deal.cleanDeliverableSvg;
  if (deal.cleanDeliverableB64 && (deal.deliveryMime === "image/png" || deal.deliveryMime === "image/jpeg")) {
    return `<img class="img-preview" src="data:${esc(deal.deliveryMime)};base64,${deal.cleanDeliverableB64}" alt="${esc(deal.deliveryTitle)}" />`;
  }
  if (deal.cleanDeliverableB64 && deal.deliveryMime === "text/plain") {
    try {
      const txt = atob(deal.cleanDeliverableB64);
      return `<pre class="text-preview">${esc(txt.slice(0, 2000))}</pre>`;
    } catch {}
  }
  return buildLockedPreviewSvg(deal);
}

function buildProofReceipt(deal) {
  return {
    schema: "bondstream-proof-receipt/v1",
    exportedAt: new Date().toISOString(),
    environment: deal.fiberMode === "live-fiber-rpc" ? "LIVE_FIBER_TESTNET" : "HOSTED_HTLC_SANDBOX",
    trustModel: "Coordinator-Assisted Fiber Hold-Invoice Escrow",
    deal: {
      id: deal.id,
      title: deal.title,
      corridor: deal.corridor,
      client: deal.clientName,
      creator: deal.creatorName,
      amountCkb: deal.amountUnits,
      usdEstimate: deal.usdEstimate,
      status: deal.status,
      settlementMs: deal.settlementMs,
    },
    fiberHtlc: {
      currency: "Fibt",
      invoiceAddress: deal.invoiceAddress,
      paymentHash: deal.paymentHash,
      paymentPreimage: deal.paymentPreimage,
      preimageRevealed: deal.preimageRevealed,
    },
    deliverable: {
      filename: deal.deliveryTitle,
      mimeType: deal.deliveryMime,
      isRealUploadedFile: Boolean(deal.isRealUploadedFile),
      deliverableSha256: deal.encryptedBundle?.deliverableSha256 || null,
      encryption: deal.encryptedBundle?.algorithm || null,
      keyDerivation: deal.encryptedBundle?.keyDerivation || null,
    },
  };
}

function buildTimelineHtml(deal) {
  const s = deal.status;
  const cancelled = s === "CANCELLED" || s === "REFUNDED";
  const step1 = "done";
  const step2 = s === "AWAITING_PAYMENT" ? "active" : cancelled ? "cancelled" : "done";
  const step3 = s === "DELIVERED" || s === "SETTLED" ? "done" : s === "FUNDS_HELD" || s === "LOCKED" ? "active" : cancelled ? "cancelled" : "pending";
  const step4 = s === "SETTLED" ? "done" : s === "DELIVERED" ? "active" : cancelled ? "cancelled" : "pending";
  const badge = (st, doneTxt, actTxt) =>
    st === "done" ? `✓ ${doneTxt}` : st === "active" ? `● ${actTxt}` : st === "cancelled" ? "✕ CANCELLED" : "○ PENDING";

  return `
    <div class="timeline-bar" aria-label="Transaction lifecycle">
      <div class="tl-step ${step1}"><span class="tl-lbl">1. HOLD INVOICE</span><span class="tl-st">${badge(step1, "OPEN", "OPEN")}</span></div>
      <div class="tl-step ${step2}"><span class="tl-lbl">2. FIBER PAYMENT</span><span class="tl-st">${badge(step2, "RECEIVED", "AWAITING")}</span></div>
      <div class="tl-step ${step3}"><span class="tl-lbl">3. DELIVERABLE</span><span class="tl-st">${badge(step3, "SEALED (HKDF)", "WAITING FILE")}</span></div>
      <div class="tl-step ${step4}"><span class="tl-lbl">4. SETTLEMENT</span><span class="tl-st">${badge(step4, "PAID + UNLOCKED", "AWAITING APPROVE")}</span></div>
    </div>`;
}

function renderVault() {
  const deal = state.deals.find((d) => d.id === state.activeDealId);
  const panel = $("vaultPanel");
  if (!deal) {
    panel.innerHTML = `<p>Select or create an escrow deal on the left.</p>`;
    return;
  }

  const isClient = state.view === "client";
  const hasDelivery = Boolean(deal.deliveryTitle);
  const isUnlocked = deal.status === "SETTLED";
  const isFunded = deal.status === "FUNDS_HELD" || deal.status === "LOCKED";
  const isCancelled = deal.status === "CANCELLED" || deal.status === "REFUNDED";

  let stageHtml = "";
  if (deal.status === "AWAITING_PAYMENT") {
    stageHtml = `
      <div class="preview-stage">
        <div class="kicker">⏳ STEP 1 · INVOICE OPEN (AWAITING FIBER HOLD PAYMENT)</div>
        <p style="font-size:0.88rem;color:#cbd5e1">
          Hold Invoice created (Fiber status: <code>Open</code>). No funds are held yet — creator upload stays blocked until payment reaches <code>Received</code>.
        </p>
        <div class="actions-row">
          <button type="button" class="btn-emerald" id="confirmPayBtn">✓ Confirm Hold Payment (Open → Received)</button>
          <button type="button" class="btn-danger" id="cancelBtn">✕ Cancel Invoice</button>
        </div>
      </div>`;
  } else if (hasDelivery) {
    stageHtml = `
      <div class="preview-stage">
        <div class="kicker">${isUnlocked ? "✓ UNLOCKED ORIGINAL DELIVERABLE (HKDF-AES-256-GCM DECRYPTED)" : "🔒 SERVER-ENCRYPTED VAULT (CLEAN FILE WITHHELD UNTIL PREIMAGE)"}</div>
        <div class="artwork-frame">
          ${isUnlocked ? renderUnlockedAsset(deal) : buildLockedPreviewSvg(deal)}
        </div>
        <p style="font-size:0.88rem;color:#cbd5e1">${esc(deal.deliveryNotes)}</p>
        <div class="actions-row">
          ${
            isClient && deal.status === "DELIVERED"
              ? `<button type="button" class="btn-emerald" id="approveBtn">✓ Approve &amp; Reveal Preimage</button>
                 <button type="button" class="btn-danger" id="cancelBtn">✕ Cancel Hold Invoice (Refund)</button>`
              : ""
          }
          ${
            isUnlocked
              ? `<button type="button" class="btn-emerald" id="downloadCleanBtn">⬇ Download Clean Original</button>
                 <button type="button" class="btn-ghost" id="exportReceiptBtn">📄 Export Proof Receipt</button>
                 <button type="button" class="btn-ghost" id="jumpProofBtn">🔍 Verify SHA-256</button>`
              : ""
          }
        </div>
      </div>`;
  } else if (!isClient && isFunded) {
    stageHtml = `
      <div class="preview-stage">
        <div class="kicker">🎨 CREATOR ACTION · UPLOAD REAL FILE TO FUNDED HOLD INVOICE</div>
        <p style="font-size:0.88rem;color:#cbd5e1">Client <strong>${esc(deal.clientName)}</strong> funded <strong>${deal.amountUnits.toLocaleString("en-US")} CKB</strong> (<code>Received</code>). Upload a real SVG, PNG, JPEG, or TXT/PATCH file (up to 200 KB) — BondStream hashes its SHA-256 fingerprint and encrypts the bytes via <code>HKDF-SHA256(preimage)</code>.</p>
        <form id="deliverForm" class="deliver-form">
          <div class="file-drop">
            <label for="delFile">Attach Real File (optional — falls back to demo SVG if empty)</label>
            <input type="file" id="delFile" accept=".svg,.png,.jpg,.jpeg,.txt,.patch,image/svg+xml,image/png,image/jpeg,text/plain" />
          </div>
          <input type="text" id="delTitle" value="PayKiosk_Icons_v1_HD.svg" placeholder="Deliverable filename" required />
          <textarea id="delNotes" rows="2" placeholder="Delivery notes for the client">Uploaded final asset. Encrypted with HKDF-AES-256-GCM until preimage settlement.</textarea>
          <button type="submit" class="btn-emerald">Encrypt &amp; Upload Deliverable →</button>
        </form>
      </div>`;
  } else {
    stageHtml = `
      <div class="preview-stage">
        <div class="kicker">${isCancelled ? "↩ HOLD INVOICE CANCELLED & REFUNDED" : "⏳ FUNDS HELD (RECEIVED) · WAITING FOR CREATOR UPLOAD"}</div>
        <p style="font-size:0.88rem;color:#cbd5e1">
          ${
            isCancelled
              ? "The Hold Invoice was safely cancelled via cancel_invoice. The payment_preimage was never revealed and locked funds returned to the client."
              : `Hold payment is confirmed in channel ${esc(deal.channelId)}. Switch to <strong>🎨 Creator Desk</strong> to upload a real deliverable file, or copy the DM link below.`
          }
        </p>
        <div class="actions-row">
          ${isFunded ? `<button type="button" class="btn-emerald" id="switchCreatorBtn">Switch to 🎨 Creator Desk →</button><button type="button" class="btn-danger" id="cancelBtn">✕ Cancel Hold Invoice</button>` : ""}
        </div>
      </div>`;
  }

  panel.innerHTML = `
    <div class="vp-head">
      <div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <h2 class="vp-title">${esc(deal.title)}</h2>
          <span class="st-badge st-${esc(deal.status)}">${esc(deal.status)}</span>
          <button type="button" class="btn-new" id="copyDmLinkBtn" title="Copy shareable escrow link for Telegram/WhatsApp DM">🔗 Copy DM Link</button>
        </div>
        <div class="vp-sub">${esc(deal.corridor)} · Client: ${esc(deal.clientName)} · Creator: ${esc(deal.creatorName)}</div>
      </div>
      <div class="vp-amount">
        <div class="vp-ckb">${deal.amountUnits.toLocaleString("en-US")} CKB</div>
        <div class="vp-usd">~$${Number(deal.usdEstimate).toFixed(2)} USD · ${deal.settlementMs ? `Settled (${deal.settlementMs}ms)` : "CKB / Fibt"}</div>
      </div>
    </div>

    ${buildTimelineHtml(deal)}

    ${stageHtml}

    <div class="htlc-box">
      <div class="kicker">FIBER HOLD INVOICE · CRYPTOGRAPHIC HTLC STATE</div>
      <div class="htlc-grid">
        <div class="htlc-row"><span class="htlc-lbl">Fiber Invoice (Fibt):</span><span class="htlc-val">${esc(deal.invoiceAddress)}</span></div>
        <div class="htlc-row"><span class="htlc-lbl">SHA-256 payment_hash:</span><span class="htlc-val">${esc(deal.paymentHash)}</span></div>
        <div class="htlc-row">
          <span class="htlc-lbl">payment_preimage:</span>
          <span class="htlc-val ${deal.preimageRevealed ? "" : "htlc-locked"}">
            ${deal.preimageRevealed ? `${esc(deal.paymentPreimage)} <span class="verified-pill">✓ SHA-256 VERIFIED</span>` : "🔒 WITHHELD BY COORDINATOR UNTIL CLIENT APPROVES"}
          </span>
        </div>
        ${deal.encryptedBundle?.deliverableSha256 ? `<div class="htlc-row"><span class="htlc-lbl">Deliverable SHA-256:</span><span class="htlc-val">${esc(deal.encryptedBundle.deliverableSha256)}</span></div>` : ""}
        <div class="htlc-row"><span class="htlc-lbl">Key Derivation:</span><span class="htlc-val">HKDF-SHA256(ikm=preimage, salt=payment_hash) → AES-256-GCM</span></div>
        <div class="htlc-row"><span class="htlc-lbl">Execution Mode:</span><span class="htlc-val">${esc(deal.fiberMode)}${deal.isDemoSeed ? " (Demo Seed)" : ""}</span></div>
      </div>
    </div>
  `;

  $("copyDmLinkBtn")?.addEventListener("click", async () => {
    const shareUrl = `${window.location.origin}/deal/${encodeURIComponent(deal.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showBanner(`🔗 Copied DM Pay Link: ${shareUrl} — paste into Telegram or WhatsApp!`, "success");
    } catch {
      showBanner(`DM Pay Link: ${shareUrl}`, "info");
    }
  });

  $("confirmPayBtn")?.addEventListener("click", () => runDealAction(deal.id, "confirm_payment"));
  $("approveBtn")?.addEventListener("click", () => runDealAction(deal.id, "approve"));
  $("cancelBtn")?.addEventListener("click", () => runDealAction(deal.id, "cancel"));
  $("switchCreatorBtn")?.addEventListener("click", () => setView("creator"));
  $("jumpProofBtn")?.addEventListener("click", () => {
    setView("proof");
    if (deal.paymentPreimage) {
      $("verifyPreimage").value = deal.paymentPreimage;
      $("verifyHash").value = deal.paymentHash;
    }
  });
  $("exportReceiptBtn")?.addEventListener("click", () => {
    const receipt = buildProofReceipt(deal);
    const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `bondstream-receipt-${deal.id}.json`;
    a.click();
    showBanner(`📄 Exported verifiable Proof Receipt JSON for ${deal.id}!`, "success");
  });
  $("downloadCleanBtn")?.addEventListener("click", () => {
    if (!deal.cleanDeliverableB64) return;
    const bin = Uint8Array.from(atob(deal.cleanDeliverableB64), (c) => c.charCodeAt(0));
    const blob = new Blob([bin], { type: deal.deliveryMime || "application/octet-stream" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = deal.deliveryTitle || `bondstream-${deal.id}.bin`;
    a.click();
    showBanner(`⬇ Downloaded decrypted original "${deal.deliveryTitle}"!`, "success");
  });

  $("delFile")?.addEventListener("change", (e) => {
    const f = e.target.files?.[0];
    if (f) $("delTitle").value = f.name;
  });

  $("deliverForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const extra = {
      deliveryTitle: $("delTitle").value,
      deliveryNotes: $("delNotes").value,
    };
    const file = $("delFile")?.files?.[0];
    if (file) {
      if (file.size > 200 * 1024) {
        showBanner("File exceeds 200 KB limit for serverless demo storage.", "error");
        return;
      }
      const b64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      extra.fileDataB64 = b64;
      extra.fileMime = file.type || (file.name.endsWith(".svg") ? "image/svg+xml" : "text/plain");
    }
    runDealAction(deal.id, "deliver", extra);
  });
}

async function runDealAction(dealId, action, extra = {}) {
  try {
    const tokens = getRoleTokens(dealId);
    const roleToken = action === "deliver" ? tokens.creatorToken || "" : tokens.clientToken || "";
    const res = await fetch("/api/deal-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dealId, action, roleToken, ...extra }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "Action failed");

    const idx = state.deals.findIndex((d) => d.id === dealId);
    if (idx !== -1) state.deals[idx] = data.deal;
    renderDealList();
    renderVault();

    if (action === "confirm_payment") {
      showBanner(`✓ Hold Invoice funded (Open → Received)! Switch to 🎨 Creator Desk to upload the file.`, "success");
    } else if (action === "approve") {
      showBanner(`✓ Preimage revealed & HKDF-AES-256-GCM decrypted! Export your Proof Receipt or download the clean file.`, "success");
    } else if (action === "deliver") {
      showBanner(`✓ Deliverable encrypted with HKDF-AES-256-GCM & SHA-256 fingerprinted! Switch to 👤 Client Desk to approve.`, "success");
    } else {
      showBanner(`↩ Hold Invoice cancelled via cancel_invoice — preimage never revealed.`, "info");
    }
  } catch (err) {
    showBanner(err.message, "error");
  }
}

function renderProofEventsList() {
  if (!state.proof) return;
  const q = String($("proofSearchInput")?.value || "").trim().toLowerCase();
  const filtered = q
    ? state.proof.events.filter(
        (ev) =>
          ev.dealId.toLowerCase().includes(q) ||
          ev.rpcMethod.toLowerCase().includes(q) ||
          ev.eventType.toLowerCase().includes(q) ||
          ev.actor.toLowerCase().includes(q)
      )
    : state.proof.events;

  $("eventsCount").textContent = `${filtered.length} of ${state.proof.events.length} sandbox events`;
  $("eventsList").innerHTML = filtered
    .map(
      (ev) => `
    <div class="ev-card">
      <div class="ev-top">
        <span>${esc(ev.eventType)} · RPC: <code>${esc(ev.rpcMethod)}</code></span>
        <span>${esc(ev.dealId)} · ${esc(ev.actor)}</span>
      </div>
      <pre class="ev-json">${highlightJson(ev.payload)}</pre>
    </div>`
    )
    .join("");
}

function renderProof() {
  if (!state.proof) return;
  const s = state.proof.summary;
  const fnn = state.proof.liveTestnetProof;

  $("proofKpis").innerHTML = `
    <div class="pk-card"><div class="pk-val" style="color:#34d399">${fnn.verifiedCalls.length}</div><div class="pk-lbl">Live fnn RPC Proofs</div></div>
    <div class="pk-card"><div class="pk-val" style="color:#f59e0b">${s.sandboxDemoDeals}</div><div class="pk-lbl">Sandbox Demo Deals</div></div>
    <div class="pk-card"><div class="pk-val" style="color:#38bdf8">${s.sandboxSettledDeals}</div><div class="pk-lbl">Sandbox Settled</div></div>
  `;

  $("liveFnnBox").innerHTML = `
    <div class="kicker">✓ LIVE TESTNET PROOF · VERIFIED AGAINST LOCAL ${esc(fnn.binary)}</div>
    <div style="font-family:var(--font-mono);font-size:0.74rem;color:#94a3b8;word-break:break-all">
      Network: <strong style="color:#ecfdf5">${esc(fnn.network)}</strong> · Chain Hash: ${esc(fnn.chainHash)} · Node Pubkey: ${esc(fnn.nodePubkey)}
    </div>
    <div class="fnn-calls">
      ${fnn.verifiedCalls
        .map(
          (c) => `
        <div class="fnn-call">
          <span><strong style="color:#34d399">✓ ${esc(c.method)}</strong> · mode: <code>${esc(c.mode)}</code></span>
          <span style="color:#f59e0b">${c.latencyMs}ms · ${c.status ? `status: ${esc(c.status)}` : `currency: ${esc(c.currency)} · ${esc(c.hash_algorithm)}`}</span>
        </div>`
        )
        .join("")}
    </div>
    <p style="font-size:0.78rem;color:#94a3b8;margin-top:10px">${esc(fnn.scopeNote)}</p>
  `;

  $("disclosureGrid").innerHTML = `
    <div class="disc-card">
      <h3 style="color:#34d399">✓ Real Cryptographic &amp; RPC Components</h3>
      <ul>${s.honestDisclosure.realNow.map((x) => `<li>• ${esc(x)}</li>`).join("")}</ul>
    </div>
    <div class="disc-card">
      <h3 style="color:#f59e0b">ℹ Honest Trust Model &amp; Sandbox Disclosure</h3>
      <ul>${s.honestDisclosure.simulatedOnHostedDemo.map((x) => `<li>• ${esc(x)}</li>`).join("")}</ul>
    </div>
  `;

  const settled = state.deals.find((d) => d.preimageRevealed);
  if (settled && !$("verifyPreimage").value) {
    $("verifyPreimage").value = settled.paymentPreimage;
    $("verifyHash").value = settled.paymentHash;
  }

  renderProofEventsList();
}

// Fee Savings Calculator
function updateCalculator() {
  const gigs = Number($("calcGigs")?.value || 20);
  const price = 18;
  const monthlyLegacyFee = gigs * price * 0.22;
  const yearlySaved = Math.round(monthlyLegacyFee * 12);
  $("calcLabel").textContent = `${gigs} gigs/mo × $${price}`;
  $("calcOld").textContent = `-$${monthlyLegacyFee.toFixed(2)}/mo`;
  $("calcNew").textContent = `~$${yearlySaved.toLocaleString("en-US")}/yr saved`;
}
$("calcGigs")?.addEventListener("input", updateCalculator);
updateCalculator();
$("proofSearchInput")?.addEventListener("input", renderProofEventsList);

// Event wiring
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => setView(btn.getAttribute("data-view")));
});

$("openNewDealBtn").addEventListener("click", () => $("newDealModal").classList.remove("hidden"));
$("spawnDemoBtn").addEventListener("click", async () => {
  try {
    showBanner("Spawning fresh DELIVERED Fiber Hold Invoice with real HKDF-AES-256-GCM ciphertext…", "info");
    const res = await fetch("/api/deals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ freshDemo: true }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "Demo spawn failed");
    state.deals.unshift(data.deal);
    state.activeDealId = data.deal.id;
    setView("client");
    renderDealList();
    renderVault();
    showBanner(`⚡ Fresh Demo Deal ready! Inspect HKDF-AES-256-GCM lock or click Approve & Reveal Preimage.`, "success");
  } catch (err) {
    showBanner(err.message, "error");
  }
});
$("closeNewDealBtn").addEventListener("click", () => $("newDealModal").classList.add("hidden"));
$("newDealModal").addEventListener("click", (e) => {
  if (e.target === $("newDealModal")) $("newDealModal").classList.add("hidden");
});

$("newDealForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    const res = await fetch("/api/deals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: $("dealTitle").value,
        clientName: $("dealClient").value,
        creatorName: $("dealCreator").value,
        corridor: $("dealCorridor").value,
        usdEstimate: Number($("dealUsd").value),
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "Create failed");
    saveRoleTokens(data.deal.id, data.roleTokens);
    $("newDealModal").classList.add("hidden");
    $("newDealForm").reset();
    state.deals.unshift(data.deal);
    state.activeDealId = data.deal.id;
    renderDealList();
    renderVault();
    showBanner(`Created Hold Invoice "${data.deal.title}" (Open). Role tokens stored for this browser session.`, "success");
  } catch (err) {
    showBanner(err.message, "error");
  }
});

$("verifyForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const res = await fetch("/api/proof", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      preimage: $("verifyPreimage").value.trim(),
      paymentHash: $("verifyHash").value.trim(),
    }),
  });
  const data = await res.json();
  const box = $("verifyResult");
  box.classList.remove("hidden");
  if (data.verified) {
    box.className = "verify-result ok";
    box.textContent = "✓ VALID SHA-256 HTLC PREIMAGE — SHA256(payment_preimage) === payment_hash";
  } else {
    box.className = "verify-result bad";
    box.textContent = "✕ MISMATCH — Preimage does not hash to the provided payment_hash.";
  }
});

async function boot() {
  fetchHealth();
  const dealMatch = window.location.pathname.match(/^\/deal\/([^/]+)/);
  if (dealMatch?.[1]) state.activeDealId = decodeURIComponent(dealMatch[1]);
  await loadDeals();
  if (window.location.pathname === "/proof") {
    setView("proof");
  }
}

boot();
