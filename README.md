# BondStream — Trustless Micro-Escrow on Nervos Fiber Hold Invoices

Built for the **Nervos Fiber Network "Show Me the Use Case" Product Hackathon** (Dec 2026).

## The Problem
For `$5–$100` cross-border digital gigs across Southeast Asia, Africa, and EMEA (banners, icons, translations, code diffs), legacy rails fail:
- Upwork / Fiverr + PayPal take **15–30%** in combined fees and hold funds for **5–14 days**.
- Direct crypto transfers without escrow expose either the client or the creator to non-delivery / non-payment.

## How BondStream Uses Nervos Fiber Network
1. **Lock (`new_invoice` with `payment_hash`)**: Client locks CKB or cWBTC in a **Fiber Hold Invoice** (`<$0.0001` channel fee). The 32-byte `payment_preimage` is never exposed to the client or creator prematurely.
2. **Watermarked Preview**: Creator uploads the deliverable; the client inspects a watermarked preview inside the Vault.
3. **Atomic Release (`settle_invoice` with `payment_preimage`)**: Clicking **Approve & Reveal Preimage** verifies `SHA256(preimage) === payment_hash`, settles the Fiber channel in `<200ms`, and unlocks the clean original file.
4. **Zero-Loss Refund (`cancel_invoice`)**: If delivery fails, cancelling the Hold Invoice returns 100% of locked funds without revealing the preimage.

## Transparent Disclosure: Real vs. Hosted Sandbox
- **Real in Hosted Demo**: Real 32-byte SHA-256 HTLC generation & verification, server-side preimage secrecy gate, PostgreSQL persistence (`bs_deals` + `bs_events`), interactive `/proof` verifier, and a complete Fiber v0.10.1 JSON-RPC 2.0 client (`new_invoice`, `settle_invoice`, `cancel_invoice`).
- **Live Fiber Node Mode (`FIBER_RPC_URL`)**: Set `FIBER_RPC_URL=http://127.0.0.1:8227` against a local `fnn` v0.10.1 node connected to `fiber-testnet-public-bottle` / `bracer` to switch seamlessly from Hosted HTLC Sandbox to Live Fiber RPC.

## Run Locally & Test
```bash
npm install
npm test
```
