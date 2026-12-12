# BondStream — Trustless Micro-Escrow on Nervos Fiber Hold Invoices

Built for the **Nervos Fiber Network "Show Me the Use Case" Product Hackathon** (Dec 2026).

## The Problem
For `$5–$100` cross-border digital gigs across Southeast Asia, Africa, and EMEA (banners, icons, translations, code diffs), legacy rails fail:
- Upwork / Fiverr + PayPal take **15–30%** in combined fees and hold funds for **5–14 days**.
- Direct crypto transfers without escrow expose either the client or the creator to non-delivery / non-payment.

## How BondStream Uses Nervos Fiber Network
1. **Lock (`new_invoice` with `currency: "Fibt"`, `payment_hash`, `hash_algorithm: "sha256"`)**: Client locks CKB or cWBTC in a **Fiber Hold Invoice** (`<$0.0001` channel fee). The 32-byte `payment_preimage` is never exposed prematurely.
2. **Server-Side AES-256-GCM Encryption**: When the creator uploads a deliverable, the server encrypts the clean original with **AES-256-GCM** keyed by `SHA-256(payment_preimage)`. Zero plaintext SVG/asset ever reaches the browser before settlement (DevTools-proof!).
3. **Atomic Release (`settle_invoice` with `payment_preimage`)**: Clicking **Approve & Reveal Preimage** verifies `SHA256(preimage) === payment_hash`, settles the Fiber channel in `<200ms`, and decrypts + unlocks the clean original atomically.
4. **Zero-Loss Refund (`cancel_invoice`)**: If delivery fails, cancelling the Hold Invoice returns 100% of locked funds without revealing the preimage or decrypting the asset.

## Live Demo & Transparent Disclosure
- **Live Hosted App:** `https://bondstream-fiber.netlify.app` *(use the 1-click `⚡ Demo` button to spawn a fresh `DELIVERED` escrow anytime)*
- **Public Audit Ledger:** `https://bondstream-fiber.netlify.app/proof`
- **Demo Video (1:54 Voiced Walkthrough + Live `fnn v0.10.1` Proof):** `https://youtu.be/Osk8HakxRvg`
- **Real in Hosted Demo**: Real 32-byte SHA-256 HTLC generation & verification, real server-side AES-256-GCM deliverable encryption keyed by `SHA-256(payment_preimage)`, server-side preimage secrecy gate, Netlify PostgreSQL persistence (`bs_deals` + `bs_events`), interactive `/proof` verifier, and a complete Fiber v0.10.1 JSON-RPC 2.0 client (`new_invoice`, `settle_invoice`, `cancel_invoice`).
- **Live Fiber Node Mode (`FIBER_RPC_URL`)**: Set `FIBER_RPC_URL=http://127.0.0.1:8227` against a local `fnn` v0.10.1 node connected to `fiber-testnet-public-bottle` / `bracer` to switch seamlessly from Hosted HTLC Sandbox to Live Fiber RPC.

## Run Locally & Test (6/6 Passing)
```bash
npm install
npm test
```
