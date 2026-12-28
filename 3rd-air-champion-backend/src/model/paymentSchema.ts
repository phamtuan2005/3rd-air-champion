import mongoose from "mongoose";

// A payment a guest sent, as the bank or Venmo told the host's phone by text
// (host, 2026-12-20: "using MacroDroid reading the text message from the bank
// to me about the amount and name"). No bank login, no payment service: the
// phone passes the text on (route/reminderPhoneRoute, /payment).
//
// status:
//   new        waiting for the host
//   part       the host said whose it is, but it does not cover a stay yet; it
//              is added to that guest's next payment
//   confirming claimed by a tap that is still being carried out
//   confirmed  stays marked paid
//   dismissed  not a guest's payment
const paymentSchema = new mongoose.Schema(
  {
    host: { type: mongoose.Schema.ObjectId, ref: "Host", required: true },
    // One text, one row, however often the phone sends it (util/paymentText).
    dedupeKey: { type: String, required: true },
    // Where the bank said it: its text message, its app, or both (host,
    // 2026-12-24: "Yes, both"). The two are one payment, and this is how the
    // second is known for what it is (util/payments, recordPayment).
    heard: {
      type: [{ _id: false, from: { type: String, enum: ["text", "app"] }, key: String, at: Date }],
      default: [],
    },
    // In the bank's own words, not just any text (util/paymentText, fromBank).
    fromBank: { type: Boolean, default: false },
    // In Venmo's exact words (util/paymentText, fromVenmo). Missing on payments
    // from before 2026-12-27's change, which is what keeps those waiting.
    fromVenmo: { type: Boolean, default: false },
    // deposit: a direct deposit, such as AirBnB's payout. Never a guest's.
    kind: { type: String, enum: ["guest", "deposit"], default: "guest" },
    text: { type: String, default: "" },
    payer: { type: String, default: "" },
    amount: { type: Number, required: true, min: 0 },
    note: { type: String, default: "" },
    status: { type: String, enum: ["new", "part", "confirming", "confirmed", "dismissed"], default: "new" },
    guest: { type: mongoose.Schema.ObjectId, ref: "Guest", default: null },
    confirmedAt: { type: Date, default: null },
    // The final confirmation for the guest. Written when the host confirms and
    // claimed as the phone is handed it, so it goes out once.
    message: { type: String, default: "" },
    phone: { type: String, default: "" },
    textedAt: { type: Date, default: null },
    // The host tapped "Payment received" on a request, with no bank text to go
    // by (util/openRequests). A bank text for the same money may still arrive
    // later; this is how it is known for what it is (paymentMatch, markedFor).
    byHand: { type: Boolean, default: false },
    // Why it could not confirm itself although it matched, such as a night
    // that is taken, or that it only pretends to be Venmo's; in words for the
    // host (util/settlePayment).
    waits: { type: String, default: "" },
  },
  { timestamps: true },
);
paymentSchema.index({ host: 1, dedupeKey: 1 }, { unique: true });
paymentSchema.index({ host: 1, status: 1, createdAt: -1 });

export default mongoose.model("Payment", paymentSchema);
