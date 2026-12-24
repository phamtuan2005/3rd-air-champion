import mongoose from "mongoose";

// A text the host asked TiMag to send a guest from the house phone, that has
// no row of its own to wait on: so far, the payment reminder tapped on a
// request's card in the To Do (host, 2026-12-24). The phone takes it with the
// confirmations (route/reminderPhoneRoute), claimed as it is handed out, so
// it goes once. Gone after 30 days: it holds a guest's number.
const outgoingTextSchema = new mongoose.Schema(
  {
    host: { type: mongoose.Schema.ObjectId, ref: "Host", required: true },
    phone: { type: String, required: true },
    message: { type: String, required: true },
    textedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
outgoingTextSchema.index({ host: 1, textedAt: 1, createdAt: 1 });
outgoingTextSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

export default mongoose.model("OutgoingText", outgoingTextSchema);
