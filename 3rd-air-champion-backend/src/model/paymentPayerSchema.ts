import mongoose from "mongoose";

// "ROBERT SMITH pays for Bob": who a payer's name belongs to, remembered from
// the host's own confirmation so it is asked once. A spouse paying is the
// usual case.
const paymentPayerSchema = new mongoose.Schema(
  {
    host: { type: mongoose.Schema.ObjectId, ref: "Host", required: true },
    payer: { type: String, required: true }, // normalised, util/paymentMatch payerKey
    guest: { type: mongoose.Schema.ObjectId, ref: "Guest", required: true },
  },
  { timestamps: true },
);
paymentPayerSchema.index({ host: 1, payer: 1 }, { unique: true });

export default mongoose.model("PaymentPayer", paymentPayerSchema);
