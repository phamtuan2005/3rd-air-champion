import express, { Request } from "express";
import mongoose from "mongoose";
import Host from "../model/hostSchema";
import Room from "../model/roomSchema";
import { requireManager } from "../middleware/requireManager";
import { blockCalendar, blockFeedAddresses, markRefreshed, takenNights } from "../util/airbnbBlockFeed";

// The calendars AirBnB imports to block the nights taken outside it
// (util/airbnbBlockFeed). Public, because AirBnB fetches them with no login:
// the long secret in the address is the proof, as the phone's key is for
// /reminder-phone. A wrong one gets a plain 404, saying nothing.
export const publicRouter = express.Router();

publicRouter.get("/:token/:file", async (req: Request, res: any) => {
  const roomId = String(req.params.file).replace(/\.ics$/i, "");
  const token = String(req.params.token);
  if (!/^[a-f0-9]{48}$/.test(token) || !mongoose.isValidObjectId(roomId)) return res.status(404).send("Not found");
  try {
    const host: any = await Host.findOne({ calendarExportToken: token }).select("_id calendar airbnbGuestId").lean();
    const room = host && (await Room.exists({ _id: roomId, host: host._id }));
    if (!host || !room) return res.status(404).send("Not found");
    const body = blockCalendar(roomId, await takenNights(host, roomId));
    // Never a stale copy: CloudFront or AirBnB holding yesterday's would
    // leave a new booking open on AirBnB.
    res.set("Cache-Control", "no-store");
    res.type("text/calendar; charset=utf-8").status(200).send(body);
  } catch (error: any) {
    console.error("calendar export:", error?.message ?? error);
    res.status(500).send("Try again later");
  }
});

// The addresses, for TiMag's Block AirBnB window. The host's only.
export const hostRouter = express.Router();
hostRouter.use(requireManager as any);
hostRouter.get("/", async (req: Request, res: any) => {
  try {
    res.status(200).json({ rooms: await blockFeedAddresses((req as any).user.hostId) });
  } catch (error: any) {
    console.error("calendar export host:", error?.message ?? error);
    res.status(500).json({ error: "That did not work. Try again in a moment." });
  }
});

// The tick: "Refreshed on AirBnB" for one room.
hostRouter.post("/:room/refreshed", async (req: Request, res: any) => {
  try {
    if (!mongoose.isValidObjectId(req.params.room)) return res.status(400).json({ error: "Which room?" });
    if (!(await markRefreshed((req as any).user.hostId, req.params.room))) return res.status(404).json({ error: "Which room?" });
    res.status(200).json({ ok: true });
  } catch (error: any) {
    console.error("calendar export refreshed:", error?.message ?? error);
    res.status(500).json({ error: "That did not work. Try again in a moment." });
  }
});
