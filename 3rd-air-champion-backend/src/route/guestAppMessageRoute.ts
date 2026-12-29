import express, { Request } from "express";
import mongoose from "mongoose";
import Host from "../model/hostSchema";
import { requireManager } from "../middleware/requireManager";
import { appMessageForRequest } from "../util/autoBookTexts";

// The welcome and confirmation an auto-booked guest was texted, for the host
// to send again in the chat app the guest named on TiBook's form — WhatsApp,
// Zalo, WeChat or Messenger (host, 2026-12-19: a text to a guest abroad is a
// "big problem"). The host's phone still texts; this is the second road.
//
// Behind the JWT gate AND requireManager: the message carries the guest's
// name, stays and price. The host is taken from the token, never the request,
// so one house can never read another's.
const router = express.Router();
router.use(requireManager as any);

router.get("/:requestId", async (req: Request, res: any) => {
  const { requestId } = req.params;
  if (!mongoose.isValidObjectId(requestId)) return res.status(400).json({ error: "Unknown request" });
  try {
    const host: any = await Host.findById((req as any).user.hostId)
      .select("_id name cancellationFullRefundDays cancellationHalfRefundDays phone venmoUsername venmoQr")
      .lean();
    if (!host) return res.status(401).json({ error: "Unknown host" });
    const message = await appMessageForRequest(host, requestId, new Date());
    res.status(200).json({ message });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
