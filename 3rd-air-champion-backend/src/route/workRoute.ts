import express, { Request } from "express";
import Staff from "../model/staffSchema";
import Cleaner from "../model/cleanerSchema";
import CleaningAssignment from "../model/cleaningAssignmentSchema";
import WorkEntry from "../model/workEntrySchema";
import { findAssignments } from "../util/assignmentQuery";
import CleaningExtra from "../model/cleaningExtraSchema";
import CleaningFeedback from "../model/cleaningFeedbackSchema";
import TTReviewEntry from "../model/ttReviewEntrySchema";
import { ROTA_STARTS } from "../util/reviewCleaners";
import { POSITIVE_STARS, praiseFor, reviewsForCleaner } from "../util/cleanerReviews";
import { monthlyPayHistory } from "../util/monthlyPay";
import { computeCleanerPay } from "../util/cleanerPay";
import { arrivingNeeds } from "../util/arrivingGuests";
import { roomOccupancyOdds, roomPartySizeOdds } from "../util/roomLikelihood";
import { loadArrivals, loadRoomHistory } from "../util/arrivalsLookup";
import { loadCleaningDays, shouldListDay, shouldListRoom } from "../util/cleaningDays";
import {
  ARRIVAL_LOOKAHEAD_NIGHTS,
  chooseHeadcount,
  getCleaningEntriesFor,
} from "../shared/generated/util/cleaningTasks";
import { lateCheckoutTime } from "../shared/generated/util/lateCheckout";
import { alertHoursReported } from "../util/pushAlert";
import { houseToday } from "../util/houseNights";

// TiWork — the staff-facing app. Mounted PUBLIC, before the JWT middleware:
// staff have no TiMag login, the same way guests have none for TiBook.
//
// Every route therefore re-checks identifier + accessCode itself. There is no session
// to trust, so identity is proved on each call rather than assumed from a
// staffId in the body — which anyone could otherwise guess or copy.
const router = express.Router();

// Digits only, so "(408) 555-0100" and "4085550100" are the same person.
//
// Deliberately compared on the LAST 9 digits: staff work from anywhere, and the
// same number gets stored as +49 170…, 0049 170… or 0170… depending on who
// typed it. Comparing in full would reject the right person for a country code.
const normalizePhone = (p: string) => {
  const digits = String(p ?? "").replace(/\D/g, "");
  return digits.length > 9 ? digits.slice(-9) : digits;
};

const normalizeEmail = (e: string) => String(e ?? "").trim().toLowerCase();

// One shape for both kinds of worker, so TiWork does not need to know which it
// is talking to except where the screens genuinely differ (a cleaner has a
// schedule; an intern does not).
// The rate in force on a date. payRate is only the BASE — what someone started
// on — and every raise lives in rateHistory. Serializing payRate told a person
// who had been given a raise that they were still on their old rate, which is
// the worst possible field to get wrong on a screen about their own pay.
const rateOnDate = (w: any, dateKey: string): number => {
  const history = [...(w.rateHistory ?? [])]
    .filter((h: any) => h.effectiveFrom <= dateKey)
    .sort((a: any, b: any) => String(a.effectiveFrom).localeCompare(String(b.effectiveFrom)));
  return history.length > 0 ? history[history.length - 1].rate : (w.payRate ?? 0);
};

const serializeWorker = (w: any, kind: "staff" | "cleaner") => ({
  id: w._id,
  kind,
  name: w.name,
  title: kind === "cleaner" ? w.title || "Cleaner" : (w.title ?? ""),
  hiredOn: w.hiredOn ?? "",
  payType: kind === "cleaner" ? "hourly" : (w.payType ?? "hourly"),
  // The rate is theirs to see — it is what they are owed per hour.
  payRate: rateOnDate(w, new Date().toISOString().slice(0, 10)),
  // The face the host picked for them in TiMag. `character` is the short note
  // the illustration is generated from; `photo` is an explicit image where one
  // was set. Sending both means TiWork draws the same person the host sees.
  character: w.character ?? "",
  photo: w.photo ?? "",
  paidAmount: w.paidAmount ?? 0,
  payments: (w.payments ?? [])
    .map((p: any) => ({ amount: p.amount, paidOn: p.paidOn, note: p.note ?? "" }))
    .sort((a: any, b: any) => String(b.paidOn).localeCompare(String(a.paidOn))),
  host: w.host,
});

const serializeEntry = (e: any) => ({
  id: e._id,
  date: e.date,
  hours: e.hours,
  report: e.report ?? "",
  status: e.status ?? "submitted",
  approvedRate: e.approvedRate ?? 0,
  approvedOn: e.approvedOn ?? "",
  hostNote: e.hostNote ?? "",
  rooms: e.rooms ?? [],
});

// Resolve a caller from credentials. Returns null rather than throwing so every
// caller can answer with the SAME message whether the identifier or the code was
// wrong — saying which one is right is giving away half the secret.
//
// The identifier is an EMAIL OR A PHONE, whichever the person actually has. The
// first hire works remotely from Germany: she may have no US number at all, and
// an email is the thing a remote worker reliably owns and types correctly.
const authenticate = async (
  identifier: string,
  code: string,
): Promise<{ doc: any; kind: "staff" | "cleaner" } | null> => {
  const raw = String(identifier ?? "").trim();
  if (!raw || !code) return null;
  const asEmail = normalizeEmail(raw);
  const asPhone = normalizePhone(raw);
  const matches = (w: any, hasEmail: boolean) => {
    if ((w.accessCode ?? "") === "") return false;
    if (raw.includes("@")) return hasEmail && normalizeEmail(w.email) === asEmail;
    return !!asPhone && normalizePhone(w.phone) === asPhone;
  };
  // Narrow by code first: it is the secret, and matching it server-side keeps
  // the candidate set to the handful of people who share that code (normally one).
  const staff = (await Staff.find({ accessCode: code })).find((w: any) => matches(w, true));
  if (staff) return { doc: staff, kind: "staff" };
  // Cleaners carry no email field, so only a phone can identify one.
  const cleaner = (await Cleaner.find({ accessCode: code })).find((w: any) => matches(w, false));
  if (cleaner) return { doc: cleaner, kind: "cleaner" };
  return null;
};

router.post("/signin", async (req: Request, res: any) => {
  const { identifier, code } = req.body;
  try {
    const who = await authenticate(identifier, code);
    if (!who)
      return res.status(401).json({ error: "That email or phone and code don't match." });
    if (who.kind === "staff" && who.doc.endedOn && who.doc.endedOn !== "")
      return res.status(403).json({ error: "This account is no longer active." });
    if (who.kind === "cleaner" && who.doc.paused)
      return res.status(403).json({ error: "You're marked as on leave — check with Anh-Tuan." });
    res.status(200).json(serializeWorker(who.doc, who.kind));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Their own entries, newest first. Credentials travel with the request because
// there is no session — see the note at the top.
router.post("/entries", async (req: Request, res: any) => {
  const { identifier, code } = req.body;
  try {
    const who = await authenticate(identifier, code);
    if (!who) return res.status(401).json({ error: "Not signed in." });
    const entries = await WorkEntry.find(
      who.kind === "staff" ? { staff: who.doc._id } : { cleaner: who.doc._id },
    ).sort({ date: -1 });
    res.status(200).json(entries.map(serializeEntry));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/entry", async (req: Request, res: any) => {
  const { identifier, code, date, hours, report } = req.body;
  if (!date || hours == null)
    return res.status(400).json({ error: "date and hours are required" });
  try {
    const who = await authenticate(identifier, code);
    if (!who) return res.status(401).json({ error: "Not signed in." });
    if (who.kind === "staff" && who.doc.hiredOn && date < who.doc.hiredOn)
      return res.status(400).json({ error: "That day is before your start date." });

    // A cleaner claims a DAY, not a room — several rooms in one visit, paid for
    // the visit. And only a day the system gave them: hours are a claim on the
    // business, so the day they are claimed for has to be one it scheduled.
    // Otherwise a cleaning could be invented that never appeared on any rota.
    if (who.kind === "cleaner") {
      const scheduled = await CleaningAssignment.countDocuments({
        host: who.doc.host,
        cleaner: who.doc._id,
        date,
      });
      if (scheduled === 0)
        return res.status(400).json({
          error: "You weren't scheduled that day — ask Anh-Tuan to add it first.",
        });
    }

    const entry = await WorkEntry.create({
      host: who.doc.host,
      ...(who.kind === "staff" ? { staff: who.doc._id } : { cleaner: who.doc._id }),
      date,
      hours,
      report: report ?? "",
    });
    // Cleaners only: a cleaner's hours are what Cindy watches (2026-12-14).
    // An intern's are the host's to review in their own time.
    if (who.kind === "cleaner") {
      alertHoursReported({
        host: String(who.doc.host),
        entryId: String(entry._id),
        name: who.doc.name,
        hours: Number(hours),
        date,
      });
    }
    res.status(200).json(serializeEntry(entry));
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// Editing is allowed only while still "submitted". Once the host has approved
// it, the figure has been counted — changing it underneath them would silently
// alter what is owed.
router.patch("/entry", async (req: Request, res: any) => {
  const { identifier, code, id, date, hours, report } = req.body;
  if (!id) return res.status(400).json({ error: "id is required" });
  try {
    const who = await authenticate(identifier, code);
    if (!who) return res.status(401).json({ error: "Not signed in." });
    const entry: any = await WorkEntry.findById(id);
    const ownerId = who.kind === "staff" ? entry?.staff : entry?.cleaner;
    if (!entry || String(ownerId) !== String(who.doc._id))
      return res.status(404).json({ error: "Entry not found." });
    if (entry.status !== "submitted")
      return res
        .status(400)
        .json({ error: "This one has already been reviewed and can't be changed." });
    if (date !== undefined) entry.date = date;
    if (hours !== undefined) entry.hours = hours;
    if (report !== undefined) entry.report = report;
    await entry.save();
    res.status(200).json(serializeEntry(entry));
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.delete("/entry", async (req: Request, res: any) => {
  const { identifier, code, id } = req.body;
  if (!id) return res.status(400).json({ error: "id is required" });
  try {
    const who = await authenticate(identifier, code);
    if (!who) return res.status(401).json({ error: "Not signed in." });
    const entry: any = await WorkEntry.findById(id);
    const ownerId = who.kind === "staff" ? entry?.staff : entry?.cleaner;
    if (!entry || String(ownerId) !== String(who.doc._id))
      return res.status(404).json({ error: "Entry not found." });
    if (entry.status !== "submitted")
      return res
        .status(400)
        .json({ error: "This one has already been reviewed and can't be removed." });
    await WorkEntry.findByIdAndDelete(id);
    res.status(200).json({ ok: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// A cleaner's own rota: what is coming, and what they have already done.
//
// Windowed rather than everything: the point of this screen is "what am I doing
// next, and did last week's hours go in" — a year of history would bury both.
router.post("/schedule", async (req: Request, res: any) => {
  const { identifier, code, from, to } = req.body;
  try {
    const who = await authenticate(identifier, code);
    if (!who) return res.status(401).json({ error: "Not signed in." });
    if (who.kind !== "cleaner") return res.status(200).json([]);

    // The SAME query TiMag's calendar and Clean panel run — host-scoped and all.
    // TiWork's own version omitted `host`, so it read across every host document
    // in the database and told Henry he had cleaned a room the calendar had
    // given to Cindy. One implementation now, so the two cannot disagree.
    const assignments = await findAssignments({
      host: who.doc.host,
      cleaner: who.doc._id,
      start: String(from ?? "0000-01-01"),
      end: String(to ?? "9999-12-31"),
    });

    // Grouped into DAYS, the unit a cleaner is paid in. The Clean panel records
    // one total per cleaner-day and spreads it across that day's rooms (whole
    // total on the first, 0 on the rest), so a per-room figure here would be a
    // number the host never entered.
    //
    // Assigned days WITHOUT hours are still sent: they are the only thing a
    // cleaner is allowed to log against, since a claim on the business has to
    // name a day the business scheduled. TiWork keeps them apart from the work
    // that actually happened — Henry was drafted onto the Cozy room for a day he
    // never came, and the fault was calling that draft "done", not sending it.
    // Who is coming into each room afterwards, so the beds and towels are laid
    // out for the right number of people.
    const cleanings = (assignments as any[])
      .filter((a) => a.room?._id)
      .map((a) => ({ date: a.date, roomId: String(a.room._id) }));
    // ARRIVAL_LOOKAHEAD_NIGHTS, not arrivingNeeds' own 30-day default: a guest
    // arriving in a fortnight does not describe tomorrow's clean, and TiMag has
    // looked only 2 nights ahead since the King "(3, sofa)" mix-up.
    // Read once and used for both lookaheads below; withReturning so each
    // arrival says whether its guest has stayed here before (the snacks line).
    const arrivals = await loadArrivals(who.doc.host, cleanings, { withReturning: true });
    const needs = arrivingNeeds(arrivals, cleanings, ARRIVAL_LOOKAHEAD_NIGHTS);
    // A booked arrival days away is the WRONG party when the night in between
    // is going to sell. The room takes a walk-in first, and the cleaner lays
    // out beds for somebody who arrives on Monday.
    //
    // So: a same-day check-in is a fact and wins. Otherwise, if this room
    // usually sells, show what it usually TAKES and say it is an estimate.
    // Below even odds the night probably stays empty and the booked arrival
    // really is next, so it stands.
    //
    // The same rule and the same 60-day window as TiMag's Plan, Week and Clean
    // surfaces. A cleaner and the host looking at one morning must not be shown
    // two different numbers.
    const firstCleaning = cleanings.map((c) => c.date).sort()[0];
    const history = firstCleaning
      ? await loadRoomHistory(who.doc.host, firstCleaning)
      : { nights: [], stays: [] };
    const sellOdds = roomOccupancyOdds(history.nights);
    const partySizes = roomPartySizeOdds(history.stays);
    const sameDayArrival = arrivingNeeds(arrivals, cleanings, 0);

    // WHICH ROOMS ACTUALLY TURN OVER — TiMag's own rule, run here rather than
    // written again (scripts/sync-cleaning-rule.js copies it in).
    //
    // TiMag's Plan tab never counts assignments. It walks the entries this
    // function returns and credits whoever is assigned to each, so an
    // assignment on a room that does not turn over is never counted there.
    // TiWork listed every assignment it found, and showed Henry 4 rooms for a
    // morning TiMag showed 3 — the fourth being a room whose guest was not
    // leaving.
    const dates = [...new Set(cleanings.map((c) => c.date))].sort();
    const dayMap = dates.length
      ? await loadCleaningDays(who.doc.host, dates[0], dates[dates.length - 1])
      : new Map();
    const turnsOver = new Map<string, Set<string>>();
    // Rooms whose guest leaves LATE on the morning of a clean, keyed
    // date|roomId, with the hour if the host wrote one. Only a real checkout:
    // on a "probable" entry the booking is the ARRIVING stay.
    const lateOut = new Map<string, { at: string; minutes: number | null }>();
    // Today at the HOUSE, not on the server's UTC clock — see todayKey in
    // getCleaningEntriesFor for the evening this dropped tomorrow's rooms.
    const entryCtx = { todayKey: houseToday() };
    for (const date of dates) {
      for (const e of getCleaningEntriesFor(dayMap, date, entryCtx) as any[]) {
        if (e.probable || !e.checkoutBooking?.lateCheckout) continue;
        const t = lateCheckoutTime(e.checkoutBooking);
        lateOut.set(`${date}|${e.checkoutBooking.room.id}`, {
          at: t?.label ?? "",
          minutes: t?.minutes ?? null,
        });
      }
    }
    // Rooms that turn over only if tonight sells (TiMag's dashed chip), keyed
    // date|roomId, so TiWork can draw them the same way the Plan does.
    const likely = new Set<string>();
    for (const date of dates) {
      const entries = getCleaningEntriesFor(dayMap, date, entryCtx) as any[];
      turnsOver.set(date, new Set(entries.map((e: any) => e.checkoutBooking.room.id)));
      for (const e of entries) if (e.probable) likely.add(`${date}|${e.checkoutBooking.room.id}`);
    }

    // When the turnover answer is applied, and when it must not be — see
    // shouldListRoom, where the two exceptions are spelled out and tested.
    const stillNeedsCleaning = (a: any) =>
      shouldListRoom({
        hoursRecorded: a.hours != null,
        calendarKnown: dayMap.size > 0,
        turnsOverRoomIds: turnsOver.get(a.date),
        roomId: a.room?._id ? String(a.room._id) : "",
      });

    const byDate = new Map<string, any>();
    for (const a of assignments as any[]) {
      const g = byDate.get(a.date) ?? { date: a.date, rooms: [], recordedHours: 0, hasHours: false };
      const roomId = a.room?._id ? String(a.room._id) : "";
      // The room drops off the list, but the DAY stays: hours below are still
      // counted, so a cleaner keeps the day they logged even if the room that
      // justified it has since been cancelled.
      const listRoom = stillNeedsCleaning(a);
      const key = `${a.date}|${roomId}`;
      const need = roomId ? needs.get(key) : undefined;
      const booked = roomId ? sameDayArrival.get(key) : undefined;
      const guess = roomId ? partySizes.get(roomId) : undefined;
      // TiMag's decision, run here rather than restated. The two used to differ
      // by one term -- the lookahead -- and agreed on most mornings anyway,
      // which is precisely how nobody noticed.
      const source = chooseHeadcount({
        hasSameDayArrival: !!booked,
        sellOdds: sellOdds.get(roomId) ?? 0,
        hasNearArrival: !!need,
        hasEstimate: !!guess,
      });
      const estimating = source === "estimate";

      if (listRoom)
        g.rooms.push({
          name: a.room?.name ?? "",
          color: a.room?.color ?? "",
        // null, not 0, where nothing is booked yet — "no arrival on the books"
        // and "nobody is coming" are different things to tell a cleaner.
          guests: estimating ? guess!.guests : need?.guests ?? null,
          // Said out loud, so TiWork can word it as a likelihood rather than
          // printing a guess in the same shape as a fact. A cleaner meets this
          // number once a week on a phone and cannot tell one from the other.
          guestsEstimated: estimating,
          // The sofa bed belongs to the stay that asked for it. On a night we
          // are not preparing for that stay, it is not this clean's work.
          sofaBed: estimating ? false : !!need?.sofaBed,
          // Same rule as the sofa bed: it belongs to the stay that asked. Only
          // set when that guest arrives on the day of this clean (see
          // ArrivalNeed), so TiWork can tell the cleaner to do this room first.
          earlyCheckin: estimating ? false : !!need?.earlyCheckin,
          // By when: the cleaner's deadline for this room (util/earlyCheckin).
          earlyCheckinAt: estimating ? "" : need?.earlyCheckinAt ?? "",
          // Same rule again: the request is the arriving stay's. This is the
          // line the cleaner reads it on (host, 2026-11-24).
          specialRequest: estimating ? "" : need?.specialRequest ?? "",
          // The arriving guest has stayed here before, so the room gets a
          // treat (host, 2026-12-18: "very important for the cleaners"). The
          // stay's, like the sofa bed: an estimated party is nobody yet, and
          // a stranger cannot be welcomed back.
          returningGuest: estimating ? false : !!need?.returning,
          // The guest LEAVING this morning asked to stay late: the room is
          // cleaned last, from `lateCheckoutAt` ("1pm", or "" if nobody wrote
          // the hour down). Unlike the fields above it belongs to the stay
          // that is ending, so it holds even when the next guests are a guess.
          lateCheckout: lateOut.has(key),
          lateCheckoutAt: lateOut.get(key)?.at ?? "",
          lateCheckoutMinutes: lateOut.get(key)?.minutes ?? null,
          // Nobody is booked in it tonight yet: the clean happens only if the
          // night sells. Work with hours on it happened, so it is never "likely".
          likely: a.hours == null && likely.has(key),
        });
      if (a.hours != null) {
        g.recordedHours += a.hours;
        g.hasHours = true;
      }
      byDate.set(a.date, g);
    }

    const claims = await WorkEntry.find({
      cleaner: who.doc._id,
      date: { $in: [...byDate.keys()] },
    });
    const byDay = new Map(claims.map((c: any) => [c.date, c]));
    // The extra jobs on each of their visits (windows, baseboards…), so they
    // know before they come that the visit is longer than its rooms.
    const extras: any[] = await CleaningExtra.find({ cleaner: who.doc._id, date: { $in: [...byDate.keys()] } })
      .sort({ name: 1 })
      .lean();
    const extrasOn = new Map<string, { name: string; note: string }[]>();
    for (const e of extras) extrasOn.set(e.date, [...(extrasOn.get(e.date) ?? []), { name: e.name, note: e.note ?? "" }]);
    // The house's word on each visit — how it went, and anything to fix.
    const feedback: any[] = await CleaningFeedback.find({
      host: who.doc.host,
      cleaner: who.doc._id,
      date: { $in: [...byDate.keys()] },
    }).lean();
    const feedbackOn = new Map(feedback.map((f) => [f.date, f]));

    res.status(200).json(
      [...byDate.values()]
        // A day every room has dropped off is not a shift — see shouldListDay.
        .filter((g: any) =>
          shouldListDay({ roomCount: g.rooms.length, hoursRecorded: g.hasHours, claimed: byDay.has(g.date) }),
        )
        .map((g: any) => {
        const claim = byDay.get(g.date);
        const fb = feedbackOn.get(g.date);
        return {
          date: g.date,
          rooms: g.rooms,
          extras: extrasOn.get(g.date) ?? [],
          feedback: fb
            ? { verdict: fb.verdict ?? "", text: fb.text ?? "", isNew: !fb.seenAt, ...(fb.reply ? { reply: fb.reply } : {}) }
            : null,
          // What the host has on record for the whole visit.
          recordedHours: g.hasHours ? g.recordedHours : null,
          claim: claim
            ? {
                id: claim._id,
                hours: claim.hours,
                status: claim.status,
                report: claim.report ?? "",
                hostNote: claim.hostNote ?? "",
              }
            : null,
        };
      }),
    );
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// The cleaner has read the house's feedback on these visits: it stops showing
// as New. Only their OWN visits — the filter is on who signed in, never on
// anything the body names.
router.post("/feedback/seen", async (req: Request, res: any) => {
  const { identifier, code, dates } = req.body;
  try {
    const who = await authenticate(identifier, code);
    if (!who) return res.status(401).json({ error: "Not signed in." });
    if (who.kind !== "cleaner") return res.status(200).json({ ok: true });
    const days = (Array.isArray(dates) ? dates : []).filter((d: any) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d));
    if (days.length) {
      await CleaningFeedback.updateMany(
        { host: who.doc.host, cleaner: who.doc._id, date: { $in: days }, seenAt: null },
        { $set: { seenAt: new Date() } },
      );
    }
    res.status(200).json({ ok: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// The cleaner's reply to the house's feedback on one of their visits — an
// explanation, an answer to a question. Only their OWN visit, found by who
// signed in, and only where there is feedback to answer. An empty reply takes
// it back.
router.post("/feedback/reply", async (req: Request, res: any) => {
  const { identifier, code, date } = req.body;
  const text = String(req.body?.text ?? "").trim().slice(0, 1000);
  try {
    const who = await authenticate(identifier, code);
    if (!who) return res.status(401).json({ error: "Not signed in." });
    if (who.kind !== "cleaner") return res.status(400).json({ error: "Only the cleaner on the visit can reply." });
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: "Which day?" });
    const row: any = await CleaningFeedback.findOneAndUpdate(
      { host: who.doc.host, cleaner: who.doc._id, date },
      { $set: { reply: text, repliedAt: text ? new Date() : null, replySeenAt: null } },
      { new: true },
    ).lean();
    if (!row) return res.status(404).json({ error: "There is no feedback on that visit to reply to." });
    res.status(200).json({ reply: row.reply ?? "" });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// What guests said about the rooms this cleaner prepared, and a congratulation
// when there has been a run of good ones. The rules — which reviews, which
// clean, how much a guest's name is shown — are in util/cleanerReviews.ts.
//
// Only their OWN: the cleaner is who signed in, never anything the body names.
// The review records themselves are manager-only (ttHostRoute sits behind
// requireManager); this hands a cleaner the few fields of the few reviews that
// are about their work, and nothing else in the record.
router.post("/reviews", async (req: Request, res: any) => {
  try {
    const who = await authenticate(req.body?.identifier, req.body?.code);
    if (!who) return res.status(401).json({ error: "Not signed in." });
    // Office staff prepare no rooms, so no review is theirs.
    if (who.kind !== "cleaner") return res.status(200).json({ reviews: [], praise: null });
    const rows: any[] = await TTReviewEntry.find({
      host: who.doc.host,
      stayDate: { $gte: ROTA_STARTS },
      stars: { $gte: POSITIVE_STARS },
    })
      .select("room stayDate stars text guestName")
      .lean();
    const today = new Date().toISOString().slice(0, 10);
    if (!rows.length) return res.status(200).json({ reviews: [], praise: null });
    // The whole rota across those stays, EVERY cleaner's — preparingClean has
    // to see a later clean by someone else to know the stay was not theirs.
    const nights = rows.map((r) => String(r.stayDate)).sort();
    const start = new Date(`${nights[0]}T00:00:00.000Z`);
    start.setUTCDate(start.getUTCDate() - 1);
    const rota = (await findAssignments({
      host: who.doc.host,
      start: start.toISOString().slice(0, 10),
      end: nights[nights.length - 1],
    }).lean()) as any[];
    const reviews = reviewsForCleaner(
      String(who.doc._id),
      rows.map((r) => ({
        id: String(r._id),
        room: String(r.room),
        stayDate: String(r.stayDate),
        stars: r.stars ?? null,
        text: String(r.text ?? ""),
        guestName: String(r.guestName ?? ""),
      })),
      rota,
    );
    res.status(200).json({ reviews, praise: praiseFor(reviews, today) });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// What they have earned, been paid and are owed — the Pay tab's answer, for one
// person and from their side.
//
// Reported for the YEAR, not for all time. Nobody is told what they have been
// paid across thirteen years at a job; a payslip shows the period and the year
// to date. The only cumulative figure that survives is `owed`, because a balance
// IS cumulative — it is whatever has not been settled yet, whenever it was
// earned — and it is the one number here the worker can act on.
//
// Billed at the rate in force on each cleaning's OWN DATE, and including the
// baseline hours from before tracking began, because that is exactly how the
// host's summary computes it. Any other arithmetic here would have TiWork and
// the Clean panel quote different numbers to the two people in the same
// conversation.
router.post("/pay-summary", async (req: Request, res: any) => {
  try {
    const who = await authenticate(req.body?.identifier, req.body?.code);
    if (!who) return res.status(401).json({ error: "Not signed in." });

    const year = new Date().toISOString().slice(0, 4);
    const paidThisYear = (who.doc.payments ?? [])
      .filter((p: any) => String(p.paidOn ?? "").startsWith(year))
      .reduce((sum: number, p: any) => sum + (p.amount ?? 0), 0);

    if (who.kind === "staff") {
      // Same shape as a cleaner's, or the screen that renders it breaks on the
      // fields that are missing — which is exactly what happened.
      const entries = await WorkEntry.find({ staff: who.doc._id, status: "approved" }).select(
        "date hours approvedRate",
      );
      const pay = computeCleanerPay(
        who.doc,
        (entries as any[]).map((e) => ({
          date: e.date,
          hours: e.hours,
          earned: e.hours * (e.approvedRate || 0),
        })),
      );
      const month = new Date().toISOString().slice(0, 7);
      const monthDays = pay.days.filter((d) => d.date.startsWith(month));
      return res.status(200).json({
        year,
        owed: Math.max(0, pay.balance),
        unpaidHours: pay.unpaidHours,
        unpaidSince: pay.unpaidSince,
        monthLabel: month,
        days: monthDays,
        monthGross: monthDays.reduce((sum, d) => sum + d.earned, 0),
        paid: pay.paid,
        openingPaid: pay.openingPaid,
        payments: pay.payments,
        hours: pay.days
          .filter((d) => d.date.startsWith(year))
          .reduce((sum, d) => sum + d.hours, 0),
        earned: pay.days
          .filter((d) => d.date.startsWith(year))
          .reduce((sum, d) => sum + d.earned, 0),
        paidThisYear,
        // The last six months as bars: paid to them, hours worked.
        months: monthlyPayHistory(who.doc.payments ?? [], pay.days),
      });
    }

    const assigns = await CleaningAssignment.find({
      host: who.doc.host,
      cleaner: who.doc._id,
      hours: { $ne: null },
    }).select("date hours");

    // The very same computation the host's Pay tab runs.
    const pay = computeCleanerPay(
      who.doc,
      (assigns as any[]).map((a) => ({ date: a.date, hours: a.hours })),
    );

    // Days the planner never drafted, approved through TiWork. Their hours live
    // on the entry because there was no assignment to write them to.
    const orphanDates = new Set((assigns as any[]).map((a) => a.date));
    const orphans = (
      await WorkEntry.find({ cleaner: who.doc._id, status: "approved" }).select("date hours")
    ).filter((e: any) => !orphanDates.has(e.date));

    const month = new Date().toISOString().slice(0, 7);
    const monthDays = [...pay.days, ...orphans.map((e: any) => ({
      date: e.date,
      hours: e.hours,
      earned: e.hours * rateOnDate(who.doc, e.date),
    }))]
      .filter((d) => d.date.startsWith(month))
      .sort((a, b) => a.date.localeCompare(b.date));

    res.status(200).json({
      year,
      owed: Math.max(0, pay.balance),
      unpaidHours: pay.unpaidHours,
      unpaidSince: pay.unpaidSince,
      // The month, broken out the way the host's Pay tab breaks it out.
      monthLabel: month,
      days: monthDays,
      monthGross: monthDays.reduce((sum, d) => sum + d.earned, 0),
      paid: pay.paid,
      openingPaid: pay.openingPaid,
      payments: pay.payments,
      // Year to date, for the half of a payslip that is not the balance.
      hours: pay.days
        .filter((d) => d.date.startsWith(year))
        .reduce((sum, d) => sum + d.hours, 0),
      earned: pay.days
        .filter((d) => d.date.startsWith(year))
        .reduce((sum, d) => sum + d.earned, 0),
      paidThisYear,
      // The last six months as bars: paid to them (tips included, by payday), and
      // hours worked — approved days with no assignment counted too.
      months: monthlyPayHistory(who.doc.payments ?? [], [
        ...pay.days,
        ...orphans.map((e: any) => ({ date: e.date, hours: e.hours })),
      ]),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
