import { formatBech32LikeInvoice, sha256Hex } from "./fiber.mjs";

const PREIMAGE_1 = "0x9f4c2b8a71e04d55c3a8b6f190e27d44a1c9f0823b7e6d1504a2c8e1f3b7d901";
const PREIMAGE_2 = "0x3e8a1d7c45f290b6a2c4e8f019d3b5a7c1e9f2048b6d3a5c7e1f9024b6d8a012";
const PREIMAGE_3 = "0x7b2e9f4a10c6d8e3b5a7c9f124d6e8a0b2c4f6e810a2c4e6b8d0f2a4c6e8b023";

const HASH_1 = sha256Hex(PREIMAGE_1);
const HASH_2 = sha256Hex(PREIMAGE_2);
const HASH_3 = sha256Hex(PREIMAGE_3);

export const SEED_DEALS = [
  {
    id: "deal-jkt-01",
    title: "Ramadan Flash-Sale Product Banner Pack (3x HD)",
    corridor: "Jakarta (ID) → Singapore (SG)",
    clientName: "Nadia Kusuma (TokoLoka)",
    creatorName: "Raka Pratama (Design)",
    asset: "CKB",
    amountUnits: 1800,
    usdEstimate: 18.0,
    status: "DELIVERED",
    paymentHash: HASH_1,
    paymentPreimage: PREIMAGE_1,
    preimageRevealed: false,
    invoiceAddress: formatBech32LikeInvoice(1800, HASH_1),
    channelId: "0x8a41f0c92e77b3d1...bottle01",
    deliveryTitle: "TokoLoka_Ramadan_Pack_v2_HD.svg",
    deliveryNotes: "Delivered 3 responsive social-commerce banners. Encrypted with HKDF-SHA256(payment_preimage) until approval.",
    deliveryPalette: "#10b981,#064e3b",
    isDemoSeed: true,
    fiberMode: "hosted-htlc-sandbox",
    settlementMs: null,
  },
  {
    id: "deal-los-02",
    title: "Mobile Checkout Micro-Icon Set (12 SVG Assets)",
    corridor: "Lagos (NG) → London (UK)",
    clientName: "Tunde Adeyemi (PayKiosk)",
    creatorName: "Chidi Okafor (Icons)",
    asset: "CKB",
    amountUnits: 3500,
    usdEstimate: 35.0,
    status: "FUNDS_HELD",
    paymentHash: HASH_2,
    paymentPreimage: PREIMAGE_2,
    preimageRevealed: false,
    invoiceAddress: formatBech32LikeInvoice(3500, HASH_2),
    channelId: "0x4c19e2a85f10d8a4...bracer02",
    deliveryTitle: "",
    deliveryNotes: "",
    deliveryPalette: "#38bdf8,#0c4a6e",
    isDemoSeed: true,
    fiberMode: "hosted-htlc-sandbox",
    settlementMs: null,
  },
  {
    id: "deal-bku-03",
    title: "Solidity Gas-Optimization Diff & Audit Note",
    corridor: "Baku (AZ) → Berlin (DE)",
    clientName: "Lukas Weber (DeFi Labs)",
    creatorName: "Rahman H. (@TestedByAura)",
    asset: "CKB",
    amountUnits: 5000,
    usdEstimate: 50.0,
    status: "SETTLED",
    paymentHash: HASH_3,
    paymentPreimage: PREIMAGE_3,
    preimageRevealed: true,
    invoiceAddress: formatBech32LikeInvoice(5000, HASH_3),
    channelId: "0x7f30b8d14a92c6e5...bottle03",
    deliveryTitle: "VaultRouter_GasDiff_Final.svg",
    deliveryNotes: "Cut calldata overhead by 24% and eliminated redundant SLOAD inside settlement loop. Settled and decrypted via preimage reveal.",
    deliveryPalette: "#f59e0b,#451a03",
    isDemoSeed: true,
    fiberMode: "hosted-htlc-sandbox",
    settlementMs: 18,
  },
];
