import { firstName } from "../../../util/firstName";
import { lateCheckoutTime } from "../../../util/lateCheckout";
import { useEffect, useMemo, useRef, useState } from "react";
import { dayType } from "../../../util/types/dayType";
import { roomType } from "../../../util/types/roomType";
import { bookingType, feesTotal } from "../../../util/types/bookingType";
import { addDays, differenceInCalendarDays, startOfToday, format } from "date-fns";
import { getRoomColor } from "../../../util/getRoomColor";
import { buildStayChain, loadTemplate, resolveTemplate } from "../../../util/reminderTemplate";
import { CLEANING_LOOKBACK_DAYS, cleaningTaskId, getCleaningCounts, getCleaningItems, countPendingReminders, othersInRoomOn, CleaningItem } from "../../../util/cleaningTasks";
import { fetchAssignments, fetchCleaningExtras, CleaningAssignmentType, CleaningExtraType, CleanerType } from "../../../util/cleanerOperations";
import CleanerAvatar from "../../shared/CleanerAvatar";
import EarlyCheckinTag from "../../shared/EarlyCheckinTag";
import { earlyCheckinText } from "../../../util/earlyCheckin";
import SpecialRequestTag from "../../shared/SpecialRequestTag";
import { cleanerSignoff } from "../../../util/cleanerMessage";
import { fetchSentReminders, markReminderSent, unmarkReminderSent } from "../../../util/reminderOperations";
import { getTodaySummary } from "../../../util/todaySummary";
import PhoneRemindersModal from "./PhoneRemindersModal";
import PaymentsReceived from "./PaymentsReceived";
import { PaymentsWaiting, fetchPayments } from "../../../util/paymentOperations";
import OpenRequests from "./OpenRequests";
import { OpenRequest, fetchOpenRequests } from "../../../util/openRequestOperations";
import AirbnbAlerts from "./AirbnbAlerts";
import { startLivePoll } from "../../../util/livePoll";
import { AirbnbAlertList, alertCards, alertsToHandle, fetchAirbnbAlerts } from "../../../util/airbnbAlertOperations";
import LastMinuteDealRow from "./LastMinuteDealRow";
import { Deal, dealKey } from "../../../util/lastMinuteDeal";
import { fetchDeals } from "../../../util/lastMinuteDealOperations";

interface ToDoListProps {
  monthMap: Map<string, dayType>;
  // The house's rooms, so the To Do can say which are still empty.
  rooms?: roomType[];
  doorCode: string;
  airbnbName: string;
  airbnbAddress: string;
  houseRules?: string;
  hostId?: string;
  token?: string | null;
  senderName?: string; // who's logged in — signs the cleaner text
  /** A payment was confirmed, or an AirBnB stay added: read the calendar again. */
  onPaid?: () => void;
  /** Close the To Do and open Requests, from a request or a payment that came for one. */
  onOpenRequests?: () => void;
  /** Changes whenever a request arrives or is answered: read the open ones again. */
  requestsKey?: string;
}

type TabKey = "reminders" | "cleaning" | "requests" | "payments" | "airbnb";

const ToDoList = ({ monthMap, rooms = [], doorCode, airbnbName, airbnbAddress, houseRules = "", hostId, token, senderName, onPaid, onOpenRequests, requestsKey }: ToDoListProps) => {
  // Reminders / Cleaning = today's actionable tasks.
  const [activeTab, setActiveTab] = useState<TabKey>("reminders");
  const [isPhoneOpen, setIsPhoneOpen] = useState(false);

  // Last-minute prices on empty rooms, keyed room|night. Read when the To Do
  // opens and when the app comes back, like the ticks below: a price Cindy set
  // should be on Anh-Tuan's screen too.
  const [deals, setDeals] = useState<Map<string, Deal>>(new Map());
  useEffect(() => {
    if (!hostId || !token) return;
    let live = true;
    const load = () =>
      fetchDeals(hostId, token)
        .then((rows) => { if (live) setDeals(new Map(rows.map((d) => [dealKey(d.room, d.night), d]))); })
        .catch(() => {});
    load();
    window.addEventListener("focus", load);
    return () => {
      live = false;
      window.removeEventListener("focus", load);
    };
  }, [hostId, token]);



  // Payments the bank texted about, waiting for the host. Read again when the
  // app comes back, because that is how an alert opens it.
  const [received, setReceived] = useState<PaymentsWaiting>({ payments: [], guests: [] });
  const [paymentsTick, setPaymentsTick] = useState(0);
  useEffect(() => {
    if (!token) return;
    let live = true;
    const load = () =>
      fetchPayments(token)
        .then((d) => { if (live) setReceived(d); })
        .catch(() => {});
    load();
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", load);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", load);
    };
  }, [token, paymentsTick]);
  // A payment newly on the list brings its tab to the front, once.
  const paymentsSeen = useRef(0);
  useEffect(() => {
    if (received.payments.length > paymentsSeen.current) setActiveTab("payments");
    paymentsSeen.current = received.payments.length;
  }, [received]);
  // The calendar changed: a request accepted, a stay put on hold. On a phone
  // the To Do stays mounted behind the other sheets, so without this the
  // payment went on asking who it was from after its stay existed.
  useEffect(() => {
    if (paymentsSeen.current > 0) setPaymentsTick((t) => t + 1);
  }, [monthMap]);

  // Requests still open. Read again when one arrives (requestsKey, from the
  // poll MainView already runs), when the calendar changes, since accepting or
  // unbooking a stay moves it, and when the app comes back.
  const [openRequests, setOpenRequests] = useState<OpenRequest[]>([]);
  const [requestsTick, setRequestsTick] = useState(0);
  // What the last "Payment received" did. Keeps the tab there to say it when
  // that was the only request, until the host looks at another tab.
  const [requestDone, setRequestDone] = useState("");
  useEffect(() => {
    if (activeTab !== "requests") setRequestDone("");
  }, [activeTab]);
  useEffect(() => {
    if (!token) return;
    let live = true;
    const load = () =>
      fetchOpenRequests(token)
        .then((rows) => { if (live) setOpenRequests(rows); })
        .catch(() => {});
    load();
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [token, requestsTick, requestsKey, monthMap]);
  const unanswered = openRequests.filter((r) => r.waitsFor === "answer").length;
  // A guest newly waiting for an answer brings the tab to the front, once.
  // Holds waiting for money do not: they can wait for weeks.
  const unansweredSeen = useRef(0);
  useEffect(() => {
    if (unanswered > unansweredSeen.current) setActiveTab("requests");
    unansweredSeen.current = unanswered;
  }, [unanswered]);

  // AirBnB's alerts, checked by the server (util/airbnbAlertOperations).
  const [airbnb, setAirbnb] = useState<AirbnbAlertList>({ alerts: [], rooms: [] });
  const [airbnbRead, setAirbnbRead] = useState(false);
  const [airbnbTick, setAirbnbTick] = useState(0);
  useEffect(() => {
    if (!token) return;
    let live = true;
    // Asked again while TiMag is on screen too: an alert that comes in while the
    // host is looking should appear, not wait for the next time TiMag is opened.
    const stop = startLivePoll(
      () => {
        fetchAirbnbAlerts(token)
          .then((d) => { if (live) { setAirbnb(d); setAirbnbRead(true); } })
          .catch(() => {});
      },
      { visibleMs: 10_000, hiddenMs: 60_000 },
    );
    return () => {
      live = false;
      stop();
    };
  }, [token, airbnbTick]);
  const airbnbWaiting = alertsToHandle(airbnb).length;
  // A new card brings the tab to the front, also for a stay TiMag put in by
  // itself: that is what the phone buzzed about.
  const airbnbCards = alertCards(airbnb).length;
  const airbnbSeen = useRef(0);
  useEffect(() => {
    if (airbnbCards > airbnbSeen.current) setActiveTab("airbnb");
    airbnbSeen.current = airbnbCards;
  }, [airbnbCards]);
  // A stay TiMag put in while the host is looking: the calendar behind this list
  // was read before it. Not for the first list, which the calendar came with.
  const airbnbEntered = airbnb.alerts.filter((a) => a.canFree).map((a) => a.id).join(" ");
  const enteredSeen = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!airbnbRead) return;
    const ids = airbnbEntered.split(" ").filter(Boolean);
    const fresh = enteredSeen.current && ids.some((id) => !enteredSeen.current!.has(id));
    enteredSeen.current = new Set([...(enteredSeen.current ?? []), ...ids]);
    if (fresh) onPaid?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [airbnbRead, airbnbEntered]);

  // Every To Do tick — reminders AND cleanings — for the ACCOUNT rather than
  // this browser. Cindy needs to see that Anh-Tuan already texted a guest or
  // cleaned a room; the old localStorage tick was invisible to her, so both of
  // them saw outstanding work that was already done.
  //
  // Reminder ids and cleaning ids share this record but can never collide:
  // cleanings are "clean-<date>-<room>", extra jobs "extra-<date>-<id>",
  // reminders "<start>-<end>-<guest>-<room>".
  const [sentReminders, setSentReminders] = useState<
    Record<string, { sentBy: string; sentAt: string }>
  >({});

  // Refetch whenever the app comes back to the foreground.
  //
  // MobilePanel never unmounts its children, so a mount-only fetch runs once
  // for the life of the page: reopening the panel would show whatever was true
  // when TiMag was first loaded. Cindy ticks something, Anh-Tuan picks up his
  // phone, and without this he sees stale state until a full reload — which
  // defeats the point of sharing the record at all.
  useEffect(() => {
    if (!hostId || !token) return;
    let live = true;
    const load = () =>
      fetchSentReminders(hostId, token)
        .then((rows) => { if (live) setSentReminders(Object.fromEntries(rows.map((r) => [r.taskId, { sentBy: r.sentBy, sentAt: r.sentAt }]))); })
        .catch(() => {});
    load();
    const onVisible = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", load);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", load);
    };
  }, [hostId, token]);

  // Optimistic, but reverted if the server refuses — a tick that only exists on
  // one screen is the exact problem this replaces.
  const setReminderSent = async (taskId: string, sent: boolean) => {
    const previous = sentReminders;
    setSentReminders((prev) => {
      const next = { ...prev };
      if (sent) next[taskId] = { sentBy: senderName ?? "", sentAt: new Date().toISOString() };
      else delete next[taskId];
      return next;
    });
    if (!hostId || !token) return;
    try {
      if (sent) await markReminderSent({ host: hostId, taskId, sentBy: senderName ?? "" }, token);
      else await unmarkReminderSent({ host: hostId, taskId }, token);
    } catch {
      setSentReminders(previous);
    }
  };

  // Cleaning items expect the completed-task shape; the shared record is the
  // source of truth now, so derive it rather than keeping a second copy.
  const doneAsCompleted = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(sentReminders).map(([id, r]) => [
          id,
          { completed: true, date: r.sentAt ? format(new Date(r.sentAt), "MMM d, yyyy") : null },
        ]),
      ),
    [sentReminders],
  );
  const tomorrowKey = addDays(startOfToday(), 1).toISOString().split("T")[0];

  // Guests checking in tomorrow who get a reminder SMS (AirBnB guests are
  // reminded through the platform instead).
  const reminderBookings = useMemo(() => {
    const day = monthMap.get(tomorrowKey);
    if (!day || day.date.toString().split("T")[0] !== tomorrowKey) return [];
    return day.bookings.filter(
      (booking) =>
        booking.room != null &&
        booking.guest.name !== "AirBnB" &&
        booking.startDate === tomorrowKey,
    );
  }, [monthMap, tomorrowKey]);

  // All rooms needing cleaning: today's checkouts + rooms vacated earlier that were
  // never marked cleaned (the old logic assumed an empty room was never occupied).
  const cleaningItems = useMemo(
    () => getCleaningItems(monthMap, doneAsCompleted),
    [monthMap, doneAsCompleted],
  );
  const cleaningCounts = getCleaningCounts(cleaningItems);

  // Held stays whose promised pay date has passed. One row per STAY: a stay is
  // written onto every night it covers, so rows are taken from the START night
  // only — counting every row would report a 3-night hold as three chases.
  const overdueHolds = useMemo(() => {
    const todayKey = format(startOfToday(), "yyyy-MM-dd");
    const out: { booking: bookingType; daysLate: number }[] = [];
    monthMap.forEach((day, dayKey) => {
      day.bookings.forEach((b) => {
        if (!b.reserved || !b.room || !b.expectedPayDate) return;
        if (b.startDate.split("T")[0] !== dayKey) return;
        // Plain string comparison — both sides are zero-padded yyyy-MM-dd, so
        // this cannot drift a day the way a parsed local date can.
        if (b.expectedPayDate >= todayKey) return;
        out.push({
          booking: b,
          daysLate: differenceInCalendarDays(
            new Date(todayKey + "T00:00:00"),
            new Date(b.expectedPayDate + "T00:00:00"),
          ),
        });
      });
    });
    return out.sort((a, z) => z.daysLate - a.daysLate);
  }, [monthMap]);

  // Who's assigned to clean each dirty room. Assignments are keyed by the
  // cleaning morning (= the checkout morning) + room, so we fetch over the same
  // lookback the cleaning list uses and match on that key. Overdue rooms still
  // resolve their cleaner this way.
  const [assignments, setAssignments] = useState<CleaningAssignmentType[]>([]);
  useEffect(() => {
    if (!hostId || !token) return;
    const today = startOfToday();
    const start = format(addDays(today, -CLEANING_LOOKBACK_DAYS), "yyyy-MM-dd");
    const end = format(today, "yyyy-MM-dd");
    fetchAssignments(hostId, start, end, token)
      .then(setAssignments)
      .catch(() => setAssignments([]));
  }, [hostId, token, monthMap]);

  // Today's extra jobs (windows, "Clean floor"), each its own item to tick under
  // the rooms. They were in the Clean panel and TiWork but missing here, so the
  // To Do list said a cleaner's day was done with the floor still to do (host,
  // 2026-10-08). Ticked in the same shared record as the rooms.
  const [extras, setExtras] = useState<CleaningExtraType[]>([]);
  useEffect(() => {
    if (!hostId || !token) return;
    const today = format(startOfToday(), "yyyy-MM-dd");
    fetchCleaningExtras(hostId, today, today, token)
      .then(setExtras)
      .catch(() => setExtras([]));
  }, [hostId, token, monthMap]);
  const extraTaskId = (x: CleaningExtraType) => `extra-${x.date}-${x.id}`;
  // An extra rides on a visit, so its cleaner has rooms today — and with them a
  // full record in the assignments already loaded.
  const extraCleaner = (x: CleaningExtraType): CleanerType | null =>
    assignments.find((a) => a.cleaner?.id === x.cleaner)?.cleaner ?? null;
  const extrasLeft = extras.filter((x) => !sentReminders[extraTaskId(x)]).length;

  const cleanerFor = (item: CleaningItem): CleanerType | null => {
    const roomId = item.booking.room?.id;
    if (!roomId) return null;
    const morningKey = format(addDays(new Date(item.checkoutKey + "T00:00:00"), 1), "yyyy-MM-dd");
    return assignments.find((a) => a.date === morningKey && a.room?.id === roomId)?.cleaner ?? null;
  };

  // Typical guest count per room, from the FULL booking history (the loaded
  // calendar = the DB's Day records). Used to fill the cleaner's "for N guests"
  // when a room has no upcoming guest yet, so a line is never a bare room name.
  // Each stay counted once (by check-in date + room). Falls back per-room →
  // overall average → 2 (a sensible default) so we ALWAYS give a number.
  const roomAvgGuests = useMemo(() => {
    const acc = new Map<string, { total: number; count: number; seen: Set<string> }>();
    let grandTotal = 0;
    let grandCount = 0;
    monthMap.forEach((day) => {
      day.bookings.forEach((b) => {
        const roomId = b.room?.id;
        if (!roomId) return;
        const stayKey = `${String(b.startDate).slice(0, 10)}|${roomId}`;
        let e = acc.get(roomId);
        if (!e) {
          e = { total: 0, count: 0, seen: new Set() };
          acc.set(roomId, e);
        }
        if (e.seen.has(stayKey)) return;
        e.seen.add(stayKey);
        const g = b.numberOfGuests ?? 1;
        e.total += g;
        e.count += 1;
        grandTotal += g;
        grandCount += 1;
      });
    });
    const perRoom = new Map<string, number>();
    acc.forEach((e, id) => {
      if (e.count > 0) perRoom.set(id, Math.max(1, Math.round(e.total / e.count)));
    });
    const overall = grandCount > 0 ? Math.max(1, Math.round(grandTotal / grandCount)) : 2;
    const guestsFor = (roomId?: string) =>
      (roomId ? perRoom.get(roomId) : undefined) ?? overall;
    return { guestsFor };
  }, [monthMap]);

  // Tapping a cleaner's name/avatar texts them their rooms to clean today — only
  // what THEY need: which room and for how many guests. The next guest's check-in
  // date is the owner's private info and is deliberately NOT included; the list is
  // still in priority order (urgent first), just without revealing why.
  // One exception (2026-11-21): an early check-in IS named, because TiWork now
  // shows it to the cleaner as "clean first" and the text must not say less
  // than the app. It still gives no date or time.
  const textCleanerSummary = (cleaner: CleanerType) => {
    if (!cleaner.phone) return;
    const first = cleaner.name.split(" ")[0];
    const mine = cleaningItems.filter(
      (it) => !it.isCompleted && cleanerFor(it)?.id === cleaner.id,
    );
    const dayLabel = format(startOfToday(), "EEE, MMM d");
    // Today's extra jobs on their visit, not yet ticked. This text left out
    // both the extras and the sofa bed, while the weekly schedule from the
    // Clean panel carried both (host, 2026-10-08: "Did you include all details
    // of sofa bed and also the extra job?").
    const myExtras = extras.filter((x) => x.cleaner === cleaner.id && !sentReminders[extraTaskId(x)]);
    const extraLines = myExtras.map((x) => `+ ${x.name}${x.note ? ` (${x.note})` : ""}`);

    let body: string;
    if (mine.length === 0 && myExtras.length > 0) {
      body =
        `Hi ${first}! Your rooms for today (${dayLabel}) are done — still on your visit:\n` +
        extraLines.join("\n") +
        `\n\n${cleanerSignoff(senderName)}`;
    } else if (mine.length === 0) {
      body =
        `Hi ${first}! Looks like all your rooms for today (${dayLabel}) are done.\n\n` +
        cleanerSignoff(senderName);
    } else {
      const lines = mine.map((it, i) => {
        const room = it.booking.room?.name ?? "Room";
        // Exact count from the incoming guest when known; otherwise the room's
        // typical occupancy from history — so the cleaner ALWAYS knows how many.
        const n = it.nextCheckIn?.numberOfGuests ?? roomAvgGuests.guestsFor(it.booking.room?.id);
        // The sofa bed is the one request that adds work to the clean, said in
        // words — the To Do card says it, so the cleaner's text must too.
        const sofa = it.nextCheckIn?.sofaBed ? " · make up the sofa bed 🛋" : "";
        // Said in words for the same reason, and first on the line: the To Do
        // card shows it as a tag and TiWork tells the cleaner to clean this
        // room first, so the text has to say it too.
        const early = it.nextCheckIn?.earlyCheckin ? ` · ${earlyCheckinText(it.nextCheckIn.earlyCheckinAt)}` : "";
        // The host's own words for the arriving stay, so the text carries what
        // TiWork shows under the room.
        const req = it.nextCheckIn?.specialRequest?.trim() ? ` · 📝 ${it.nextCheckIn.specialRequest.trim()}` : "";
        // A guest still in the room this morning: the list already puts the
        // room last, and the text says why and from when (host, 2026-12-05).
        const lateAt = it.vacatedToday && it.booking.lateCheckout ? lateCheckoutTime(it.booking) : null;
        const late =
          it.vacatedToday && it.booking.lateCheckout
            ? ` · 🕐 LATE CHECKOUT, ${lateAt ? `start after ${lateAt.label}` : "clean last"}`
            : "";
        return `${i + 1}. ${room} — for ${n} guest${n === 1 ? "" : "s"}${early}${late}${sofa}${req}`;
      });
      body =
        `Hi ${first}! Cleaning for today (${dayLabel}) — ${mine.length} room${mine.length === 1 ? "" : "s"}, in suggested order:\n` +
        lines.join("\n") +
        (extraLines.length ? `\n\nAlso on your visit:\n${extraLines.join("\n")}` : "") +
        `\n\n${cleanerSignoff(senderName)}`;
    }
    window.location.href = `sms:${cleaner.phone}?&body=${encodeURIComponent(body)}`;
  };


  // Once data arrives, open on the first tab that has work (Reminders →
  // Cleaning). Runs once; never overrides a tab the user tapped.
  const autoTabDone = useRef(false);
  useEffect(() => {
    if (autoTabDone.current || monthMap.size === 0) return;
    autoTabDone.current = true;
    if (reminderBookings.length === 0 && cleaningItems.length > 0 && paymentsSeen.current === 0 && unansweredSeen.current === 0) setActiveTab("cleaning");
  }, [monthMap, reminderBookings, cleaningItems]);


  const generateTaskId = (
    startDate: string,
    endDate: string,
    guestId: string,
    roomId: string,
  ) => `${startDate}-${endDate}-${guestId}-${roomId}`;

  // Counted from the shared record, so the badge agrees with the ticks —
  // countPendingReminders takes the completed-task shape, so adapt.
  const pendingReminders = countPendingReminders(
    monthMap,
    tomorrowKey,
    Object.fromEntries(
      Object.keys(sentReminders).map((id) => [id, { completed: true, date: null }]),
    ),
  );

  // The day in a few lines, above the tabs (host, 2026-12-11). Built from the
  // same lists the tabs show, so the summary and the badges cannot disagree.
  const todayKey = format(startOfToday(), "yyyy-MM-dd");
  const summary = getTodaySummary({
    monthMap,
    rooms,
    todayKey,
    cleaningItems,
    unassignedRooms: cleaningItems.filter((it) => !it.isCompleted && !cleanerFor(it)).length,
    extrasLeft,
    pendingReminders,
    overduePayments: overdueHolds.length,
    unansweredRequests: unanswered,
    unpaidRequests: openRequests.length - unanswered,
  });

  const tabs: { key: TabKey; label: string; count: number }[] = [
    // Reminders STILL TO SEND, not everyone arriving — matching the Cleaning tab
    // beside it, which has always counted only what's outstanding.
    { key: "reminders", label: "Reminders", count: pendingReminders },
    { key: "cleaning", label: "Cleaning", count: cleaningCounts.max + extrasLeft },
    // Only there while a request is open, like the two after it.
    ...(openRequests.length > 0 || requestDone ? [{ key: "requests" as const, label: "Requests", count: openRequests.length }] : []),
    // Money promised and not arrived. Its own tab because it is chased at a
    // different moment from a reminder or a clean — and because a hold nobody
    // looks at is a room quietly not earning.
    //
    // Only there while something IS late. Guests pay on time these days and the
    // host asked for the tab to go (2026-11-21): it sat there saying "No
    // payments overdue". Hidden rather than removed, so the one late payment
    // that does happen still turns up with its own tab and count.
    // Also there while a payment that arrived is waiting to be confirmed.
    ...(overdueHolds.length + received.payments.length > 0
      ? [{ key: "payments" as const, label: "Payments", count: overdueHolds.length + received.payments.length }]
      : []),
    // Only there while AirBnB has said something lately. The count is what
    // waits for the host, not every alert that came in.
    ...(airbnb.alerts.length > 0 ? [{ key: "airbnb" as const, label: "AirBnB", count: airbnbWaiting }] : []),
  ];
  // The tab being read can vanish under it — the last late stay gets marked
  // paid while Payments is open. Fall back to Reminders rather than a blank
  // panel with nothing selected.
  const shownTab: TabKey = tabs.some((t) => t.key === activeTab) ? activeTab : "reminders";

  const emptyState = (message: string) => (
    <div className="flex flex-1 items-center justify-center py-10 text-base text-gray-400">
      {message}
    </div>
  );

  return (
    <div className="flex h-full flex-col overflow-y-auto px-3 pb-3">
      <div className="pb-2 pt-3 text-center">
        <h1 className="text-lg font-bold tracking-tight text-gray-900">To Do</h1>
        <p className="text-sm text-gray-400">{format(startOfToday(), "EEEE, MMMM d, yyyy")}</p>
      </div>

      {/* What the day holds, before any tab is opened. A line about one tab
          opens it; a line about nothing to do (all done, comings and goings
          only) is plain text. */}
      <div className="mb-3 rounded-xl border border-gray-200 bg-white px-3 py-2 text-center">
        <p className="pb-1 text-xs font-semibold uppercase tracking-wide text-gray-400">Today's actions</p>
        {summary.map((line, i) => {
          const tone = line.headline
            ? line.tone === "urgent"
              ? "text-base font-bold text-red-600"
              : "text-base font-bold text-gray-900"
            : line.tone === "warn"
              ? "text-sm font-semibold text-amber-600"
              : "text-sm text-gray-600";
          const text = line.tab ? (
            <button
              key={i}
              type="button"
              onClick={() => setActiveTab(line.tab!)}
              className={`block w-full py-0.5 text-center ${tone}`}
            >
              {line.text}
            </button>
          ) : (
            <p key={i} className={`py-0.5 ${tone}`}>
              {line.text}
            </p>
          );
          // An empty-room line carries its rooms: a last-minute price beside each.
          return line.vacancy ? (
            <div key={i}>
              {text}
              <LastMinuteDealRow
                vacancy={line.vacancy}
                todayKey={todayKey}
                rooms={rooms}
                deals={deals}
                token={token}
                onChange={(night, roomId, deal) =>
                  setDeals((prev) => {
                    const next = new Map(prev);
                    if (deal) next.set(dealKey(roomId, night), deal);
                    else next.delete(dealKey(roomId, night));
                    return next;
                  })
                }
              />
            </div>
          ) : (
            text
          );
        })}
      </div>

      <div
        className={`mb-3 grid shrink-0 ${tabs.length === 3 || tabs.length === 5 ? "grid-cols-3" : "grid-cols-2"} gap-1 rounded-xl bg-gray-100 p-1`}
      >
        {tabs.map(({ key, label, count }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-semibold transition-colors ${
              shownTab === key ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"
            }`}
          >
            {label}
            {count > 0 && (
              <span
                className={`min-w-[1.25rem] rounded-full px-1 py-0.5 text-center text-[12px] font-bold leading-none ${
                  shownTab === key ? "bg-gray-900 text-white" : "bg-gray-200 text-gray-600"
                }`}
              >
                {count}
              </span>
            )}
          </button>
        ))}
      </div>

      {shownTab === "reminders" &&
        (reminderBookings.length > 0 ? (
          <>
            <p className="mb-1.5 text-center text-sm text-gray-400">
              Guests checking in tomorrow ({format(addDays(startOfToday(), 1), "MMM d")})
            </p>
            {reminderBookings.map((booking, index) => {
              const taskId = generateTaskId(
                booking.startDate,
                booking.endDate,
                booking.guest.id,
                booking.room.id,
              );
              const sent = sentReminders[taskId];
              const isCompleted = !!sent;

              return (
                <div
                  key={`reminder-${index}`}
                  className={`mb-1.5 flex items-center gap-2 rounded-xl border border-gray-200 p-2.5 ${
                    isCompleted ? "bg-gray-50" : "bg-white"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 accent-black"
                    checked={isCompleted}
                    onChange={() => setReminderSent(taskId, !isCompleted)}
                  />
                  {/* Seeded from the DISPLAYED name, so an AirBnB stay gets the
                       real guest's initials from their alias rather than a
                       meaningless "A". Every row then has one, which keeps the
                       text aligned — a column of avatars with gaps in it reads
                       as though the gaps mean something. */}
                  <CleanerAvatar
                    name={firstName(booking.guest.alias || booking.alias || booking.guest.name)}
                    character={booking.guest.character}
                    sizeClass="h-9 w-9"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`truncate text-base font-semibold ${
                        isCompleted ? "text-gray-400 line-through" : "text-gray-900"
                      }`}
                    >
                      {firstName(booking.guest.alias || booking.alias || booking.guest.name)}
                    </p>
                    <span
                      className={`${getRoomColor(booking.room.name, booking.room.color)} mt-0.5 inline-block rounded-md px-2 py-0.5 text-sm font-bold text-black`}
                    >
                      {booking.room.name}
                    </span>
                    {/* Another stay in this room tomorrow: hidden on the
                        calendar, and the phone will not text either guest
                        (othersInRoomOn). Said here so the host knows why
                        and checks before sending the door code by hand. */}
                    {!isCompleted &&
                      (() => {
                        const others = othersInRoomOn(monthMap, tomorrowKey, booking);
                        return others.length > 0 ? (
                          <p className="mt-0.5 text-sm font-semibold text-amber-700">
                            {booking.room.name} also has{" "}
                            {others.map((o) => firstName(o.guest?.alias || o.alias || o.guest?.name || "")).join(", ")} booked
                            that night. Check before sending; the phone won't send this one.
                          </p>
                        ) : null;
                      })()}
                    {isCompleted && (
                      <p className="mt-0.5 text-sm text-gray-400">
                        Sent{sent?.sentBy ? ` by ${sent.sentBy}` : ""}
                        {sent?.sentAt ? ` on ${format(new Date(sent.sentAt), "MMM d")}` : ""}
                      </p>
                    )}
                  </div>
                  {!booking.description ? (
                    <button
                      className="shrink-0 rounded-lg bg-gray-900 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40"
                      onClick={() => {
                        const phone = booking.guest.phone;
                        const startDate = format(addDays(startOfToday(), 1), "MMMM do");
                        const { template: currentTemplate, knowsRules } = loadTemplate();
                        const message = resolveTemplate(currentTemplate, buildStayChain(booking, monthMap), startDate, doorCode, airbnbName, airbnbAddress, houseRules, knowsRules);
                        window.location.href = `sms:${phone}?&body=${encodeURIComponent(message)}`;
                        setReminderSent(taskId, true);
                      }}
                      disabled={isCompleted}
                    >
                      Send Reminder
                    </button>
                  ) : (
                    <button
                      className="shrink-0 rounded-lg bg-gray-900 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40"
                      onClick={() => {
                        const url = booking.description.match(
                          /https:\/\/www\.airbnb\.com\/hosting\/reservations\/details\/\S+/,
                        )?.[0];
                        if (url) {
                          window.open(url, "_blank", "noopener,noreferrer");
                        } else {
                          alert("No valid URL found in the description.");
                        }
                      }}
                      disabled={isCompleted}
                    >
                      Booking Details
                    </button>
                  )}
                </div>
              );
            })}
          </>
        ) : (
          emptyState("No check-ins tomorrow")
        ))}

      {/* Where the host's phone is set up to text these by itself, at 7 AM the
          day before (2026-12-11). Under the list it would replace. */}
      {shownTab === "reminders" && token && (
        <button
          type="button"
          onClick={() => setIsPhoneOpen(true)}
          className="mx-auto mt-1 text-sm font-semibold text-gray-500 underline underline-offset-2"
        >
          Text reminders from my phone
        </button>
      )}
      {isPhoneOpen && token && <PhoneRemindersModal token={token} onClose={() => setIsPhoneOpen(false)} />}

      {shownTab === "requests" && token && (
        <OpenRequests
          requests={openRequests}
          done={requestDone}
          token={token}
          senderName={senderName}
          onChanged={(done = "") => {
            setRequestDone(done);
            setRequestsTick((t) => t + 1);
            // A bank text for these stays was confirmed with them.
            setPaymentsTick((t) => t + 1);
            onPaid?.();
          }}
          onOpenRequests={onOpenRequests}
        />
      )}

      {shownTab === "airbnb" && token && (
        <AirbnbAlerts
          data={airbnb}
          token={token}
          onChanged={(calendar) => {
            setAirbnbTick((t) => t + 1);
            // The same reload a paid stay asks for: the calendar has changed.
            if (calendar) onPaid?.();
          }}
        />
      )}

      {shownTab === "payments" && token && received.payments.length > 0 && (
        <PaymentsReceived
          data={received}
          token={token}
          senderName={senderName}
          onChanged={(paid) => {
            setPaymentsTick((t) => t + 1);
            if (paid) onPaid?.();
          }}
          onOpenRequests={onOpenRequests}
        />
      )}

      {shownTab === "payments" &&
        (overdueHolds.length > 0 ? (
          <div className="flex flex-col gap-2">
            {overdueHolds.map(({ booking, daysLate }) => (
              <div
                key={`${booking.startDate.split("T")[0]}|${booking.room.id}`}
                className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-base font-bold text-gray-900">
                      {firstName(booking.guest.alias || booking.alias || booking.guest.name)}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`${getRoomColor(booking.room.name, booking.room.color)} rounded-md px-2 py-0.5 text-xs font-bold text-black`}
                      >
                        {booking.room.name}
                      </span>
                      <span className="text-sm text-gray-500">
                        {format(new Date(booking.startDate.split("T")[0] + "T00:00:00"), "MMM d")} ·{" "}
                        {booking.duration} night{booking.duration === 1 ? "" : "s"}
                      </span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-lg font-bold tabular-nums text-gray-900">
                      ${Math.round((booking.price ?? 0) * booking.duration + feesTotal(booking.fees))}
                    </p>
                    <p className="text-xs font-bold text-red-600">
                      {daysLate} day{daysLate === 1 ? "" : "s"} late
                    </p>
                  </div>
                </div>
                {/* Their own words, dated. Chasing goes better when the date
                    came from the guest rather than from the house. */}
                <p className="mt-1.5 text-xs text-red-700">
                  Promised{" "}
                  {format(
                    new Date(booking.expectedPayDate + "T00:00:00"),
                    "EEEE, MMM d",
                  )}
                </p>
              </div>
            ))}
          </div>
        ) : (
          received.payments.length === 0 && emptyState("No payments overdue")
        ))}

      {shownTab === "cleaning" &&
        (cleaningItems.length > 0 || extras.length > 0 ? (
          <>
            {cleaningItems.map((item, index) => {
              const { booking, nextCheckIn, nextCheckInDate } = item;
              const taskId = cleaningTaskId(booking.endDate, booking.room?.id ?? "");
              const isCompleted = item.isCompleted;
              const cleaner = cleanerFor(item);

              return (
                <div
                  key={`clean-${index}`}
                  className={`mb-1.5 flex items-start gap-2.5 rounded-xl border border-gray-200 p-2.5 ${
                    isCompleted ? "bg-gray-50" : "bg-white"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 shrink-0 accent-black"
                    checked={isCompleted}
                    onChange={() => setReminderSent(taskId, !isCompleted)}
                  />
                  {/* Cleaner avatar — same treatment as the Cleaning modal, and
                      tappable: it texts them today's full cleaning list. An
                      unassigned room shows the amber "!" marker instead. */}
                  {cleaner ? (
                    <button
                      type="button"
                      onClick={() => textCleanerSummary(cleaner)}
                      disabled={!cleaner.phone}
                      title={cleaner.phone ? `Text ${cleaner.name.split(" ")[0]} today's cleaning list` : cleaner.name}
                      className="shrink-0 rounded-full disabled:cursor-default"
                    >
                      <CleanerAvatar
                        name={cleaner.name}
                        photo={cleaner.photo}
                        character={cleaner.character}
                        sizeClass="h-9 w-9"
                      />
                    </button>
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-base font-bold text-amber-600">
                      !
                    </span>
                  )}
                  <div
                    className={`flex min-w-0 flex-1 flex-col gap-0.5 ${
                      isCompleted ? "text-gray-400 line-through" : ""
                    }`}
                  >
                    {/* Cleaner name — tap it (or the avatar) to text them today's
                        cleaning list. */}
                    {cleaner ? (
                      <button
                        type="button"
                        onClick={() => textCleanerSummary(cleaner)}
                        disabled={!cleaner.phone}
                        title={cleaner.phone ? `Text ${cleaner.name.split(" ")[0]} today's cleaning list` : cleaner.name}
                        className="w-fit text-left no-underline disabled:cursor-default"
                      >
                        <span className="text-base font-bold text-gray-900 hover:underline">
                          {cleaner.name}
                        </span>
                      </button>
                    ) : (
                      <span className="text-base font-bold text-amber-600">Unassigned</span>
                    )}
                    {/* Room + who's arriving into it */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`${getRoomColor(booking.room.name, booking.room.color)} rounded-md px-2 py-0.5 text-sm font-bold ${
                          nextCheckIn?.guest.name === "AirBnB" ? "text-white" : "text-black"
                        }`}
                      >
                        {booking.room.name}
                      </span>
                      {nextCheckIn ? (
                        <span className="text-sm text-gray-600">
                          <span className="font-semibold text-gray-800">
                            {firstName(nextCheckIn.guest.alias || nextCheckIn.alias || nextCheckIn.guest.name)}
                          </span>{" "}
                          · {nextCheckIn.numberOfGuests}{" "}
                          {nextCheckIn.numberOfGuests === 1 ? "guest" : "guests"}
                        </span>
                      ) : (
                        <span className="text-sm text-gray-400">No upcoming check-in</span>
                      )}
                    </div>
                    {/* Arrival timing / urgency */}
                    {nextCheckIn && nextCheckInDate && (
                      <p
                        className={`text-sm ${
                          item.mustCleanToday ? "font-semibold text-red-500" : "text-gray-500"
                        }`}
                      >
                        {item.mustCleanToday
                          ? "Checking in TODAY"
                          : `Arrives ${format(new Date(nextCheckInDate + "T00:00:00"), "EEE M/d")}`}
                      </p>
                    )}
                    {/* Scenario: turnover this morning vs sitting empty since an earlier checkout */}
                    {item.vacatedToday ? (
                      <p className="text-sm text-gray-500">Checked out this morning</p>
                    ) : (
                      <p className="text-sm font-semibold text-amber-600">
                        Empty since {format(addDays(new Date(item.checkoutKey + "T00:00:00"), 1), "MM/dd")} — not cleaned yet
                      </p>
                    )}
                    {/* A tag, not a line of orange text: as text it read as one
                        more detail about the arrival and got skimmed past, even
                        though it is the thing that puts this room first. */}
                    {nextCheckIn?.earlyCheckin && (
                      <p>
                        <EarlyCheckinTag on at={nextCheckIn.earlyCheckinAt} />
                      </p>
                    )}
                    {/* Off the ARRIVING stay, like the headcount above — the
                        sofa bed is for the people coming in. The one request
                        here that adds work to the clean rather than moving a
                        time, so it is said rather than inferred from "3 guests". */}
                    {nextCheckIn?.sofaBed && (
                      <p className="text-sm font-semibold text-violet-600">
                        🛋 Sofa bed to make up
                      </p>
                    )}
                    <SpecialRequestTag text={nextCheckIn?.specialRequest} />
                    {booking.lateCheckout && (
                      <p className="text-sm font-semibold text-blue-500">
                        {booking.guest.name === "AirBnB"
                          ? firstName(booking.guest.alias || booking.alias || booking.guest.name)
                          : firstName(booking.guest.name)}{" "}
                        requested late checkout
                        {/* The hour, read from the special request or notes,
                            so "clean it last" comes with "from when". */}
                        {lateCheckoutTime(booking) && <> · leaves {lateCheckoutTime(booking)!.label}</>}
                      </p>
                    )}
                    {isCompleted && (
                      <p className="text-sm text-gray-400">Cleaned on {item.completedDate}</p>
                    )}
                  </div>
                </div>
              );
            })}
            {extras.map((x) => {
              const taskId = extraTaskId(x);
              const done = !!sentReminders[taskId];
              const cleaner = extraCleaner(x);
              return (
                <div
                  key={taskId}
                  className={`mb-1.5 flex items-start gap-2.5 rounded-xl border border-gray-200 p-2.5 ${done ? "bg-gray-50" : "bg-white"}`}
                >
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4 shrink-0 accent-black"
                    checked={done}
                    onChange={() => setReminderSent(taskId, !done)}
                  />
                  {cleaner ? (
                    <CleanerAvatar name={cleaner.name} photo={cleaner.photo} character={cleaner.character} sizeClass="h-9 w-9" />
                  ) : (
                    <span className="h-9 w-9 shrink-0" />
                  )}
                  <div className={`flex min-w-0 flex-1 flex-col gap-0.5 ${done ? "text-gray-400 line-through" : ""}`}>
                    <span className="text-base font-bold text-gray-900">{cleaner?.name ?? "Extra job"}</span>
                    {/* As the Clean panel shows it: magenta, dashed — a job on
                        the visit, never one more room. */}
                    <span className="w-fit rounded-md border border-dashed border-fuchsia-300 bg-fuchsia-50 px-2 py-0.5 text-sm font-semibold text-fuchsia-700">
                      + {x.name}
                      {x.note && <span className="font-normal"> · {x.note}</span>}
                    </span>
                    {done && sentReminders[taskId]?.sentAt && (
                      <p className="text-sm text-gray-400">Done on {format(new Date(sentReminders[taskId].sentAt), "MMM d, yyyy")}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </>
        ) : (
          emptyState("All rooms clean")
        ))}

    </div>
  );
};

export default ToDoList;
