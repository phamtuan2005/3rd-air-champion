import express, { Request } from "express";
import mongoose from "mongoose";
import Room from "../model/roomSchema";
import LastMinuteDeal from "../model/lastMinuteDealSchema";
import { requireManager } from "../middleware/requireManager";
import { dealNights, liveDeals, validDealPrice } from "../util/lastMinuteDeal";
import { houseToday } from "../util/houseNights";

// Last-minute prices on empty rooms. Behind the JWT gate.
//
//  POST /list  — any signed-in app, TiBook included: the deals a guest can
//    still take, for TiBook to show on its room cards. A deal is a price the
//    host wants guests to see, so it is no more private than the room's own.
//  PUT  /set, POST /clear — the host and cohosts only (requireManager): TiBook
//    signs in too, and a guest with devtools must not set their own price.
//    The host comes from the token, never the body.

const router = express.Router();

// Tests pin the clock.
let clock = () => new Date();
export const setDealClock = (f: () => Date) => {
  clock = f;
};

router.post("/list", async (req: Request, res: any) => {
  const host = String(req.body?.host ?? "");
  if (!mongoose.isValidObjectId(host)) return res.status(400).json({ error: "Which house?" });
  try {
    return res.status(200).json(await liveDeals(host, clock()));
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

const roomOfHost = async (hostId: string, roomId: unknown) => {
  if (!mongoose.isValidObjectId(roomId)) return null;
  return Room.findOne({ _id: roomId, host: hostId }).select("_id").lean();
};

router.put("/set", requireManager as any, async (req: Request, res: any) => {
  const hostId = (req as any).user.hostId;
  const { roomId, night } = req.body ?? {};
  const price = validDealPrice(req.body?.price);
  if (price == null) return res.status(400).json({ error: "The price has to be whole dollars, at least $1." });
  if (!dealNights(houseToday(clock())).includes(String(night)))
    return res.status(400).json({ error: "A last-minute price can only go on tonight or the next two nights." });
  if (!(await roomOfHost(hostId, roomId))) return res.status(404).json({ error: "That room isn't one of yours." });
  try {
    const deal: any = await LastMinuteDeal.findOneAndUpdate(
      { host: hostId, room: roomId, night },
      { $set: { price } },
      { upsert: true, new: true },
    ).lean();
    return res.status(200).json({ room: String(deal.room), night: deal.night, price: deal.price });
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
});

router.post("/clear", requireManager as any, async (req: Request, res: any) => {
  const hostId = (req as any).user.hostId;
  const { roomId, night } = req.body ?? {};
  if (!mongoose.isValidObjectId(roomId)) return res.status(400).json({ error: "Which room?" });
  await LastMinuteDeal.deleteOne({ host: hostId, room: roomId, night: String(night) });
  return res.status(200).json({ cleared: true });
});

export default router;
