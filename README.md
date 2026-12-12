# BondStream — Proof-of-Delivery Micro-Escrow on Nervos Fiber Hold Invoices

Built for the **Nervos Fiber Network "Show Me the Use Case" Product Hackathon** (Dec 2026).

## The Problem
For `$5–$100` cross-border digital deliveries (banners, icon sets, translations, Solidity/code patches), legacy platforms fail:
- Upwork / Fiverr + PayPal take **~20–24%** in combined fees (`~$4` on an `$18` gig) and hold payouts for **5–14 days**.
- Direct wallet transfers remove fees, but leave either the buyer or the creator exposed to non-delivery or non-payment.

## How BondStream Works (Faithful Fiber Hold-Invoice State Machine)
1. **Create Invoice (`AWAITING_PAYMENT` / Fiber `Open`)**: Calls `new_invoice` (`currency: "Fibt"`, `payment_hash`, `hash_algorithm: "sha256"`) and issues per-deal Client & Creator capability tokens (`403` enforced on unauthorized mutations).
2. **Confirm Hold Payment (`FUNDS_HELD` / Fiber `Received`)**: Verifies payment is held in channel before allowing delivery.
3. **Real File Upload + HKDF-AES-256-GCM Encryption (`DELIVERED`)**: Creator uploads a real file (SVG, PNG, JPEG, TXT/PATCH up to 200 KB). BondStream computes its **SHA-256 Deliverable Fingerprint** and encrypts the bytes on the server with **AES-256-GCM** using a key derived via **`HKDF-SHA256(ikm=payment_preimage, salt=payment_hash, info="bondstream-deliverable-aes256gcm-v1")`** — mathematically un-derivable from the public `payment_hash`. Zero plaintext reaches the browser before settlement.
4. **Atomic Reveal & Proof Receipt (`SETTLED` / Fiber `Paid`)**: Client clicks **Approve & Reveal Preimage** → server verifies `SHA-256(preimage) === payment_hash`, calls `settle_invoice`, decrypts the original file bytes, and generates an **Exportable JSON Proof Receipt**.
5. **Zero-Loss Cancel (`CANCELLED`)**: Calling `cancel_invoice` refunds the client without revealing the preimage or decrypting the file.

## Live Demo, Proofs & Honest Trust Model Disclosure
- **Live Hosted App:** `https://bondstream-fiber.netlify.app` *(use 1-click `⚡ Demo` or `🔗 Copy DM Link`)*
- **Public Audit Ledger:** `https://bondstream-fiber.netlify.app/proof` *(strictly separates `LIVE fnn v0.10.1 Testnet Proofs` from `Hosted Sandbox` counts)*
- **Verified LIVE End-to-End `fnn v0.10.1` Proof (`Open → Received → Paid`):** [FNN_LIVE_RPC_PROOF.json](./FNN_LIVE_RPC_PROOF.json)
  - On-chain CKB Testnet Funding Tx (600 CKB channel `0x6d2751b7...78d04`): [`0x4df73c22...41b4` on Pudge Explorer](https://pudge.explorer.nervos.org/transaction/0x4df73c223b24c91b39024a890b1fdcf06cf4bb5f4c720afba3093d40718b41b4)
  - Live 20 CKB Hold Invoice (`Buyer :8227 → Creator :8237`): `new_invoice` (`7ms`, `Open`) → `send_payment` (`10ms`, `Received` held in TLC) → `settle_invoice` (`7ms`, `Paid`, Buyer `Success`, `fee: 0x0`, Creator local balance `0 → 20 CKB` / `0x77359400` shannons)!
  - Cancel path verified: `cancel_invoice` (`3ms`, `Cancelled`)!
- **Demo Video:** `https://youtu.be/Osk8HakxRvg`
- **Honest Trust Model:** The current hackathon prototype operates as **Coordinator-Assisted Fiber Hold-Invoice Escrow** (the coordinator holds `payment_preimage` until Client approval). Non-custodial buyer-held preimage, Creator-node direct invoice settlement (`Buyer → Fiber HTLC → Creator Node`), and RUSD/cWBTC UDT channels (`udt_type_script`) are Phase 2 roadmap items.
- **Strict Fail-Closed RPC:** When `FIBER_RPC_URL` is configured, any Fiber RPC error returns HTTP `502` and NEVER silently falls back to simulated success.

## Run Locally & Test (8/8 Passing)
```bash
npm install
npm test
```
