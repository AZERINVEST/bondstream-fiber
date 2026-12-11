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

function showBanner(msg, type = "info") {
  const el = $("statusBanner");
  el.textContent = msg;
  el.className = `banner ${type}`;
}

async function fetchHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    if (data.ok) {
      const fMode = data.fiber.rpcConfigured ? "LIVE FIBER RPC" : "SHA-256 HTLC · SANDBOX";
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
        <span>$${Number(d.usdEstimate).toFixed(0)} (${d.amountUnits.toLocaleString("en-US")} ${esc(d.asset)})</span>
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

function buildDeliverableSvg(deal) {
  const [c1, c2] = (deal.deliveryPalette || "#10b981,#064e3b").split(",");
  return `
  <svg class="artwork-svg" viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g-${esc(deal.id)}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${esc(c2 || "#064e3b")}"/>
        <stop offset="100%" stop-color="#07100e"/>
      </linearGradient>
    </defs>
    <rect width="800" height="260" fill="url(#g-${esc(deal.id)})"/>
    <circle cx="670" cy="60" r="110" fill="${esc(c1 || "#10b981")}" opacity="0.22"/>
    <circle cx="140" cy="220" r="95" fill="${esc(c1 || "#10b981")}" opacity="0.14"/>
    <rect x="34" y="34" width="732" height="192" rx="14" fill="none" stroke="${esc(c1 || "#10b981")}" stroke-opacity="0.45" stroke-width="2"/>
    <text x="64" y="84" fill="${esc(c1 || "#10b981")}" font-family="JetBrains Mono, monospace" font-size="15" font-weight="700">DELIVERABLE · ${esc(deal.deliveryTitle || "HD_ASSET.svg")}</text>
    <text x="64" y="132" fill="#f8fafc" font-family="Inter, sans-serif" font-size="24" font-weight="800">${esc(deal.title.slice(0, 40))}${deal.title.length > 40 ? "…" : ""}</text>
    <text x="64" y="170" fill="#cbd5e1" font-family="Inter, sans-serif" font-size="16">Created by ${esc(deal.creatorName)} for ${esc(deal.clientName)}</text>
    <text x="64" y="202" fill="#94a3b8" font-family="JetBrains Mono, monospace" font-size="13">Corridor: ${esc(deal.corridor)} · Escrow: ${deal.amountUnits.toLocaleString("en-US")} ${esc(deal.asset)}</text>
  </svg>`;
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

  let stageHtml = "";
  if (hasDelivery) {
    stageHtml = `
      <div class="preview-stage">
        <div class="kicker">${isUnlocked ? "✓ UNLOCKED ORIGINAL DELIVERABLE (PREIMAGE REVEALED)" : "🔒 WATERMARKED ESCROW PREVIEW (AWAITING PREIMAGE)"}</div>
        <div class="artwork-frame">
          ${buildDeliverableSvg(deal)}
          ${!isUnlocked ? `<div class="watermark-overlay"><div class="wm-stamp">🔒 BONDSTREAM ESCROW · PREIMAGE LOCKED</div></div>` : ""}
        </div>
        <p style="font-size:0.88rem;color:#cbd5e1">${esc(deal.deliveryNotes)}</p>
        <div class="actions-row">
          ${
            isClient && deal.status === "DELIVERED"
              ? `<button type="button" class="btn-emerald" id="approveBtn">✓ Approve &amp; Reveal Preimage (Settle in &lt;200ms)</button>
                 <button type="button" class="btn-danger" id="cancelBtn">✕ Cancel Hold Invoice (Refund Client)</button>`
              : ""
          }
          ${
            isUnlocked
              ? `<button type="button" class="btn-emerald" id="downloadCleanBtn">⬇ Download Clean Original</button>
                 <button type="button" class="btn-ghost" id="jumpProofBtn">🔍 Inspect SHA-256 Proof</button>`
              : ""
          }
        </div>
      </div>`;
  } else if (!isClient && deal.status === "LOCKED") {
    stageHtml = `
      <div class="preview-stage">
        <div class="kicker">🎨 CREATOR ACTION · UPLOAD WORK TO LOCKED HOLD INVOICE</div>
        <p style="font-size:0.88rem;color:#cbd5e1">Client <strong>${esc(deal.clientName)}</strong> has already locked <strong>${deal.amountUnits.toLocaleString("en-US")} ${esc(deal.asset)}</strong> in a Fiber Hold Invoice. Upload your deliverable below — the client will see a watermarked preview until they release the preimage.</p>
        <form id="deliverForm" class="deliver-form">
          <input type="text" id="delTitle" value="PayKiosk_Icons_v1_HD.svg" placeholder="Deliverable filename" required />
          <textarea id="delNotes" rows="3" placeholder="Delivery notes for the client">Uploaded all 12 crisp SVG checkout icons. Watermarked until preimage settlement.</textarea>
          <button type="submit" class="btn-emerald">Upload Watermarked Preview →</button>
        </form>
      </div>`;
  } else {
    stageHtml = `
      <div class="preview-stage">
        <div class="kicker">${deal.status === "REFUNDED" ? "↩ HOLD INVOICE CANCELLED & REFUNDED" : "⏳ HOLD INVOICE LOCKED · WAITING FOR CREATOR DELIVERY"}</div>
        <p style="font-size:0.88rem;color:#cbd5e1">
          ${
            deal.status === "REFUNDED"
              ? "The Hold Invoice was safely cancelled via cancel_invoice. The payment_preimage was never revealed and 100% of funds returned to the client."
              : `Funds are cryptographically locked in channel ${esc(deal.channelId)}. Switch to the <strong>🎨 Creator Desk</strong> tab above to upload the work, or cancel the Hold Invoice for a zero-loss refund.`
          }
        </p>
        <div class="actions-row">
          ${deal.status === "LOCKED" ? `<button type="button" class="btn-emerald" id="switchCreatorBtn">Switch to 🎨 Creator Desk →</button><button type="button" class="btn-danger" id="cancelBtn">✕ Cancel Hold Invoice (Refund)</button>` : ""}
        </div>
      </div>`;
  }

  panel.innerHTML = `
    <div class="vp-head">
      <div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          <h2 class="vp-title">${esc(deal.title)}</h2>
          <span class="st-badge st-${esc(deal.status)}">${esc(deal.status)}</span>
        </div>
        <div class="vp-sub">${esc(deal.corridor)} · Client: ${esc(deal.clientName)} · Creator: ${esc(deal.creatorName)}</div>
      </div>
      <div class="vp-amount">
        <div class="vp-ckb">${deal.amountUnits.toLocaleString("en-US")} ${esc(deal.asset)}</div>
        <div class="vp-usd">~$${Number(deal.usdEstimate).toFixed(2)} USD · ${deal.settlementMs ? `Settled in ${deal.settlementMs}ms` : "Fee <$0.0001"}</div>
      </div>
    </div>

    ${stageHtml}

    <div class="htlc-box">
      <div class="kicker">FIBER HOLD INVOICE · CRYPTOGRAPHIC HTLC STATE</div>
      <div class="htlc-grid">
        <div class="htlc-row"><span class="htlc-lbl">Fiber Invoice:</span><span class="htlc-val">${esc(deal.invoiceAddress)}</span></div>
        <div class="htlc-row"><span class="htlc-lbl">SHA-256 payment_hash:</span><span class="htlc-val">${esc(deal.paymentHash)}</span></div>
        <div class="htlc-row">
          <span class="htlc-lbl">payment_preimage:</span>
          <span class="htlc-val ${deal.preimageRevealed ? "" : "htlc-locked"}">
            ${deal.preimageRevealed ? `${esc(deal.paymentPreimage)} <span class="verified-pill">✓ SHA-256 VERIFIED</span>` : "🔒 WITHHELD ON SERVER UNTIL CLIENT APPROVES SETTLEMENT"}
          </span>
        </div>
        <div class="htlc-row"><span class="htlc-lbl">Execution Mode:</span><span class="htlc-val">${esc(deal.fiberMode)}</span></div>
      </div>
    </div>
  `;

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
  $("downloadCleanBtn")?.addEventListener("click", () => {
    const svg = buildDeliverableSvg(deal);
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = deal.deliveryTitle || `bondstream-${deal.id}.svg`;
    a.click();
    showBanner(`Downloaded unlocked original "${deal.deliveryTitle}"!`, "success");
  });
  $("deliverForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    runDealAction(deal.id, "deliver", {
      deliveryTitle: $("delTitle").value,
      deliveryNotes: $("delNotes").value,
    });
  });
}

async function runDealAction(dealId, action, extra = {}) {
  try {
    const res = await fetch("/api/deal-action", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dealId, action, ...extra }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "Action failed");

    const idx = state.deals.findIndex((d) => d.id === dealId);
    if (idx !== -1) state.deals[idx] = data.deal;
    renderDealList();
    renderVault();

    if (action === "approve") {
      showBanner(`✓ Preimage revealed & SHA-256 verified! Settled via Fiber HTLC in ${data.deal.settlementMs}ms — clean original unlocked.`, "success");
    } else if (action === "deliver") {
      showBanner(`✓ Watermarked preview uploaded! Switch to 👤 Client Desk to approve & release funds.`, "success");
    } else {
      showBanner(`↩ Hold Invoice cancelled via cancel_invoice — 100% of funds refunded to client.`, "info");
    }
  } catch (err) {
    showBanner(err.message, "error");
  }
}

function renderProof() {
  if (!state.proof) return;
  const s = state.proof.summary;
  $("proofKpis").innerHTML = `
    <div class="pk-card"><div class="pk-val">${s.totalDeals}</div><div class="pk-lbl">Escrow Deals</div></div>
    <div class="pk-card"><div class="pk-val">${s.settledDeals}</div><div class="pk-lbl">Settled HTLCs</div></div>
    <div class="pk-card"><div class="pk-val">$${s.totalEscrowVolumeUsd}</div><div class="pk-lbl">Escrow Volume</div></div>
  `;

  $("disclosureGrid").innerHTML = `
    <div class="disc-card">
      <h3 style="color:#34d399">✓ Real Cryptographic &amp; Persistence Components</h3>
      <ul>${s.honestDisclosure.realNow.map((x) => `<li>• ${esc(x)}</li>`).join("")}</ul>
    </div>
    <div class="disc-card">
      <h3 style="color:#f59e0b">ℹ Honest Hosted Demo Disclosure (Per Hackathon Rules)</h3>
      <ul>${s.honestDisclosure.simulatedOnHostedDemo.map((x) => `<li>• ${esc(x)}</li>`).join("")}</ul>
    </div>
  `;

  const settled = state.deals.find((d) => d.preimageRevealed);
  if (settled && !$("verifyPreimage").value) {
    $("verifyPreimage").value = settled.paymentPreimage;
    $("verifyHash").value = settled.paymentHash;
  }

  $("eventsCount").textContent = `${state.proof.events.length} cryptographic events`;
  $("eventsList").innerHTML = state.proof.events
    .map(
      (ev) => `
    <div class="ev-card">
      <div class="ev-top">
        <span>${esc(ev.eventType)} · RPC: <code>${esc(ev.rpcMethod)}</code></span>
        <span>${esc(ev.dealId)} · ${esc(ev.actor)}</span>
      </div>
      <pre class="ev-json">${esc(JSON.stringify(ev.payload, null, 2))}</pre>
    </div>`
    )
    .join("");
}

// Event wiring
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => setView(btn.getAttribute("data-view")));
});

$("openNewDealBtn").addEventListener("click", () => $("newDealModal").classList.remove("hidden"));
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
        asset: $("dealAsset").value,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || "Create failed");
    $("newDealModal").classList.add("hidden");
    $("newDealForm").reset();
    state.deals.unshift(data.deal);
    state.activeDealId = data.deal.id;
    renderDealList();
    renderVault();
    showBanner(`Locked new Fiber Hold Invoice for "${data.deal.title}" (hash ${data.deal.paymentHash.slice(0, 14)}…).`, "success");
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

// Boot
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
