import express, { Request } from "express";
import Staff from "../model/staffSchema";
import WorkEntry from "../model/workEntrySchema";
import Cleaner from "../model/cleanerSchema";
import CleaningAssignment from "../model/cleaningAssignmentSchema";
import CleaningExtra from "../model/cleaningExtraSchema";
import { arrivingNeeds } from "../util/arrivingGuests";
import { loadArrivals } from "../util/arrivalsLookup";
import { rateOn } from "../util/cleanerPay";

// All routes here are mounted behind the JWT middleware in server.ts.
// REST rather than GraphQL, matching /cleaner and /misc.
const router = express.Router();

const serialize = (s: any) => ({
  id: s._id,
  name: s.name,
  title: s.title ?? "",
  phone: s.phone ?? "",
  email: s.email ?? "",
  character: s.character ?? "",
  hiredOn: s.hiredOn,
  endedOn: s.endedOn ?? "",
  payType: s.payType ?? "hourly",
  payRate: s.payRate ?? 0,
  rateHistory: (s.rateHistory ?? []).map((r: any) => ({
    rate: r.rate,
    effectiveFrom: r.effectiveFrom,
  })),
  reviews: (s.reviews ?? []).map((r: any) => ({
    id: r._id,
    date: r.date,
    rating: r.rating,
    note: r.note ?? "",
  })),
  accessCode: s.accessCode ?? "",
  paidAmount: s.paidAmount ?? 0,
  payments: (s.payments ?? []).map((p: any) => ({
    id: p._id,
    amount: p.amount,
    paidOn: p.paidOn,
    note: p.note ?? "",
    tip: !!p.tip,
  })),
  note: s.note ?? "",
});

router.get("/list", async (req: Request, res: any) => {
  const { hostId } = req.query;
  if (!hostId) return res.status(400).json({ error: "hostId is required" });
  try {
    const items = await Staff.find({ host: hostId }).sort({ hiredOn: -1 });
    res.status(200).json(items.map(serialize));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/create", async (req: Request, res: any) => {
  const { host, name, title, phone, email, character, hiredOn, payType, payRate, note } =
    req.body;
  if (!host || !name || !hiredOn)
    return res.status(400).json({ error: "host, name and hiredOn are required" });
  try {
    const item = await Staff.create({
      host,
      name,
      title: title ?? "",
      phone: phone ?? "",
      email: email ?? "",
      character: character ?? "",
      hiredOn,
      payType: payType === "biweekly" ? "biweekly" : "hourly",
      payRate: payRate ?? 0,
      note: note ?? "",
    });
    res.status(200).json(serialize(item));
  } catch (error: any) {
    // The host+name unique index — a clearer message than the raw driver text.
    if (error?.code === 11000)
      return res.status(400).json({ error: "Someone with that name is already on the team" });
    res.status(500).json({ error: error.message });
  }
});

router.patch("/update", async (req: Request, res: any) => {
  const {
    id,
    name,
    title,
    phone,
    email,
    character,
    hiredOn,
    endedOn,
    payType,
    payRate,
    rateHistory,
    accessCode,
    note,
  } = req.body;
  if (!id) return res.status(400).json({ error: "id is required" });
  try {
    const update: Record<string, unknown> = {};
    if (name !== undefined) update.name = name;
    if (title !== undefined) update.title = title;
    if (phone !== undefined) update.phone = phone;
    if (email !== undefined) update.email = email;
    if (character !== undefined) update.character = character;
    if (hiredOn !== undefined) update.hiredOn = hiredOn;
    if (endedOn !== undefined) update.endedOn = endedOn;
    if (accessCode !== undefined) update.accessCode = accessCode;
    if (payType !== undefined) update.payType = payType === "biweekly" ? "biweekly" : "hourly";
    if (payRate !== undefined) update.payRate = payRate;
    if (rateHistory !== undefined) update.rateHistory = rateHistory;
    if (note !== undefined) update.note = note;
    const item = await Staff.findByIdAndUpdate(id, update, {
      new: true,
      runValidators: true,
    });
    if (!item) return res.status(404).json({ error: "Staff member not found" });
    res.status(200).json(serialize(item));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Performance is appended, never replaced — a review is a dated observation and
// overwriting the last one loses the history that makes it worth anything.
router.post("/review", async (req: Request, res: any) => {
  const { id, date, rating, note } = req.body;
  if (!id || !date || rating == null)
    return res.status(400).json({ error: "id, date and rating are required" });
  try {
    const item = await Staff.findByIdAndUpdate(
      id,
      { $push: { reviews: { date, rating, note: note ?? "" } } },
      { new: true, runValidators: true }
    );
    if (!item) return res.status(404).json({ error: "Staff member not found" });
    res.status(200).json(serialize(item));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.delete("/review", async (req: Request, res: any) => {
  const { id, reviewId } = req.body;
  if (!id || !reviewId) return res.status(400).json({ error: "id and reviewId are required" });
  try {
    const item = await Staff.findByIdAndUpdate(
      id,
      { $pull: { reviews: { _id: reviewId } } },
      { new: true }
    );
    if (!item) return res.status(404).json({ error: "Staff member not found" });
    res.status(200).json(serialize(item));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// A payment both appends to the log and moves the running total, in one write,
// so the two can never disagree — the lesson already learned on Cleaner.
router.post("/pay", async (req: Request, res: any) => {
  const { id, amount, paidOn, note, tip } = req.body;
  if (!id || amount == null || !paidOn)
    return res.status(400).json({ error: "id, amount and paidOn are required" });
  try {
    const item = await Staff.findByIdAndUpdate(
      id,
      {
        $push: { payments: { amount, paidOn, note: note ?? "", tip: !!tip } },
        $inc: { paidAmount: amount },
      },
      { new: true, runValidators: true }
    );
    if (!item) return res.status(404).json({ error: "Staff member not found" });
    res.status(200).json(serialize(item));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ── Work entries, host side ────────────────────────────────────────────────
//
// Hours arrive from TiWork as claims. Nothing here is computed from them until
// the host approves, so this is the gate between what someone typed and what
// the business owes.
router.get("/hours", async (req: Request, res: any) => {
  const { hostId, status } = req.query;
  if (!hostId) return res.status(400).json({ error: "hostId is required" });
  try {
    const filter: Record<string, unknown> = { host: hostId };
    if (status) filter.status = status;
    const entries = await WorkEntry.find(filter)
      .populate("staff", "name title")
      .populate("cleaner", "name")
      .sort({ date: -1 });

    // What a cleaner's day actually consisted of: which rooms, and who was
    // arriving into each. The claim itself records only a date and a total, so
    // reviewing one meant opening the Clean panel to remember what was being
    // paid for. Same rooms and the same headcounts TiWork shows the cleaner, so
    // the two of them are looking at one day rather than two accounts of it.
    const cleanerDays = entries
      .filter((e: any) => e.cleaner)
      .map((e: any) => ({ cleaner: String(e.cleaner?._id ?? e.cleaner), date: e.date }));

    const assignments = cleanerDays.length
      ? await CleaningAssignment.find({
          host: hostId,
          cleaner: { $in: cleanerDays.map((d) => d.cleaner) },
          date: { $in: [...new Set(cleanerDays.map((d) => d.date))] },
        }).populate("room", "name color")
      : [];

    const cleanings = assignments
      .filter((a: any) => a.room?._id)
      .map((a: any) => ({ date: a.date, roomId: String(a.room._id) }));
    const needs = arrivingNeeds(await loadArrivals(hostId, cleanings), cleanings);

    // Keyed by cleaner AND date: two cleaners can work the same morning, and one
    // cleaner's rooms are not the other's.
    const roomsByDay = new Map<
      string,
      { name: string; color: string; guests: number | null; sofaBed: boolean; earlyCheckin: boolean; earlyCheckinAt: string; specialRequest: string }[]
    >();
    for (const a of assignments as any[]) {
      if (!a.room?._id) continue;
      const key = `${String(a.cleaner)}|${a.date}`;
      const list = roomsByDay.get(key) ?? [];
      const need = needs.get(`${a.date}|${String(a.room._id)}`);
      list.push({
        name: a.room.name ?? "",
        color: a.room.color ?? "",
        // null, not 0 — "nothing booked yet" is not "nobody is coming".
        guests: need?.guests ?? null,
        sofaBed: !!need?.sofaBed,
        earlyCheckin: !!need?.earlyCheckin,
        earlyCheckinAt: need?.earlyCheckinAt ?? "",
        specialRequest: need?.specialRequest ?? "",
      });
      roomsByDay.set(key, list);
    }

    // The extra jobs on each cleaner's day — windows, baseboards, "Clean
    // floor" — which the hours were also for. They showed in the Clean panel
    // and in TiWork but not here, so the host approving Henry's 2h 20m saw three
    // rooms and not the floor he was paid to clean too (host, 2026-10-08).
    const extras: any[] = cleanerDays.length
      ? await CleaningExtra.find({
          host: hostId,
          cleaner: { $in: cleanerDays.map((d) => d.cleaner) },
          date: { $in: [...new Set(cleanerDays.map((d) => d.date))] },
        }).lean()
      : [];
    const extrasByDay = new Map<string, { name: string; note: string }[]>();
    for (const x of extras) {
      const key = `${String(x.cleaner)}|${x.date}`;
      extrasByDay.set(key, [...(extrasByDay.get(key) ?? []), { name: String(x.name ?? ""), note: String(x.note ?? "") }]);
    }

    res.status(200).json(
      entries.map((e: any) => ({
        id: e._id,
        // One queue, both kinds of worker. The host reviews hours; which record
        // they are paid from is not something this screen should make them think
        // about.
        kind: e.cleaner ? "cleaner" : "staff",
        staffId: String(e.cleaner?._id ?? e.cleaner ?? e.staff?._id ?? e.staff ?? ""),
        staffName: e.cleaner?.name ?? e.staff?.name ?? "",
        staffTitle: e.cleaner ? "Cleaner" : (e.staff?.title ?? ""),
        // Rooms the cleaner named for a day nothing was scheduled; empty when
        // assignments already say which rooms the visit covered.
        roomName: (e.rooms ?? []).join(", "),
        // The scheduled rooms for a cleaner's day, each with the headcount
        // arriving into it. Empty for office staff, whose hours are not against
        // rooms at all.
        rooms: e.cleaner
          ? (roomsByDay.get(`${String(e.cleaner?._id ?? e.cleaner)}|${e.date}`) ?? [])
          : [],
        extras: e.cleaner ? (extrasByDay.get(`${String(e.cleaner?._id ?? e.cleaner)}|${e.date}`) ?? []) : [],
        date: e.date,
        hours: e.hours,
        report: e.report ?? "",
        status: e.status,
        approvedRate: e.approvedRate ?? 0,
        approvedOn: e.approvedOn ?? "",
        hostNote: e.hostNote ?? "",
      })),
    );
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.patch("/hours/review", async (req: Request, res: any) => {
  const { id, status, hostNote, reviewedOn } = req.body;
  if (!id || !["approved", "rejected", "submitted"].includes(status))
    return res.status(400).json({ error: "id and a valid status are required" });
  try {
    const entry: any = await WorkEntry.findById(id);
    if (!entry) return res.status(404).json({ error: "Entry not found" });

    if (status === "approved") {
      // Freeze the rate in force ON THE DAY WORKED, not today's. A raise must
      // never re-price work already done — the same rule the Clean panel follows
      // — and approving late must not pay yesterday at tomorrow's rate.
      const worker: any = entry.cleaner
        ? await Cleaner.findById(entry.cleaner)
        : await Staff.findById(entry.staff);
      const history = [...(worker?.rateHistory ?? [])]
        .filter((r: any) => r.effectiveFrom <= entry.date)
        .sort((a: any, b: any) => a.effectiveFrom.localeCompare(b.effectiveFrom));
      entry.approvedRate =
        history.length > 0 ? history[history.length - 1].rate : (worker?.payRate ?? 0);
      entry.approvedOn = reviewedOn ?? "";

      // A cleaner's approved hours belong ON THE ASSIGNMENTS, in the shape the
      // rest of the app already reads: the whole day's total on that day's FIRST
      // room and 0 on the rest, so summing a cleaner-day gives the total. That is
      // exactly what the Clean panel writes, and the pay summary, the hours
      // report and the profit figures all sum assignments to get there. Writing
      // the total onto every room instead would multiply the day's pay by the
      // number of rooms cleaned.
      if (entry.cleaner) {
        const days = await CleaningAssignment.find({
          cleaner: entry.cleaner,
          date: entry.date,
        }).sort({ _id: 1 });
        for (let i = 0; i < days.length; i++) {
          await CleaningAssignment.findByIdAndUpdate(days[i]._id, {
            hours: i === 0 ? entry.hours : 0,
          });
        }
      }
    } else {
      entry.approvedRate = 0;
      entry.approvedOn = "";
      // Declining clears the whole day, so a rejected claim does not keep
      // quietly earning in the Clean panel.
      if (entry.cleaner) {
        await CleaningAssignment.updateMany(
          { cleaner: entry.cleaner, date: entry.date },
          { hours: null },
        );
      }
    }
    entry.status = status;
    if (hostNote !== undefined) entry.hostNote = hostNote;
    await entry.save();
    res.status(200).json({ ok: true, id: entry._id, status: entry.status });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// The host corrects an entry: the day, the hours, or what was written.
//
// A staff member can edit their own entry in TiWork only while it is still
// waiting; once reviewed it locks for them, because an approved figure has
// been counted. That left a wrong date that had been approved fixable by
// nobody — the worker locked out, the host never given a way in. Anh-Tuan
// asked for the chance to correct it in TiMag (2026-10-01).
//
// The host is the one who approves, so the host may change an entry in any
// status. What must not happen is the correction leaving pay inconsistent:
//
//  - An APPROVED entry is re-priced at the rate in force on the corrected
//    day. The rate is frozen at approval for the day worked; move the day and
//    the frozen rate has to move with it, or a day shifted across a raise is
//    paid at the wrong side of it.
//  - A CLEANER's approved hours live on that day's assignments (the total on
//    the first room, 0 on the rest), which is what pay and profit read. So a
//    corrected cleaner entry rewrites them, and clears the day it left.
//  - A cleaner can only be moved onto a day they were scheduled, the same
//    rule their own claim obeys, and never onto a day they already claimed.
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
router.patch("/hours/edit", async (req: Request, res: any) => {
  const { id, date, hours, report } = req.body;
  if (!id) return res.status(400).json({ error: "id is required" });
  if (date !== undefined && !DAY_KEY.test(String(date)))
    return res.status(400).json({ error: "The day must be a yyyy-MM-dd date." });
  try {
    const entry: any = await WorkEntry.findById(id);
    if (!entry) return res.status(404).json({ error: "Entry not found" });

    const oldDate: string = entry.date;
    const newDate: string = date ?? oldDate;
    const moved = newDate !== oldDate;
    const worker: any = entry.cleaner
      ? await Cleaner.findById(entry.cleaner)
      : await Staff.findById(entry.staff);

    if (entry.staff && worker?.hiredOn && newDate < worker.hiredOn)
      return res.status(400).json({ error: "That day is before their start date." });

    let newDayRooms: any[] = [];
    if (entry.cleaner) {
      newDayRooms = await CleaningAssignment.find({
        host: entry.host,
        cleaner: entry.cleaner,
        date: newDate,
      }).sort({ _id: 1 });
      if (moved) {
        if (newDayRooms.length === 0)
          return res.status(400).json({
            error: "They weren't scheduled that day — add it in Clean first.",
          });
        const taken = await WorkEntry.exists({
          cleaner: entry.cleaner,
          date: newDate,
          _id: { $ne: entry._id },
        });
        if (taken)
          return res.status(400).json({ error: "They already have an entry for that day." });
      }
    }

    entry.date = newDate;
    if (hours !== undefined) entry.hours = hours;
    if (report !== undefined) entry.report = report;
    // Validated BEFORE anything else is written: a bad figure (zero hours,
    // more than a day) must not leave the assignments changed and the entry
    // not.
    await entry.validate();

    if (entry.status === "approved") {
      entry.approvedRate = rateOn(worker, newDate);
      if (entry.cleaner) {
        if (moved)
          await CleaningAssignment.updateMany(
            { cleaner: entry.cleaner, date: oldDate },
            { hours: null },
          );
        for (let i = 0; i < newDayRooms.length; i++) {
          await CleaningAssignment.findByIdAndUpdate(newDayRooms[i]._id, {
            hours: i === 0 ? entry.hours : 0,
          });
        }
      }
    }

    await entry.save();
    res.status(200).json({
      ok: true,
      id: entry._id,
      date: entry.date,
      hours: entry.hours,
      report: entry.report,
      status: entry.status,
      approvedRate: entry.approvedRate,
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.delete("/:id", async (req: Request, res: any) => {
  const { id } = req.params;
  try {
    await Staff.findOneAndDelete({ _id: id });
    res.status(200).json({ ok: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
