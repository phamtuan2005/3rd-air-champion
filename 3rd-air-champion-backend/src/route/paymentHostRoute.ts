import express, { Request } from "express";
import mongoose from "mongoose";
import Host from "../model/hostSchema";
import Payment from "../model/paymentSchema";
import { requireManager } from "../middleware/requireManager";
import { markedFor, readPayment } from "../util/paymentMatch";
import { loadOpenRequests, markRequestPaid, sendPaymentReminder } from "../util/openRequests";
import { PaymentError, confirmPayment, loadHeldGuests, rememberPayer, withAsked } from "../util/payments";
import { CLEAR_NOW, NOT_THE_BANK, judge, loadBooks } from "../util/settlePayment";

// TiMag's list of payments received (To Do → Payments). Behind the JWT gate
// and requireManager: TiBook signs in too, and this is who paid what.

const router = express.Router();
router.use(requireManager as any);

const safe =
  (fn: (req: Request, res: any, host: any) => Promise<unknown>) =>
  async (req: Request, res: any) => {
    try {
      if (req.params.id && !mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: "Unknown payment" });
      const host: any = await Host.findById((req as any).user.hostId).select("_id name calendar").lean();
      if (!host) return res.status(404).json({ error: "Host not found" });
      await fn(req, res, host);
    } catch (err: any) {
      if (err instanceof PaymentError) return res.status(409).json({ error: err.message });
      console.error("payment route:", err?.message ?? err);
      if (!res.headersSent) res.status(500).json({ error: "That did not work. Try again in a moment." });
    }
  };

router.get("/", safe(async (_req, res, host) => {
  const waiting = await Payment.find({ host: host._id, status: "new" }).sort({ createdAt: -1 }).limit(50).lean();
  // The rest is read only when there is a payment to explain: TiMag asks for
  // this list every time it comes to the front.
  const books = waiting.length > 0 ? await loadBooks(host, new Date()) : null;
  const guests = books?.guests ?? (await loadHeldGuests(host));
  const { payers, marked, asked, paid } = books ?? { payers: new Map<string, string>(), marked: [], asked: [], paid: [] };
  const read = (waiting as any[]).map((p) => {
    // A direct deposit is no guest's, however well the amount fits somebody.
    if (p.kind === "deposit") return { suggestion: null, known: [] };
    // Money the host already marked received: named, and offered to no stay.
    const by = markedFor(p, marked, payers);
    return by ? { suggestion: null, known: [], marked: by.name } : readPayment(p, guests, payers, asked, paid);
  });
  const shown = withAsked(guests, asked, new Set(read.flatMap((r) => r.suggestion?.stayIds ?? [])));
  res.status(200).json({
    payments: (waiting as any[]).map((p, i) => ({
      id: String(p._id),
      ...(p.kind === "deposit" ? { deposit: true } : {}),
      payer: p.payer,
      amount: p.amount,
      note: p.note,
      // Only when it could not be read: the host needs the words then.
      text: p.payer ? "" : p.text,
      receivedAt: p.createdAt,
      // Why it did not confirm itself (host, 2026-12-27).
      waits: p.kind === "deposit" || !books ? "" : !p.fromBank ? NOT_THE_BANK : judge(p, books).waits || p.waits || CLEAR_NOW,
      // suggestion, and known: their stays that are not on hold.
      ...read[i],
    })),
    guests: shown.map(({ phone, ...g }) => ({ ...g, hasPhone: !!phone })),
  });
}));

// To Do → Requests: who still waits for an answer, and who has not paid yet.
router.get("/requests", safe(async (_req, res, host) => {
  res.status(200).json({ requests: await loadOpenRequests(host) });
}));

// "Payment received" on one of those: books it if nobody had, marks every stay
// in it paid and texts the guest. One tap (host, 2026-12-24).
router.post("/requests/paid", safe(async (req, res, host) => {
  const { id, total, sender } = req.body ?? {};
  if (typeof id !== "string" || typeof total !== "number") return res.status(400).json({ error: "Which request?" });
  res.status(200).json(await markRequestPaid(host, { id, total, sender: typeof sender === "string" ? sender.slice(0, 60) : undefined }));
}));

// "Text reminder" on a card waiting for money: the house phone texts the
// guest their rooms, total and the day they promised (host, 2026-12-24).
router.post("/requests/remind", safe(async (req, res, host) => {
  const { id, sender } = req.body ?? {};
  if (typeof id !== "string") return res.status(400).json({ error: "Which request?" });
  res.status(200).json(await sendPaymentReminder(host, { id, sender: typeof sender === "string" ? sender.slice(0, 60) : undefined }));
}));

router.post("/:id/confirm", safe(async (req, res, host) => {
  const { guestId, stayIds, textGuest, sender } = req.body ?? {};
  if (typeof guestId !== "string" || !Array.isArray(stayIds) || stayIds.length === 0 || !stayIds.every((s) => typeof s === "string"))
    return res.status(400).json({ error: "Pick the guest and at least one stay." });
  res.status(200).json(
    await confirmPayment(host, req.params.id, {
      guestId,
      stayIds,
      textGuest: textGuest !== false,
      sender: typeof sender === "string" ? sender.slice(0, 60) : undefined,
    }),
  );
}));

// Theirs, but not enough yet: kept and added to their next payment.
router.post("/:id/part", safe(async (req, res, host) => {
  const guestId = String(req.body?.guestId ?? "");
  if (!(await loadHeldGuests(host)).some((g) => g.id === guestId)) throw new PaymentError("That guest has nothing on hold any more.");
  const p: any = await Payment.findOneAndUpdate(
    { _id: req.params.id, host: host._id, status: "new", kind: { $ne: "deposit" } },
    { $set: { status: "part", guest: guestId } },
    { new: true },
  );
  if (!p) throw new PaymentError("This payment was already handled.");
  await rememberPayer(host._id, p.payer, guestId);
  res.status(200).json({ ok: true });
}));

router.post("/:id/dismiss", safe(async (req, res, host) => {
  const p = await Payment.findOneAndUpdate({ _id: req.params.id, host: host._id, status: "new" }, { $set: { status: "dismissed" } });
  if (!p) throw new PaymentError("This payment was already handled.");
  res.status(200).json({ ok: true });
}));

export default router;
