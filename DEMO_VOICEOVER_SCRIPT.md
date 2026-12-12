# BondStream — 90-Second Demo Voiceover Script (ElevenLabs)

**Target length:** ~85–90 seconds (~215 words at natural 150 wpm pace)  
**Drop generated MP3 at:** `/Users/rahmanhuseynov/Projects/bondstream-fiber/demo-voice.mp3`

---

> On an eighteen-dollar digital gig between Jakarta and Singapore, Upwork and PayPal take over four dollars in fees and freeze the payout for a week. Direct crypto transfers remove the fee, but leave either the client or the creator exposed to getting ghosted.
>
> Meet **BondStream** — a trustless micro-escrow desk for five-to-one-hundred-dollar digital deliveries, powered by **Nervos Fiber Network Hold Invoices**.
>
> Here is how it works live on `bondstream-fiber.netlify.app`.
>
> When a client locks CKB or cWBTC in a Fiber Hold Invoice, BondStream generates a real thirty-two-byte SHA-256 preimage and payment hash, and withholds the preimage on the server.
>
> When the creator uploads the deliverable, the server encrypts the clean original with **AES-256-GCM** using a key derived from that exact preimage. Zero plaintext ever reaches the browser before settlement — even inspecting DevTools only reveals ciphertext and authentication tags.
>
> Let's spawn a fresh demo deal in one click. The funds are locked, and the file is AES-256-GCM encrypted.
>
> Now watch what happens when the client clicks **Approve and Reveal Preimage**. In under two hundred milliseconds, BondStream verifies `SHA-256(preimage) === payment_hash`, executes `settle_invoice`, decrypts the clean original atomically, and unlocks the download.
>
> On our public `/proof` ledger, judges can verify any preimage live and inspect every JSON-RPC event. And to be completely transparent: our hosted web demo runs in clearly labeled Hosted HTLC Sandbox mode for transport, while our Fiber v0.10.1 JSON-RPC client connects directly to a local `fnn` node — as you can see right here creating and cancelling a live `Fibt` Hold Invoice.
>
> BondStream: sub-cent micro-escrow, atomic delivery, built for Nervos Fiber.
