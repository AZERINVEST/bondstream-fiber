# BondStream — CKBoost Submission Pack (Nervos Fiber Network Hackathon)

> **Campaign URL:** `https://ckboost.netlify.app/campaign/0x279c0e333974713deec12ddb210bb787ae07ae54b884cbc141d26fe9f03ca450`
> **Deadline:** Friday, Dec 18, 2026 — 23:59 UTC
> **Live Hosted App:** `https://bondstream-fiber.netlify.app`
> **Public Audit Ledger:** `https://bondstream-fiber.netlify.app/proof`
> **GitHub Repository:** `https://github.com/AZERINVEST/bondstream-fiber`
> **Demo Video (YouTube):** `https://youtu.be/Osk8HakxRvg`

---

## Quest 1 — Registration (100 pts)
- **Telegram handle:** `@TestedByAura` *(or your active Telegram handle)*
- **Email:** `lostfilm90.rh@gmail.com`

---

## Quest 2 — Project Details (15 Fields — Concrete, Human, Zero Fluff)

1. **Team update:** Solo founder & full-stack Web3 engineer (`Rahman Huseynov`, `@TestedByAura`), handling protocol integration, backend Postgres/HTLC state, frontend UX, and QA testing. Open to adding a dedicated Rust/Fiber infrastructure contributor post-hackathon.
2. **Team name:** `TestedByAura` (Solo)
3. **Project overview:** BondStream is a Proof-of-Delivery micro-escrow desk for `$5–$100` cross-border digital deliveries (banners, icons, translations, code patches) powered by Nervos Fiber Network Hold Invoices. A client funds a CKB (`Fibt`) Hold Invoice, the creator uploads a real file encrypted on the server with AES-256-GCM (keyed via `HKDF-SHA256(payment_preimage)` so it cannot be derived from the public `payment_hash`), and client approval settles the invoice, decrypts the original bytes, and exports a verifiable JSON Proof Receipt.
4. **Problem or pain point:** Small digital jobs (`$5–$100`) across SEA, Africa, and EMEA suffer ~20–24% fee drag (`~$4` lost on an `$18` banner order via Upwork/Fiverr + PayPal) plus 5–14 day payout holds. Direct transfers remove fees, but leave either side exposed to non-delivery or non-payment.
5. **Value proposition:** Coordinator-Assisted Fiber Hold-Invoice micro-escrow with sub-cent off-chain channel fees, cryptographic file-delivery protection (HKDF-AES-256-GCM + SHA-256 deliverable fingerprint), shareable DM pay links, and zero-loss `cancel_invoice` refunds.
6. **Target audience:**
   - *Initial beachhead (Phase 1):* Web3 / CKB ecosystem contributors, micro-bounty posters, and independent digital creators already comfortable with wallets doing `$10–$50` design, translation, and code-patch tasks.
   - *Expansion (Phase 2):* Emerging-market Telegram/Discord design & dev micro-agencies in Indonesia, Nigeria, and EMEA once RUSD stablecoin channels & local off-ramps mature.
   - *Not intended for:* Enterprise `$50,000+` multi-month retainers requiring legal arbitration or physical-goods logistics.
7. **Market research and size:** Rather than citing unverified multi-billion TAM claims, we anchor on verifiable unit economics (see our interactive Fee-Savings Calculator on the live app): a small agency running 20 micro-deliverables/month at `$18` loses `~$79/mo` (`~$950/yr`) in legacy 22% platform/PayPal fees. Capturing just 100 active Web3/creator teams running 20 tasks/month represents `$432K/yr` in initial micro-escrow GMV with immediate cash savings on day one.
8. **Competition and differentiation:**
   - *Fiverr/Upwork:* 15–20% take rate + 7–14 day payout holds.
   - *Escrow.com / Smart-contract L1 escrows:* `$10–$25` minimum fee or slow L1 confirmations + gas friction that kills `$15` deals.
   - *BondStream edge:* Uses **Fiber Hold Invoices (HTLC preimage reveal)** so lock, preview, atomic release (`<200ms`), and cancel/refund happen off-chain in CKB/UDT channels at sub-cent cost.
9. **Product-market fit:** Retention comes directly from saving `$3–$5` on *every* repeat `$15–$35` task—no token incentives required. Agencies running 20–40 design/dev micro-tasks per month save `$100+/mo` immediately and get instant creator turnaround because creators know funds are already locked in the channel.
10. **Validation and traction:** Built and deployed live at `bondstream-fiber.netlify.app` with 3 real-corridor demo scenarios (`Jakarta → Singapore`, `Lagos → London`, `Baku → Berlin`), verified end-to-end with 5 automated unit/security tests (including server-side preimage secrecy verification) and independent browser QA. Next validation step: onboard 10 designers from Indonesian/Nigerian Telegram design groups for `$10–$25` test deliveries.
11. **User experience, onboarding and go-to-market:**
    - *UX:* Two-tab workspace (`Client Desk` ↔ `Creator Desk`) + public `/proof` ledger. No complex channel jargon on the main flow—users see "Lock Escrow", "Inspect Watermarked Preview", and "Approve & Unlock".
    - *GTM:* Partner directly with Web3/Web2 creator communities on Telegram & Discord (design, video editing, bounty micro-tasks) and embed a 1-click "Pay with BondStream Escrow" link creators can paste into DMs.
12. **Revenue model and sustainability:** Flat `0.5%` protocol fee on settled Hold Invoices (capped at `$0.50`, vs. `20%+` on legacy platforms), plus optional `$9/mo` Pro workspace for agencies (custom branding, multi-milestone bundles, CSV tax export). Zero reliance on token emissions; sustainable at ~$120K/mo GMV.
13. **Fiber use and system design:** Fiber's **Hold Invoice** primitive is the core engine, not an afterthought:
    - `new_invoice` (with `payment_hash`, withholding `payment_preimage`) locks buyer liquidity in the channel.
    - Creator uploads deliverable → server renders watermarked preview while holding `payment_preimage` secret.
    - Client approval triggers `settle_invoice` with `payment_preimage`, atomically settling the off-chain HTLC (`SHA256(preimage) === payment_hash`) and unlocking the clean file.
    - Timeout or rejection triggers `cancel_invoice` for a zero-loss refund.
14. **Technical implementation and roadmap:**
    - *Stack:* Node.js serverless functions, PostgreSQL (`bs_deals`, `bs_events`), native `crypto` SHA-256 HTLC engine, Fiber v0.10.1 JSON-RPC 2.0 client (`new_invoice`, `settle_invoice`, `cancel_invoice`), vanilla ES modules UI.
    - *What works now vs. mocked/simulated:* Real 32-byte SHA-256 HTLC generation & verification, real server-side **AES-256-GCM encryption keyed via `HKDF-SHA256(payment_preimage)`** (mathematically un-derivable from public `payment_hash`), real creator file upload (SVG/PNG/JPEG/TXT up to 200 KB) with SHA-256 Deliverable Fingerprint, Exportable JSON Proof Receipts, 4-step Transaction Lifecycle Timeline, per-deal Client/Creator capability tokens, strict **fail-closed** `FIBER_RPC_URL` JSON-RPC 2.0 client (`currency: "Fibt"`, `hash_algorithm: "sha256"`), separated LIVE `fnn v0.10.1` vs Hosted Sandbox Proof Center, and `8/8` automated tests all work today. **Verified LIVE End-to-End on Nervos Fiber Testnet (2 funded `fnn v0.10.1` nodes):** opened real on-chain 600 CKB channel `0x6d2751b7...78d04` (Pudge Explorer tx `0x4df73c223b24c91b39024a890b1fdcf06cf4bb5f4c720afba3093d40718b41b4`), executed 20 CKB Hold Invoice through `Open` (`7ms`) → `Received` (`10ms`, held in TLC) → `Paid` (`7ms`, Buyer `Success`, `fee: 0x0`, Creator channel balance credited `0 → 20 CKB`), plus `cancel_invoice` (`3ms`) — see `FNN_LIVE_RPC_PROOF.json`. Hosted web demo runs in clearly labeled **Hosted HTLC Sandbox** mode for transport; RUSD/cWBTC UDT channels (`udt_type_script`) and browser WASM node integration are Phase 2 roadmap items.
    - *Roadmap:* (1) Direct browser WASM node integration (`@nervosnetwork/fiber-js`) over WSS to `bottle`/`bracer` relays; (2) real encrypted S3/R2 file storage with preimage-derived decryption keys; (3) RUSD/cWBTC stablecoin channels so creators face zero CKB price volatility.
15. **Security, regulation and key risks:**
    - *Security:* Server never returns `payment_preimage` in API responses before `SETTLED`; `cancel_invoice` protects buyers from ghosting; channel liquidity/timeout monitoring prevents stuck HTLCs.
    - *Regulatory & operational risks:* Non-custodial HTLC design avoids holding user funds on a centralized balance sheet; stablecoin liquidity depth on Fiber mainnet and local fiat off-ramps (IDR/NGN) are the primary adoption risks, mitigated by integrating RUSD/xUDT channels and local P2P off-ramps.

---

## Quest 3 — Project Submission (4 Fields)
1. **Project pitch:** BondStream is a trustless `$5–$100` digital-delivery micro-escrow desk powered by Nervos Fiber Hold Invoices. Clients lock CKB/cWBTC in a channel, preview watermarked deliverables, and reveal the SHA-256 preimage in one click for sub-200ms atomic settlement—cutting 20% legacy platform fees to under `$0.0001`.
2. **Demo video:** `https://youtu.be/Osk8HakxRvg` *(1:54 voiced 30 FPS walkthrough: Client locking Hold Invoice & server-side AES-256-GCM encryption → 1-click Fresh Demo → Approve & Reveal Preimage atomic decryption → `/proof` SHA-256 verifier + Honest Disclosure → live local `fnn v0.10.1` JSON-RPC `new_invoice`/`get_invoice`/`cancel_invoice` proof.)*
3. **Hosted demo & testing instructions:**
   - **Live URL:** `https://bondstream-fiber.netlify.app`
   - **Public Proof Ledger:** `https://bondstream-fiber.netlify.app/proof`
   - **30-Second Judge Test Flow:** (1) Open `bondstream-fiber.netlify.app` → click the Jakarta `DELIVERED` deal → verify `payment_preimage` is withheld and preview is watermarked → click **Approve & Reveal Preimage** to watch instant unlock + download; (2) Switch to **🎨 Creator Desk** → select Lagos `LOCKED` deal → upload a delivery; (3) Open **🔍 /proof Ledger** → click **Verify SHA-256** and review the Honest Disclosure panel.
4. **What works now and what comes next:** Full Client/Creator escrow workflow, real SHA-256 HTLC preimage secrecy gate, Postgres persistence, interactive `/proof` verifier, and Fiber v0.10.1 JSON-RPC client work live today. On the hosted deployment, Fiber node transport runs in clearly labeled `hosted-htlc-sandbox` mode (until `FIBER_RPC_URL` is pointed at a live `fnn` node). Next: browser WASM Fiber node (`@nervosnetwork/fiber-js`), preimage-encrypted file blobs, and RUSD stablecoin channel routing.
