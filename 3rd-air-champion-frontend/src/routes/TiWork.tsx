import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { addDays, differenceInCalendarDays, format, parseISO, startOfToday } from "date-fns";
import {
  FaChevronDown,
  FaRegCalendarAlt,
  FaRegCalendarCheck,
  FaRegCheckCircle,
  FaRegClock,
  FaRegMoneyBillAlt,
} from "react-icons/fa";
import CleanerAvatar from "../components/shared/CleanerAvatar";
import RoomBadge from "../components/shared/RoomBadge";
import GuestFigures from "../components/shared/GuestFigures";
import SofaBedTag from "../components/shared/SofaBedTag";
import EarlyCheckinTag from "../components/shared/EarlyCheckinTag";
import { compareEarlyCheckin, earlyCheckinLabel } from "../util/earlyCheckin";
import SpecialRequestTag from "../components/shared/SpecialRequestTag";
import SnacksTag from "../components/shared/SnacksTag";
import MonthlyBars from "../components/shared/MonthlyBars";
import { verdictLabel } from "../util/feedbackVerdict";
import FeedbackReply from "../components/shared/FeedbackReply";
import { HiPlusCircle } from "react-icons/hi2";
import { decimalToHm, formatHrMin, hmToDecimal } from "../util/hoursFormat";
import {
  WorkCreds,
  WorkEntryType,
  WorkSignInFailure,
  PaySummary,
  WorkMe,
  WorkShift,
  addMyEntry,
  deleteMyEntry,
  editMyEntry,
  fetchMyEntries,
  fetchMyPay,
  fetchMySchedule,
  fetchMyReviews,
  markFeedbackSeen,
  MyReviews,
  workSignIn,
} from "../util/workOperations";
import { PraiseBanner, ReviewQuote } from "../components/tiwork/GuestReviews";

const CREDS_KEY = "tiWorkCreds";

const NO_REVIEWS: MyReviews = { reviews: [], praise: null };
const jobKey = (date: string, roomName: string) => `${date}|${roomName}`;

// The house mark and the promise, as ONE thing.
//
// Apart, each is weaker: the logo alone is decoration, and the promise alone is
// a line of text easy to read past — or, worse, to read as a promise about the
// reader's own comfort. Together they say whose house this is and what it owes
// the guest. Named as a promise TO THE GUEST, the same way the cleaner texts
// name it, so the words on the screen match the words in the message.
//
// The app's own name is deliberately NOT part of it. TiWork is a tool; TT House
// is the business making the promise, and running the two together as
// "TiWork · TT House" read as one odd compound name rather than as a tool
// belonging to a house. Identical on every screen, so the mark is a mark.
const PromiseMark = ({ className = "" }: { className?: string }) => (
  <div className={`flex items-center gap-2.5 ${className}`}>
    <img src="/TiMagLogo.svg" alt="TT House" className="h-11 w-11 shrink-0" />
    <div className="min-w-0">
      {/* The house is NAMED, not just pictured. A logo alone leaves "who am I
          working for" to be inferred from a small drawing, and the answer to
          that question should never need inferring on a payroll screen. */}
      <p className="text-base font-black leading-tight text-gray-900">TT House</p>
      <p className="text-[11px] font-bold uppercase tracking-widest text-amber-700">
        Our promise to every guest
      </p>
      <p className="text-sm font-bold italic leading-tight text-amber-800">
        "Your comfort. Our mission."
      </p>
    </div>
  </div>
);

const money = (n: number) => (Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`);

const fmtDay = (key: string) => {
  try {
    return format(parseISO(key.slice(0, 10)), "EEE, MMM d");
  } catch {
    return key;
  }
};

// "August 2026" from a yyyy-MM key.
const fmtMonth = (key: string) => {
  try {
    return format(parseISO(key + "-01"), "MMMM yyyy");
  } catch {
    return key;
  }
};

const STATUS_STYLE: Record<string, string> = {
  submitted: "bg-amber-100 text-amber-800 border-amber-200",
  approved: "bg-emerald-100 text-emerald-800 border-emerald-200",
  rejected: "bg-rose-100 text-rose-800 border-rose-200",
};

const STATUS_LABEL: Record<string, string> = {
  submitted: "Pending",
  approved: "Approved",
  rejected: "Didn't count",
};

/**
 * TiWork — where the team logs the hours they worked and says what they did.
 *
 * Its own route rather than a corner of TiMag: a staff member is not a host and
 * must never see the calendar, the money, or anyone else's hours. They see their
 * own work and nothing else, which is also why every request carries their
 * credentials instead of trusting an id in the page.
 */
const TiWork = () => {
  useEffect(() => {
    document.title = "TiWork";
  }, []);
  // Point the installable app at TiWork's own manifest, and put it back on the
  // way out — the same swap TiBook does, so a phone that installs from here
  // pins TiWork rather than TiMag.
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const prev = link?.getAttribute("href") ?? null;
    link?.setAttribute("href", "/tiworkmanifest.webmanifest?v=2");
    return () => {
      if (link && prev) link.setAttribute("href", prev);
    };
  }, []);

  const todayKey = format(startOfToday(), "yyyy-MM-dd");

  // Remembered so the team is not made to sign in every visit. It is a low-value
  // secret on their own device, and the alternative is a barrier in front of a
  // chore they already have little reason to do promptly.
  const [creds, setCreds] = useState<WorkCreds | null>(() => {
    try {
      const raw = localStorage.getItem(CREDS_KEY);
      return raw ? (JSON.parse(raw) as WorkCreds) : null;
    } catch {
      return null;
    }
  });
  const [me, setMe] = useState<WorkMe | null>(null);
  const [entries, setEntries] = useState<WorkEntryType[]>([]);
  const [shifts, setShifts] = useState<WorkShift[]>([]);
  // Per-shift hour boxes, so a cleaner can fill in several turnovers before
  // sending any of them.
  const [shiftDraft, setShiftDraft] = useState<Record<string, { h: string; m: string }>>({});
  // Two different questions, two orders. "What have I done and did it go in"
  // reads backwards from today; "what am I doing next" reads forwards. One list
  // in one order answers whichever question it was not sorted for.
  const [shiftTab, setShiftTab] = useState<"tolog" | "done" | "upcoming">("tolog");
  // "To Do" is the right tab to open on when something is waiting there, and a
  // dead end when nothing is — a cleaner who is up to date was landing on an
  // empty list and had to find their way to the schedule themselves.
  //
  // Runs ONCE, on the first schedule that arrives. Re-running it would move the
  // tab under someone who had just chosen it, and logging your last outstanding
  // day would throw you onto a different screen as a reward.
  const autoTabbedRef = useRef(false);
  // Two screens, not one long page. Work and money are separate questions asked
  // at separate moments — a balance sitting under the rota is read every time
  // someone checks tomorrow's rooms, whether or not they wanted to think about
  // pay. TiMag's Clean modal keeps Pay a peer tab for the same reason.
  const [view, setView] = useState<"work" | "pay">("work");
  // The month picked on the pay charts — both charts name the same month.
  const [chartMonth, setChartMonth] = useState("");
  const [pay, setPay] = useState<PaySummary | null>(null);
  // Guests' reviews of rooms this cleaner prepared. Empty for office staff,
  // and on any failure: a missing review is a card not shown, never an error
  // on a screen people open to see today's rooms.
  const [myReviews, setMyReviews] = useState<MyReviews>(NO_REVIEWS);
  // The congratulation's button: to the Done tab, where each review sits under
  // the room and morning it is about, and down to the first of them. After a
  // frame, so the tab has rendered them to scroll to.
  const readReviews = () => {
    setShiftTab("done");
    requestAnimationFrame(() =>
      document.querySelector("[data-guest-review]")?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };
  // How far back the history reaches. Not all time by default: someone two years
  // in would load hundreds of rows to check last week. Not three weeks either —
  // this is the tab people check their pay against, and a pay cycle is longer
  // than that. Eight weeks covers a couple of cycles, and "Show earlier" widens
  // it a season at a time for anyone reconciling further back.
  const [daysBack, setDaysBack] = useState(56);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [form, setForm] = useState({ identifier: "", code: "" });
  const [draft, setDraft] = useState({ date: todayKey, h: "", m: "", report: "", rooms: "" });
  const [editingId, setEditingId] = useState<string | null>(null);
  // True when a code that USED to work has just been rejected — almost always
  // because the host regenerated it. Worth distinguishing: to someone who has
  // signed in fine for weeks, "doesn't match" reads as their own typo, and they
  // retype it rather than asking for the new one.
  const [wasRevoked, setWasRevoked] = useState(false);
  // Signing out of TiMag costs a password you know. Signing out of HERE costs a
  // code Anh-Tuan issues — and the code is remembered precisely so nobody has to
  // keep it. One stray tap on a header pill therefore strands somebody until a
  // human answers a text, which is worth a question first.
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  // Bumped to re-run the auto sign-in with credentials we chose to KEEP after a
  // connection failure. Without it the effect, keyed only on `creds`, would never
  // fire again — leaving somebody holding a valid code on a screen with no way
  // to use it short of reloading the browser, which is not an instinct anyone
  // has on a phone.
  const [retryTick, setRetryTick] = useState(0);
  // In flight right now. Submitting hours had no busy state at all, and the row
  // it creates lands BELOW the fold on a phone — so on a slow connection the
  // screen looked identical before and after the tap, and the natural response
  // was to tap again. For a cleaner the database refuses the second one (a
  // cleaner's claims are unique per day); for office staff it does not, because
  // that index is partial on `cleaner`. So the duplicate was real, and it landed
  // in Anh-Tuan's queue for him to work out which of the two was meant.
  const [saving, setSaving] = useState(false);
  const [savingDate, setSavingDate] = useState<string | null>(null);
  // Said where the person is already looking, rather than left to be inferred
  // from a card further down the page. A new object each time so re-submitting
  // restarts the timer instead of silently reusing the old one.
  const [saved, setSaved] = useState<{ text: string } | null>(null);

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(null), 5000);
    return () => clearTimeout(t);
  }, [saved]);

  // Sign in from remembered credentials on arrival.
  //
  // ONLY workSignIn failing is evidence the code was revoked. The three fetches
  // after it used to share this chain's catch, so any one of them hiccupping —
  // a 500, a dropped connection, a phone with one bar — cleared the saved
  // credentials and told the worker their access code had been replaced. It had
  // not, and they went and asked Anh-Tuan for a new one that did not exist.
  //
  // That misfires hardest where this app is actually used: TiWork installs to
  // the home screen and precaches its shell, so the icon opens instantly inside
  // a house with no signal — the exact moment the follow-up fetches fail.
  useEffect(() => {
    if (!creds) return;
    setLoading(true);
    workSignIn(creds)
      .then((who) => {
        setMe(who);
        // Each fetch owns its own failure now. A missing list is a gap on the
        // screen; it is not grounds for throwing away a working session.
        return Promise.all([
          fetchMyEntries(creds)
            .then((list) => setEntries(list ?? []))
            .catch(() => {}),
          loadSchedule(creds),
          // Pay too. It was only fetched by reload(), which runs after LOGGING
          // something — so arriving at the screen showed the payments list with no
          // "still to come" or year to date above it, and the two figures people
          // actually open TiWork for appeared only once they had typed hours.
          fetchMyPay(creds).then(setPay).catch(() => {}),
          fetchMyReviews(creds).then(setMyReviews).catch(() => {}),
        ]);
      })
      .catch((err) => {
        const f = err as WorkSignInFailure;
        setError(f?.message ?? String(err));
        // Only an ANSWER from the server is evidence about the code. If we never
        // reached it, the saved credentials stay exactly where they are — see
        // WorkSignInFailure. Throwing them away on a dropped connection is how a
        // cleaner standing in the house with no bars ended up locked out of an
        // account that was never actually closed.
        if (f?.refused) {
          // 401 means the code itself was replaced — worth saying so, and worth
          // saying only then. A 403 (account ended, or on leave) is a different
          // conversation and the server already worded it.
          setWasRevoked(!!f.codeRejected);
          setCreds(null);
          localStorage.removeItem(CREDS_KEY);
        }
      })
      .finally(() => setLoading(false));
  }, [creds, retryTick]);

  const handleSignIn = () => {
    const next = { identifier: form.identifier.trim(), code: form.code.trim() };
    if (!next.identifier || !next.code) {
      setError("Pop in your email or phone, plus your code.");
      return;
    }
    setError("");
    setWasRevoked(false);
    setLoading(true);
    workSignIn(next)
      .then((who) => {
        setMe(who);
        localStorage.setItem(CREDS_KEY, JSON.stringify(next));
        setCreds(next);
      })
      .catch((err) => setError((err as WorkSignInFailure)?.message ?? String(err)))
      .finally(() => setLoading(false));
  };

  // Sign out exists for ONE reason: a shared phone. That is also the case it
  // used to handle worst — it cleared creds, me and entries and left `pay` and
  // `shifts` sitting in state. Signing in is two setState calls in one batch
  // (setMe, then setCreds), so the next person's name and avatar render
  // immediately while the previous person's rota and BALANCE are still on
  // screen, until the refetches land a second or two later. Cindy signs out,
  // Henry signs in, and Henry reads Cindy's wages under his own name.
  //
  // So everything belonging to a person goes, not just the credentials.
  const signOut = () => {
    localStorage.removeItem(CREDS_KEY);
    setCreds(null);
    setMe(null);
    setEntries([]);
    setShifts([]);
    setPay(null);
    // Their reviews and congratulation are theirs too — see above.
    setMyReviews(NO_REVIEWS);
    setShiftDraft({});
    setDraft({ date: todayKey, h: "", m: "", report: "", rooms: "" });
    setEditingId(null);
    setDaysBack(56);
    // Back to the screens a first arrival gets, so nothing about the last
    // person's session — which tab they were reading, how far back they had
    // widened their history — carries into the next.
    setView("work");
    setShiftTab("tolog");
    setError("");
    // The next person gets the same "open on a tab with something in it" pass
    // the first one did.
    autoTabbedRef.current = false;
    setShowSignOutConfirm(false);
    setForm({ identifier: "", code: "" });
  };

  // Two weeks ahead is all the plan worth showing; the past reaches back as far
  // as daysBack, which the guest can widen.
  const loadSchedule = (c: WorkCreds, back: number = daysBack) =>
    fetchMySchedule(c, {
      from: format(addDays(startOfToday(), -back), "yyyy-MM-dd"),
      to: format(addDays(startOfToday(), 14), "yyyy-MM-dd"),
    })
      .then(setShifts)
      .catch(() => {});

  const showEarlier = () => {
    if (!creds) return;
    const next = daysBack + 120;
    setDaysBack(next);
    loadSchedule(creds, next);
  };

  const reload = (c: WorkCreds) =>
    Promise.all([
      fetchMyEntries(c).then(setEntries).catch(() => {}),
      loadSchedule(c),
      fetchMyPay(c).then(setPay).catch(() => {}),
    ]);

  const submitShift = (shift: WorkShift) => {
    if (!creds) return;
    const hm = shiftDraft[shift.date] ?? { h: "", m: "" };
    const hours = hmToDecimal(hm.h, hm.m);
    if (!Number.isFinite(hours) || hours <= 0) {
      setError("How many hours? Anything above zero works.");
      return;
    }
    setError("");
    if (savingDate) return;
    setSavingDate(shift.date);
    addMyEntry(creds, { date: shift.date, hours, report: "" })
      .then(() => {
        setShiftDraft((d) => ({ ...d, [shift.date]: { h: "", m: "" } }));
        setSaved({ text: `Sent it — ${fmtDay(shift.date)}, ${formatHrMin(hours)}.` });
        return reload(creds);
      })
      .catch((msg) => setError(String(msg)))
      .finally(() => setSavingDate(null));
  };

  const submit = () => {
    if (!creds) return;
    const hours = hmToDecimal(draft.h, draft.m);
    if (!Number.isFinite(hours) || hours <= 0) {
      setError("How many hours? Anything above zero works.");
      return;
    }
    setError("");
    // The guard that matters most for office staff: the unique index protecting
    // cleaners from a double-tap is partial on `cleaner`, so it does not cover
    // them and nothing else would.
    if (saving) return;
    setSaving(true);
    const wasEditing = !!editingId;
    const action = editingId
      ? editMyEntry(creds, { id: editingId, date: draft.date, hours, report: draft.report })
      : addMyEntry(creds, { date: draft.date, hours, report: draft.report });
    action
      .then(() => {
        setSaved({
          text: `${wasEditing ? "Updated" : "Logged"} — ${fmtDay(draft.date)}, ${formatHrMin(hours)}. Anh-Tuan's up next.`,
        });
        setDraft({ date: todayKey, h: "", m: "", report: "", rooms: "" });
        setEditingId(null);
        return reload(creds);
      })
      .catch((msg) => setError(String(msg)))
      .finally(() => setSaving(false));
  };

  const remove = (id: string) => {
    if (!creds) return;
    deleteMyEntry(creds, id)
      .then(() => reload(creds))
      .catch((msg) => setError(String(msg)));
  };

  // "Done" must mean it HAPPENED, not that the date has passed. A visit is only
  // evidence of work once there are hours against it — recorded by the host or
  // claimed by the cleaner. A past assignment with neither is a plan that may
  // never have taken place: Henry was scheduled for the Cozy room on a day he
  // never came, and calling that "done" told him he had cleaned it.
  // Done means it HAPPENED — hours recorded by the host or claimed by the
  // cleaner. A past assignment with neither is not history, it is a rota entry
  // that may have come to nothing, which is how Henry ended up credited with a
  // room he never cleaned.
  const happened = (sh: WorkShift) => sh.recordedHours != null || sh.claim != null;

  const shiftsDone = useMemo(
    () =>
      shifts
        .filter((sh) => sh.date <= todayKey && happened(sh))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [shifts, todayKey],
  );
  // Feedback from the house they have not read yet. The Done tab says how many,
  // so it is found without opening every day (Cindy, 2026-10-09: the point is
  // that the cleaner actually hears how the visit went).
  const newFeedbackDates = useMemo(
    () => shiftsDone.filter((sh) => sh.feedback?.isNew).map((sh) => sh.date),
    [shiftsDone],
  );
  // Guests' reviews by cleaning JOB — the morning and the room — so each sits
  // under the room it is about. Room names are unique per house.
  const reviewsByJob = useMemo(() => {
    const m = new Map<string, MyReviews["reviews"]>();
    for (const r of myReviews.reviews) {
      const k = jobKey(r.cleanDate, r.roomName);
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return m;
  }, [myReviews]);
  // Seen once the Done tab is on screen. The New badges stay up for this visit
  // to the page — they are what drew the eye — and are gone next time.
  const seenSent = useRef(new Set<string>());
  useEffect(() => {
    if (!creds || view !== "work" || shiftTab !== "done") return;
    const fresh = newFeedbackDates.filter((d) => !seenSent.current.has(d));
    if (!fresh.length) return;
    fresh.forEach((d) => seenSent.current.add(d));
    markFeedbackSeen(creds, fresh);
  }, [creds, view, shiftTab, newFeedbackDates]);
  // Assigned, the day has passed, nothing logged. These are the ONLY days a
  // cleaner can put hours against — a claim has to name a day the business
  // scheduled, so there is no way to invent one. Leaving one alone is how you
  // say it never happened.
  // Two weeks, then it is dropped. An unlogged day is usually a plan that came
  // to nothing; keeping it forever means every cleaner accumulates phantoms.
  const logCutoff = format(addDays(startOfToday(), -14), "yyyy-MM-dd");
  const shiftsToLog = useMemo(
    () =>
      shifts
        .filter((sh) => sh.date <= todayKey && sh.date >= logCutoff && !happened(sh))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [shifts, todayKey, logCutoff],
  );
  const shiftsUpcoming = useMemo(
    () => shifts.filter((sh) => sh.date > todayKey).sort((a, b) => a.date.localeCompare(b.date)),
    [shifts, todayKey],
  );

  // Hours submitted and not yet ruled on.
  //
  // The Pay tab is built entirely from APPROVED work — /work/pay-summary filters
  // status: "approved" for both kinds, correctly, because nothing should be
  // counted as money until the host has agreed to it. But the consequence was
  // that logging a day changed nothing on the one screen that answers "where is
  // my money": same balance, same month, same year, until approval. The work
  // existed only as an amber pill on the other tab.
  //
  // Counted from `entries`, which /work/entries already returns UNWINDOWED for
  // both staff and cleaners, and which TiWork already fetches on sign-in
  // regardless of kind — for cleaners it was fetched and then thrown away, since
  // only the office-staff history rendered it.
  //
  // Hours, never dollars. approvedRate is frozen at approval and a cleaner's
  // work is billed at the rate in force on its own date, so pricing this from
  // today's me.payRate could quote a figure the host's screen contradicts — the
  // exact disagreement the pay-summary route goes out of its way to avoid. Hours
  // are a fact both sides already agree on.
  const pending = useMemo(() => {
    const subs = entries.filter((e) => e.status === "submitted");
    return {
      count: subs.length,
      hours: subs.reduce((sum, e) => sum + (e.hours || 0), 0),
      oldest: subs.reduce<string | null>(
        (min, e) => (!min || e.date < min ? e.date : min),
        null,
      ),
    };
  }, [entries]);

  // The history, in months.
  //
  // /work/entries returns EVERYTHING, unwindowed, so this list only ever grows —
  // a year in, checking last week meant scrolling past a hundred cards. Months
  // are the unit people already think in here: the Pay tab is organised by
  // month, and "how much did I do in July" is the question a long list makes
  // hardest to answer.
  //
  // Entries arrive sorted date-descending from the route, so each month's rows
  // are already newest-first and need no second sort — the same direction the
  // hours-by-date list now reads.
  const entriesByMonth = useMemo(() => {
    const map = new Map<string, WorkEntryType[]>();
    for (const e of entries) {
      const key = (e.date || "").slice(0, 7);
      const list = map.get(key);
      if (list) list.push(e);
      else map.set(key, [e]);
    }
    return [...map.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, items]) => ({
        month,
        items,
        hours: items.reduce((sum, e) => sum + (e.hours || 0), 0),
        // Collapsing must never bury something that still needs attention. A
        // waiting claim or one that was declined — with a note from Anh-Tuan
        // explaining why — would otherwise be invisible behind a folded header,
        // and the whole point of the header is that you can trust it.
        waiting: items.filter((e) => e.status === "submitted").length,
        rejected: items.filter((e) => e.status === "rejected").length,
      }));
  }, [entries]);

  // Only the newest month starts open. Kept as an override map rather than
  // seeded state so it needs no effect and cannot fight with entries arriving:
  // an untouched month simply falls back to the rule.
  const [openMonths, setOpenMonths] = useState<Record<string, boolean>>({});
  const isMonthOpen = (month: string, index: number) => openMonths[month] ?? index === 0;

  const shiftsFor = (tab: "tolog" | "done" | "upcoming") =>
    tab === "done" ? shiftsDone : tab === "upcoming" ? shiftsUpcoming : shiftsToLog;

  useEffect(() => {
    if (autoTabbedRef.current || shifts.length === 0) return;
    autoTabbedRef.current = true;
    if (shiftsToLog.length > 0) return;
    // What is coming before what is finished: a cleaner with nothing to log is
    // asking "when am I next in", not "what did I already do".
    if (shiftsUpcoming.length > 0) setShiftTab("upcoming");
    else if (shiftsDone.length > 0) setShiftTab("done");
  }, [shifts, shiftsToLog, shiftsUpcoming, shiftsDone]);

  // ── Signed out ────────────────────────────────────────────────────────────
  if (!me) {
    return (
      <div className="tibook-type flex min-h-[100dvh] flex-col items-center justify-center bg-gradient-to-b from-violet-50 via-white to-amber-50 px-4">
        <div className="w-full max-w-sm rounded-[28px] bg-white p-6 shadow-2xl shadow-violet-300/40">
          {/* The tool names itself first — this is the screen where somebody
              checks they opened the right app. The house and its promise follow
              as their own block. */}
          <h1 className="text-3xl font-black tracking-tight text-gray-900">TiWork</h1>
          <p className="text-xs font-bold uppercase tracking-widest text-violet-400">
            Your hours, your pay
          </p>
          <PromiseMark className="mt-4 rounded-3xl bg-gradient-to-br from-amber-100 to-orange-50 px-4 py-3" />
          <p className="mt-2.5 text-sm text-gray-500">
            Drop your hours, tell us what you got done.
          </p>

          {/* Credentials we KEPT because the server never answered. Without this
              the screen was indistinguishable from being signed out — same empty
              boxes — so somebody holding a perfectly good code would conclude it
              had stopped working and go asking for another. The whole point of
              keeping the code is lost if we don't say we kept it. */}
          {creds && (
            <div className="mt-4 rounded-3xl bg-amber-100 px-4 py-3.5">
              <p className="text-sm leading-relaxed text-amber-800">
                Your code is still saved — this one's the connection, not you. Nothing to
                retype.
              </p>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setRetryTick((t) => t + 1);
                }}
                disabled={loading}
                className="mt-3 w-full rounded-full bg-amber-500 py-2.5 text-sm font-bold text-white transition active:scale-95 disabled:opacity-50"
              >
                {loading ? "Trying…" : "Give it another go"}
              </button>
            </div>
          )}

          <label className="mt-5 block text-xs font-bold uppercase tracking-widest text-gray-400">
            Email or phone
          </label>
          <input
            value={form.identifier}
            onChange={(e) => setForm((f) => ({ ...f, identifier: e.target.value }))}
            placeholder="you@example.com"
            autoComplete="username"
            className="mt-1.5 w-full px-4 py-3 rounded-2xl border-2 border-gray-100 bg-gray-50 text-sm font-semibold transition focus:border-amber-400 focus:bg-white focus:outline-none"
          />

          <label className="mt-4 block text-xs font-bold uppercase tracking-widest text-gray-400">
            Access code
          </label>
          <input
            value={form.code}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
            onKeyDown={(e) => e.key === "Enter" && handleSignIn()}
            placeholder="the one from Anh-Tuan"
            autoComplete="one-time-code"
            className="mt-1.5 w-full px-4 py-3 rounded-2xl border-2 border-gray-100 bg-gray-50 text-sm font-semibold transition focus:border-amber-400 focus:bg-white focus:outline-none"
          />

          {error && <p className="mt-3 text-sm font-bold text-rose-500">{error}</p>}
          {wasRevoked && (
            <p className="mt-3 rounded-2xl bg-amber-100 px-4 py-3 text-sm font-medium leading-relaxed text-amber-900">
              That code got swapped out — text Anh-Tuan for the new one. Everything
              you've logged is still safe.
            </p>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={loading}
            className="mt-5 w-full rounded-full bg-gradient-to-r from-amber-500 to-orange-500 py-4 text-base font-extrabold text-white shadow-lg shadow-orange-500/40 transition active:scale-95 disabled:opacity-50"
          >
            {loading ? "…" : "Sign in"}
          </button>
        </div>
      </div>
    );
  }

  // ── Signed in ─────────────────────────────────────────────────────────────
  return (
    <div className="tibook-type flex min-h-[100dvh] flex-col bg-gradient-to-b from-violet-50 via-white to-amber-50">
      <header className="flex shrink-0 items-center gap-3 rounded-b-[28px] bg-white px-4 py-4 shadow-lg shadow-violet-200/40">
        {/* Their own face, the one the host picked for them in TiMag — the same
            avatar on both screens, so the person and the record are visibly the
            same person. */}
        <CleanerAvatar
          name={me.name}
          character={me.character}
          photo={me.photo}
          sizeClass="h-12 w-12"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xl font-black tracking-tight text-gray-900">Hey {me.name.split(" ")[0]} 👋</p>
          <p className="truncate text-xs font-bold uppercase tracking-wider text-violet-400">{me.title || "On the team"}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowSignOutConfirm(true)}
          className="shrink-0 rounded-full bg-gray-100 px-4 py-2 text-xs font-bold text-gray-500 transition active:scale-95"
        >
          Sign out
        </button>
      </header>

      {/* The promise sits ABOVE the hours and the pay, not only on the login
          screen a returning worker skips past with a saved code. Someone who
          stays signed in for months would otherwise never see it again. */}
      <div className="mx-auto w-full max-w-lg shrink-0 px-4 pt-3">
        <PromiseMark className="rounded-3xl bg-gradient-to-br from-amber-100 to-orange-50 px-4 py-3" />
      </div>

      <div className="mx-auto flex w-full max-w-lg shrink-0 gap-1 px-4 pt-3">
        {(["work", "pay"] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setView(v)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-full px-3 py-3.5 text-base font-extrabold transition active:scale-95 ${
              view === v
                ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-lg shadow-orange-500/40"
                : "bg-white text-gray-400 shadow-sm"
            }`}
          >
            {/* The calendar-check is the same mark TiMag's booking cards use for
                "on the calendar", so the two apps name the same idea the same
                way. */}
            {v === "work" ? (
              <FaRegCalendarCheck size={16} className="shrink-0" />
            ) : (
              <FaRegMoneyBillAlt size={17} className="shrink-0" />
            )}
            {/* "Your", not "My". Every other word on this screen speaks TO the
                person — "Your cleans", "Your code is still saved", "coming your way" —
                and the house motto they read here daily
                is "Your comfort. Our mission." Two labels in the other voice made
                the tabs read as a different app's, which is exactly the kind of
                small wrongness that makes someone doubt they are in the right
                place. */}
            {v === "work" ? "Your work" : "Your pay"}
          </button>
        ))}
      </div>

      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-3 px-4 py-3">
        {view === "work" && me.kind === "cleaner" && myReviews.praise && (
          <PraiseBanner
            praise={myReviews.praise}
            firstName={me.name.trim().split(/\s+/)[0]}
            onRead={readReviews}
          />
        )}

        {/* A cleaner's rota. Hours go against a turnover rather than a bare date:
            the host already knows which room was cleaned that morning, and
            asking someone to retype it invites a mismatch nobody can resolve
            afterwards. */}
        {view === "work" && me.kind === "cleaner" && (
          <div className="rounded-3xl bg-white p-4 shadow-lg shadow-violet-200/40">
            {/* Title on its own line, tabs on the next. Sharing one row left the
                three tabs a sliver of a phone screen to fit in, so they either
                truncated or scrolled — and the title has nothing to gain from
                the space it was taking from them. */}
            <p className="mb-2 text-xl font-black tracking-tight text-gray-900">Your cleans</p>
            {/* A cleaner could not see errors at all. Every setError in
                submitShift — the zero-hours guard, and the server's "You weren't
                scheduled that day" — was written to a string rendered only on the
                signed-out screen and inside the office-staff form. So Send simply
                did nothing, with no reason given, on the one screen a cleaner
                uses. Same for the confirmation. */}
            {error && <p className="mb-2 text-sm font-bold text-rose-500">{error}</p>}
            {saved && (
              <p className="mb-3 rounded-2xl bg-emerald-100 px-4 py-3 text-sm font-bold text-emerald-800">
                {saved.text}
              </p>
            )}
            <div className="mb-2">
              <div className="flex gap-1 overflow-x-auto rounded-full bg-gray-100 p-1">
                {(["tolog", "done", "upcoming"] as const).map((k) => {
                  const n = shiftsFor(k).length;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setShiftTab(k)}
                      className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-bold transition active:scale-95 ${
                        shiftTab === k ? "bg-white text-gray-900 shadow-md" : "text-gray-500"
                      }`}
                    >
                      {/* Waiting on you, already settled, not yet certain —
                          the shapes carry the same three states the words do. */}
                      {k === "tolog" ? (
                        <FaRegClock size={14} className="shrink-0" />
                      ) : k === "done" ? (
                        <FaRegCheckCircle size={14} className="shrink-0" />
                      ) : (
                        <FaRegCalendarAlt size={14} className="shrink-0" />
                      )}
                      {/* "To Do", not "To log". The tab already held today's
                          assignment -- the filter is `date <= today` -- so the
                          rooms to clean today were in here all along under a
                          name that described the paperwork rather than the
                          work. A cleaner opening TiWork in the morning is
                          asking what to do, not what to file. */}
                      {k === "tolog" ? "To Do" : k === "done" ? "Done" : "Coming up"}
                      {n > 0 && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-black ${
                            k === "tolog"
                              ? "bg-amber-400 text-amber-950"
                              : "bg-gray-200 text-gray-600"
                          }`}
                        >
                          {n}
                        </span>
                      )}
                      {k === "done" && newFeedbackDates.length > 0 && (
                        <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-black uppercase text-white">
                          {newFeedbackDates.length} new
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            {shiftsFor(shiftTab).length === 0 ? (
              <p className="py-3 text-center text-sm text-gray-400">
                {shiftTab === "tolog"
                  ? "Nothing to clean today, and every visit has its hours in 🎉"
                  : shiftTab === "done"
                    ? "Nothing logged in the last few weeks."
                    : "No plan up yet — Anh-Tuan will drop one soon."}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {/* Said before the rows, not after: a cleaner who reads these as
                    fixed will not expect the change when it comes. Cindy or
                    Anh-Tuan rearrange the week and share it later, so this is a
                    plan being shown, not a commitment being made. */}
                {shiftTab === "upcoming" && (
                  <p className="rounded-2xl bg-amber-100 px-4 py-3 text-sm font-semibold leading-relaxed text-amber-900">
                    Heads up — this is the plan, not a promise, so it can still shift.
                    Anh-Tuan or Cindy will let you know if it does.
                  </p>
                )}
                {shiftsFor(shiftTab).map((sh) => {
                  const claim = sh.claim;
                  const upcoming = sh.date > todayKey;
                  return (
                    <div
                      key={sh.date}
                      className={
                        upcoming
                          ? "flex flex-col gap-1.5 rounded-2xl border-2 border-dashed border-violet-200 bg-violet-50/60 px-3 py-2.5"
                          : "flex flex-col gap-1.5 border-b border-gray-100 pb-2 last:border-0 last:pb-0"
                      }
                    >
                      {/* One line that answers the whole day: when, how big, and
                          where the hours stand. The size was left to be counted
                          off the rows below, and the hours sat under them — so
                          the two things somebody scanning the list actually wants
                          were the two things they had to hunt for. */}
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                        <span className="text-base font-semibold text-gray-800">
                          {fmtDay(sh.date)}
                        </span>
                        {/* Today is a different job from the days below it: one
                            is rooms to clean, the rest are hours still to put
                            in. Same card, same form -- but a cleaner should not
                            have to work out which is which from the date. */}
                        {sh.date === todayKey && !upcoming && (
                          <span className="rounded-full bg-violet-600 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-white">
                            Today
                          </span>
                        )}
                        <span className="text-gray-300">&middot;</span>
                        <span className="text-sm font-semibold text-gray-500">
                          {sh.rooms.length} {sh.rooms.length === 1 ? "room" : "rooms"}
                        </span>
                        {claim ? (
                          <>
                            <span className="text-gray-300">&middot;</span>
                            <span
                              className={`rounded-full border px-3 py-1 text-xs font-black ${STATUS_STYLE[claim.status]}`}
                            >
                              {formatHrMin(claim.hours)} {STATUS_LABEL[claim.status].toLowerCase()}
                            </span>
                          </>
                        ) : sh.recordedHours != null ? (
                          <>
                            <span className="text-gray-300">&middot;</span>
                            {/* Already entered by Anh-Tuan in TiMag. Shown, not
                                editable: two people typing the same day is how
                                the two screens end up disagreeing. */}
                            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-black text-emerald-800">
                              {formatHrMin(sh.recordedHours)} already in
                            </span>
                          </>
                        ) : upcoming ? (
                          <>
                            <span className="text-gray-300">&middot;</span>
                            {/* How far off, not just that it is: "coming up"
                                said nothing the date did not (host,
                                2026-10-15). Both are yyyy-MM-dd days, so no
                                timezone gets between them. Red and bold:
                                in grey italic it read as switched off, when it
                                is the one thing on the line that is about to
                                need them (host, 2026-10-16). */}
                            <span className="text-sm font-bold text-red-600">
                              {(() => {
                                const n = differenceInCalendarDays(parseISO(sh.date), parseISO(todayKey));
                                return n === 1 ? "tomorrow" : `in ${n} days`;
                              })()}
                            </span>
                          </>
                        ) : null}
                      </div>
                      {/* One room per LINE, each with its own headcount.
                          Laid out in a row, the rooms and their counts sat in a
                          single band — badge, number, badge, number — and a
                          cleaner could not tell which room the number in the
                          middle belonged to. Two rooms expecting different
                          numbers of people is exactly when this matters, so the
                          pairing has to be unmistakable.

                          RoomBadge, not a chip of our own: a room is the same
                          colour everywhere in TiMag and TiBook, and a cleaner
                          who reads "Queen" as yellow on the calendar should not
                          meet a grey one here. */}
                      <div className="flex flex-col gap-1">
                        {/* An early check-in room goes to the top of the day
                            and gets an orange outline, so the room that has
                            to be done first is the first thing you see. A
                            stable sort, so the other rooms keep the order the
                            host gave them. */}
                        {/* And a late checkout goes to the BOTTOM: the guest
                            is still in the room, so the cleaner does every
                            other room first, and two late rooms go in the
                            order their guests leave (host, 2026-12-05). The
                            rooms are numbered, so the order reads as the
                            suggestion it is. */}
                        {[...sh.rooms]
                          .sort((a, b) => {
                            // Late wins over early: a room with its guest still
                            // in it cannot be cleaned first, whatever is
                            // arriving. TiMag's list orders it the same way.
                            const rank = (r: typeof a) => (r.lateCheckout ? 2 : r.earlyCheckin ? 0 : 1);
                            if (rank(a) !== rank(b)) return rank(a) - rank(b);
                            // Two early rooms: the guest due first, first.
                            if (rank(a) === 0) return compareEarlyCheckin(a.earlyCheckinAt, b.earlyCheckinAt);
                            if (!a.lateCheckout) return 0;
                            return (a.lateCheckoutMinutes ?? 24 * 60) - (b.lateCheckoutMinutes ?? 24 * 60);
                          })
                          .map((r, i) => (
                          <Fragment key={`${r.name}-${i}`}>
                          {/* The tag sits on its own line INSIDE the outline.
                              Beside the room and headcount it was wider than
                              what was left of a phone's width, and as a pill
                              that will not shrink it ran out past the box. */}
                          <div
                            className={`flex min-w-0 flex-col gap-1.5 ${
                              r.earlyCheckin
                                ? "rounded-xl border-2 border-orange-500 bg-orange-50 px-2 py-1.5"
                                : r.lateCheckout
                                  ? "rounded-xl border-2 border-blue-400 bg-blue-50 px-2 py-1.5"
                                  : r.specialRequest
                                  ? "rounded-xl border-2 border-teal-300 px-2 py-1.5"
                                  : r.returningGuest
                                  ? "rounded-xl border-2 border-amber-400 px-2 py-1.5"
                                  : ""
                            }`}
                          >
                          <div className="flex flex-wrap items-center gap-2">
                            {sh.rooms.length > 1 && (
                              <span className="text-sm font-bold tabular-nums text-gray-500">{i + 1}.</span>
                            )}
                            {/* Dashed red, as in TiMag's Plan: nobody is
                                booked in it tonight yet, so it is cleaned only
                                if the night sells. The server used to drop these
                                after 4pm Pacific, and TiWork showed fewer rooms
                                than TiMag (host, 2026-12-20). */}
                            <span className={r.likely ? "rounded-md outline-2 outline-dashed outline-red-500" : ""}>
                              <RoomBadge room={{ name: r.name, color: r.color }} rooms={sh.rooms} />
                            </span>
                            {r.likely && (
                              <span className="text-xs font-semibold text-red-500">if the night before books</span>
                            )}
                            {/* How many people arrive after this clean — asked
                                for by a cleaner, who sets out beds and towels for
                                a headcount and was otherwise texting to ask.
                                Spelled out rather than TiMag's bare "(2)": the
                                host reads that number beside a hundred others and
                                knows what it means, a cleaner meets it once a week
                                on a phone. Silent when nothing is booked yet,
                                which is not the same as nobody coming. */}
                            <GuestFigures n={r.guests ?? 0} />
                            <SofaBedTag on={r.sofaBed} />
                          </div>
                          {r.earlyCheckin && (
                            <div>
                              {/* By when, the hour the host picked (host,
                                  2026-12-19): the room is your first job AND
                                  has a deadline. "clean first" alone when
                                  nobody has said the hour. */}
                              <EarlyCheckinTag
                                on
                                wrap
                                label={
                                  earlyCheckinLabel(r.earlyCheckinAt)
                                    ? `Early check-in · ready by ${earlyCheckinLabel(r.earlyCheckinAt)}`
                                    : "Early check-in · clean first"
                                }
                              />
                            </div>
                          )}
                          {/* Snacks for a returning guest, INSIDE the room's
                              outline like the early check-in, so it is plain
                              which room gets the bag (host, 2026-12-18: "very
                              important for the cleaners"). */}
                          {r.returningGuest && (
                            <div>
                              <SnacksTag on />
                            </div>
                          )}
                          {/* When to start, not only that it is late: the
                              hour the host wrote down, or "last" when nobody
                              did. */}
                          {r.lateCheckout && (
                            <div>
                              <span className="inline-block rounded-md bg-blue-600 px-2 py-0.5 text-sm font-bold text-white">
                                🕐 Late checkout ·{" "}
                                {r.lateCheckoutAt ? `start after ${r.lateCheckoutAt}` : "clean this room last"}
                              </span>
                            </div>
                          )}
                          {/* The guest's own request, in the host's words,
                              INSIDE the room's outline and named for it. As a
                              loose line under the room it sat between Cute and
                              Cozy, and the cleaner could not tell which room
                              it was for (host, 2026-11-24). */}
                          <SpecialRequestTag text={r.specialRequest} room={r.name} />
                          </div>
                          {/* What the guest who stayed after THIS clean of THIS
                              room said — under the room, not under the day. Hung
                              off the visit as a whole, a two-room morning showed
                              both reviews in a pile and the cleaner could not
                              tell which room each was about (Anh-Tri,
                              2026-10-16: "for each cleaning job … display the
                              review if there is any"). */}
                          {(reviewsByJob.get(jobKey(sh.date, r.name)) ?? []).map((rv) => (
                            <div key={rv.id} data-guest-review className="scroll-mt-24 pl-2">
                              <ReviewQuote review={rv} />
                            </div>
                          ))}
                          </Fragment>
                        ))}
                        {/* Extra jobs on top of the rooms, each on its own line
                            like a room, with a bold violet "+" badge. A plain
                            "Also: Windows" line under the rooms was easy to read
                            past (the host, 2026-10-07), and a job missed on the
                            day is the very surprise this is here to prevent. */}
                        {/* Magenta: no room is that colour (Chill is purple, Cozy
                            blue), so an extra never reads as one more room. The
                            host's note — where, or what exactly — sits beside it. */}
                        {(sh.extras ?? []).map((job) => (
                          <div key={job.name} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="inline-flex items-center gap-1 rounded-md bg-fuchsia-600 px-2 py-0.5 text-sm font-bold text-white shadow-sm">
                              <HiPlusCircle aria-hidden className="h-4 w-4 shrink-0" />
                              {job.name}
                            </span>
                            {/* Wraps, and keeps the host's line breaks: notes
                                run to several lines now (up to 500 characters). */}
                            <span className="min-w-0 whitespace-pre-line break-words text-sm font-semibold text-fuchsia-700">{job.note || "extra job"}</span>
                          </div>
                        ))}
                      </div>
                      {/* Only what is still to be DONE about the day lives down
                          here — the boxes for hours not yet sent, and anything
                          Anh-Tuan wrote back. A day already settled says so on
                          the line above and needs no second row. */}
                      <div className="flex flex-wrap items-center gap-2 empty:hidden">
                        {!claim && sh.recordedHours == null && !upcoming && (
                          <>
                            {/* Hours and minutes, never a decimal. Nobody
                                works 1.58 hours. */}
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              placeholder="hrs"
                              value={(shiftDraft[sh.date] ?? { h: "", m: "" }).h}
                              onChange={(ev) =>
                                setShiftDraft((d) => ({
                                  ...d,
                                  [sh.date]: {
                                    ...(d[sh.date] ?? { h: "", m: "" }),
                                    h: ev.target.value,
                                  },
                                }))
                              }
                              className="w-16 px-2 py-2 text-center rounded-2xl border-2 border-gray-100 bg-gray-50 text-sm font-semibold transition focus:border-amber-400 focus:bg-white focus:outline-none"
                            />
                            <span className="text-sm text-gray-400">h</span>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              max={59}
                              placeholder="min"
                              value={(shiftDraft[sh.date] ?? { h: "", m: "" }).m}
                              onChange={(ev) =>
                                setShiftDraft((d) => ({
                                  ...d,
                                  [sh.date]: {
                                    ...(d[sh.date] ?? { h: "", m: "" }),
                                    m: ev.target.value,
                                  },
                                }))
                              }
                              className="w-16 px-2 py-2 text-center rounded-2xl border-2 border-gray-100 bg-gray-50 text-sm font-semibold transition focus:border-amber-400 focus:bg-white focus:outline-none"
                            />
                            <span className="text-sm text-gray-400">m</span>
                            <button
                              type="button"
                              onClick={() => submitShift(sh)}
                              disabled={
                                !!savingDate ||
                                !(shiftDraft[sh.date]?.h || shiftDraft[sh.date]?.m)
                              }
                              className="rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2 text-xs font-bold text-white shadow-md shadow-emerald-500/40 transition active:scale-95 disabled:opacity-40"
                            >
                              {savingDate === sh.date ? "Sending…" : "Send it"}
                            </button>
                          </>
                        )}
                        {shiftTab === "tolog" && (
                          <span className="w-full text-sm text-gray-500">
                            Didn't work this one? Just leave it — Anh-Tuan will clear it.
                          </span>
                        )}
                        {claim?.hostNote && (
                          <span className="w-full text-xs text-gray-500">
                            Anh-Tuan says: {claim.hostNote}
                          </span>
                        )}
                        {/* The house's word on this visit, from TiMag's Clean
                            screen. Teal: it is the house speaking, not the
                            work itself. */}
                        {sh.feedback && (sh.feedback.verdict || sh.feedback.text) && (
                          <div className="w-full rounded-xl bg-teal-50 px-3 py-2">
                            <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-teal-900">
                              <span>How your visit went{sh.feedback.verdict ? `: ${verdictLabel(sh.feedback.verdict)}` : ""}</span>
                              {sh.feedback.isNew && (
                                <span className="rounded-full bg-teal-600 px-2 py-0.5 text-[10px] font-black uppercase text-white">
                                  New
                                </span>
                              )}
                            </p>
                            {sh.feedback.text && (
                              <p className="mt-0.5 whitespace-pre-line text-sm text-teal-900/80">{sh.feedback.text}</p>
                            )}
                            {creds && (
                              <FeedbackReply
                                creds={creds}
                                date={sh.date}
                                reply={sh.feedback.reply ?? ""}
                                onSaved={(reply) =>
                                  setShifts((prev) =>
                                    prev.map((x) =>
                                      x.date === sh.date && x.feedback ? { ...x, feedback: { ...x.feedback, reply } } : x,
                                    ),
                                  )
                                }
                              />
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {shiftTab === "done" && shiftsDone.length > 0 && (
              <button
                type="button"
                onClick={showEarlier}
                className="mt-3 w-full rounded-full border-2 border-dashed border-gray-200 py-2.5 text-xs font-bold text-gray-400 transition active:scale-95"
              >
                Load more — showing the last {Math.round(daysBack / 7)} weeks
              </button>
            )}
          </div>
        )}
        {/* Pay — the host's Pay tab, from the worker's side.
            Deliberately the same layout and the same words: the two of them read
            these numbers to each other, and a figure that looks different on the
            two screens turns a two-minute conversation into an argument. */}
        {view === "pay" && pay && (() => {
          const days = pay.days ?? [];
          // Newest at the top. The route hands these over oldest-first, which put
          // the day you most likely came to check at the BOTTOM of a box that
          // scrolls — and left this list the only one on the page reading that
          // way, since Payments already arrives newest-first from cleanerPay.
          //
          // Same expression, same name as the host's panel in CleanersModal, which
          // has always shown them newest-first. The two of them read these rows to
          // each other, so scanning in opposite directions was one more way for
          // the same figures to feel like different figures.
          const daysNewestFirst = [...days].reverse();
          const payments = pay.payments ?? [];
          const opening = pay.openingPaid ?? 0;
          return (
          <div className="rounded-3xl bg-white p-4 shadow-lg shadow-violet-200/40">
            <div className="rounded-3xl bg-gradient-to-br from-emerald-400 to-teal-500 p-5 shadow-lg shadow-emerald-500/40">
              <div className="flex items-center justify-between gap-2">
                {/* "Owed" says nothing about direction — on the host's screen
                    it means "I owe them", and read from this side it can mean
                    the opposite. "Earned" would collide with the two earnings
                    figures below; what is distinct about this number is that it
                    has not been paid yet. */}
                <span className="text-sm font-bold text-white/90">Coming your way</span>
                <span className="text-4xl font-black tracking-tight text-white">
                  ${pay.owed.toFixed(2)}
                </span>
              </div>
              {/* What the money BUYS, not a lifetime subtraction — the same
                  sentence the host reads. */}
              <p className="mt-1 text-[13px] font-semibold text-white/80">
                {pay.owed > 0.5
                  ? `${formatHrMin(pay.unpaidHours ?? 0)} worked${
                      pay.unpaidSince
                        ? ` since ${format(parseISO(pay.unpaidSince), "MMM d")}`
                        : ""
                    }`
                  : "All squared up ✨"}
              </p>
            </div>

            {/* Directly under the balance, and deliberately NOT part of it. The
                green block is money the house has committed to; this is work it
                has not agreed to yet. Blending the two would overstate what is
                owed, which is the one number on this screen nobody may get
                wrong. */}
            {pending.count > 0 && (
              <div className="mt-3 rounded-3xl bg-amber-100 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-amber-900">
                    Waiting on Anh-Tuan
                  </span>
                  <span className="text-xl font-black text-amber-900">
                    {formatHrMin(pending.hours)}
                  </span>
                </div>
                <p className="mt-1 text-[13px] font-medium text-amber-800">
                  {pending.count} {pending.count === 1 ? "day" : "days"}
                  {pending.oldest
                    ? `, oldest ${format(parseISO(pending.oldest), "MMM d")}`
                    : ""}{" "}
                  — lands here once he approves
                </p>
              </div>
            )}

            {/* Beside the hours it prices, not in the greeting at the top: a
                rate only means something next to the work it is multiplied by. */}
            <div className="mb-1 mt-3 flex items-baseline justify-between gap-2">
              <p className="text-[12px] font-bold uppercase tracking-widest text-gray-400">
                {(() => {
                  try {
                    return format(parseISO(pay.monthLabel + "-01"), "MMMM");
                  } catch {
                    return pay.monthLabel;
                  }
                })()}{" "}
                — hours by day
              </p>
              <span className="shrink-0 text-[13px] text-gray-500">
                <span className="font-bold text-gray-800">{money(me.payRate)}</span>
                {me.payType === "hourly" ? "/hr" : "/2wk"}
              </span>
            </div>
            <div className="max-h-48 overflow-y-auto rounded-2xl bg-gray-50 p-3">
              {days.length === 0 ? (
                <p className="py-1 text-center text-[13px] text-gray-400">
                  No hours in yet this month
                </p>
              ) : (
                daysNewestFirst.map((d) => (
                  <div key={d.date} className="flex items-center gap-2 py-0.5 text-sm">
                    <span className="flex-1 text-gray-600">
                      {format(parseISO(d.date), "EEE M/d")}
                    </span>
                    <span className="text-gray-500">{formatHrMin(d.hours)}</span>
                    <span className="w-16 text-right font-semibold text-gray-800">
                      ${d.earned.toFixed(2)}
                    </span>
                  </div>
                ))
              )}
            </div>
            <div className="mt-1 flex items-center justify-between px-1 text-[13px] text-gray-400">
              <span>This month so far (gross)</span>
              <span className="font-semibold">${(pay.monthGross ?? 0).toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between px-1 text-[13px] text-gray-400">
              <span>{pay.year} so far</span>
              <span className="font-semibold">${(pay.earned ?? 0).toFixed(2)}</span>
            </div>

            {/* Your last six months: what was paid to you, and the hours you
                worked — asked for by the host for the team (2026-10-07). Two
                charts sharing a month, never one chart with two scales. */}
            {(pay.months ?? []).length > 0 && (
              <>
                <p className="mb-1.5 mt-4 text-[12px] font-bold uppercase tracking-widest text-gray-400">
                  Your last 6 months
                </p>
                <div className="flex flex-col gap-2">
                  <MonthlyBars
                    title="Paid to you"
                    rows={pay.months!.map((m) => ({ month: m.month, value: m.paid }))}
                    selected={chartMonth}
                    onSelect={setChartMonth}
                    color="bg-emerald-600"
                    show={(v) => `${v < 0 ? "−" : ""}$${Math.abs(v).toFixed(2)}`}
                  />
                  <MonthlyBars
                    title="Hours worked"
                    rows={pay.months!.map((m) => ({ month: m.month, value: m.hours }))}
                    selected={chartMonth}
                    onSelect={setChartMonth}
                    color="bg-sky-600"
                    show={(v) => formatHrMin(v)}
                  />
                </div>
              </>
            )}

            {(payments.length > 0 || opening > 0.005) && (
              <>
                <p className="mb-1.5 mt-4 text-[12px] font-bold uppercase tracking-widest text-gray-400">
                  Paid out
                </p>
                <div className="max-h-40 overflow-y-auto rounded-2xl bg-gray-50 p-3">
                  {/* One line per day paid, wages and tip side by side — the
                      same shape, columns and words as TiMag's Pay detail, which
                      this screen mirrors because the two people read these
                      figures to each other. A tip is stored as its own payment,
                      so listed one by one a single payday read as two (the host,
                      2026-10-07). The tip keeps its own column: a tip and a
                      payout look the same in a list of amounts, and only one of
                      them settles what was earned. */}
                  {/* One grid for the header and every row, its columns sized
                      to what is in them. They were fixed widths (w-16, w-14,
                      w-20) picked at 14px, and this screen sets type 1.2× — so
                      "Wed 10/12" broke over two lines, a $100 tip ran into the
                      earning beside it, and a minus sign was left on its own
                      line above "$12.00" (2026-10-12). Dates and amounts never
                      wrap now; only the note gives way, by truncating. On a
                      phone too narrow for even that (320px) the box scrolls
                      sideways rather than letting two numbers share a place. */}
                  <div className="grid grid-cols-[auto_minmax(auto,1fr)_auto_auto] items-center gap-x-2 gap-y-1 text-sm">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Paid</span>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Earning</span>
                  <span className="text-right text-[11px] font-semibold uppercase tracking-wide text-gray-400">Tip</span>
                  <span className="text-right text-[11px] font-semibold uppercase tracking-wide text-gray-400">Total</span>
                  {(() => {
                    const byDay = new Map<string, typeof payments>();
                    for (const p of payments) byDay.set(p.paidOn, [...(byDay.get(p.paidOn) ?? []), p]);
                    const amount = (p: (typeof payments)[number]) => (
                      <span key={p.id} className={`whitespace-nowrap font-semibold ${p.amount < 0 ? "text-red-600" : ""}`}>
                        {p.amount < 0 ? "−" : ""}${Math.abs(p.amount).toFixed(2)}
                      </span>
                    );
                    return [...byDay.entries()]
                      .sort(([x], [y]) => y.localeCompare(x))
                      .map(([paidOn, list]) => {
                        const notes = list.map((p) => p.note).filter(Boolean).join(" · ");
                        // What was handed over that day — earning and tip together,
                        // the one figure a cleaner counts in their hand (2026-10-07).
                        const total = list.reduce((n, p) => n + p.amount, 0);
                        return (
                          <Fragment key={paidOn}>
                            {/* The weekday under the date, small, as the note sits
                                under an amount. "Wed 10/12" on one line made the
                                date the widest column, and four columns at this
                                type size need ~290px — wider than the box on a
                                360 or 375px phone. */}
                            <span className="flex flex-col leading-tight">
                              <span className="whitespace-nowrap text-gray-600">{format(parseISO(paidOn), "M/d")}</span>
                              <span className="text-xs text-gray-400">{format(parseISO(paidOn), "EEE")}</span>
                            </span>
                            <span className="flex flex-col text-gray-900">
                              {/* Several earnings the same day stack, one per line,
                                  rather than wrapping into each other. */}
                              {list.filter((p) => !p.tip).map(amount)}
                              {/* w-0 min-w-full: the note takes the column's width
                                  but never sets it, so the amounts decide how
                                  narrow the column may go and the note truncates. */}
                              {notes && <span className="w-0 min-w-full truncate text-xs font-normal text-gray-400">{notes}</span>}
                            </span>
                            <span className="flex flex-col items-end text-violet-700">
                              {list.filter((p) => p.tip).map(amount)}
                            </span>
                            {/* Green: the money that reached the cleaner's hand. */}
                            <span className="whitespace-nowrap text-right font-bold text-emerald-600">
                              {total < 0 ? "−" : ""}${Math.abs(total).toFixed(2)}
                            </span>
                          </Fragment>
                        );
                      });
                  })()}
                  {/* Paid before itemised records began. Shown rather than
                      dropped: without it the payments listed add up to less than
                      what was really paid, and the balance looks wrong. */}
                  {opening > 0.005 && (
                    <>
                      {/* Across the first three columns, so "before this" does
                          not widen the date column for every row above it. */}
                      <span className="col-span-3 truncate text-gray-500">
                        before this <span className="text-xs text-gray-400">· no breakdown</span>
                      </span>
                      <span className="whitespace-nowrap text-right font-semibold text-gray-500">
                        ${opening.toFixed(2)}
                      </span>
                    </>
                  )}
                  </div>
                </div>
              </>
            )}

            <p className="mt-2 text-[11px] leading-relaxed text-gray-400">
              Just the record of your work, not the amount due. The number up top is what's
              actually coming your way — everything already paid is taken off.
            </p>
          </div>
          );
        })()}

        {/* Office staff only. A cleaner's hours attach to a day the business
            scheduled, in the list above — a free date box would let a cleaning
            be invented that was never on any rota. */}
        {view === "work" && me.kind === "staff" && (
        <div className="rounded-3xl bg-white p-4 shadow-lg shadow-violet-200/40">
          <p className="mb-3 text-xl font-black tracking-tight text-gray-900">
            {editingId ? "Fixing this one" : "Log a day"}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold uppercase tracking-widest text-gray-400">
                Which day
              </span>
              <input
                type="date"
                value={draft.date}
                max={todayKey}
                onChange={(e) => setDraft((d) => ({ ...d, date: e.target.value }))}
                className="px-3 py-2.5 rounded-2xl border-2 border-gray-100 bg-gray-50 text-sm font-semibold transition focus:border-amber-400 focus:bg-white focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-bold uppercase tracking-widest text-gray-400">
                How long
              </span>
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder="0"
                  value={draft.h}
                  onChange={(e) => setDraft((d) => ({ ...d, h: e.target.value }))}
                  className="w-16 px-2 py-2.5 text-center rounded-2xl border-2 border-gray-100 bg-gray-50 text-sm font-semibold transition focus:border-amber-400 focus:bg-white focus:outline-none"
                />
                <span className="text-sm text-gray-400">h</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={59}
                  placeholder="0"
                  value={draft.m}
                  onChange={(e) => setDraft((d) => ({ ...d, m: e.target.value }))}
                  className="w-16 px-2 py-2.5 text-center rounded-2xl border-2 border-gray-100 bg-gray-50 text-sm font-semibold transition focus:border-amber-400 focus:bg-white focus:outline-none"
                />
                <span className="text-sm text-gray-400">m</span>
              </div>
            </label>
          </div>
          <textarea
            rows={3}
            placeholder="What'd you work on? A couple of lines is plenty."
            value={draft.report}
            onChange={(e) => setDraft((d) => ({ ...d, report: e.target.value }))}
            className="mt-3 w-full resize-y px-4 py-3 rounded-2xl border-2 border-gray-100 bg-gray-50 text-sm font-semibold transition focus:border-amber-400 focus:bg-white focus:outline-none"
          />
          {error && <p className="mt-2 text-sm font-bold text-rose-500">{error}</p>}
          {/* Confirmation lives HERE, next to the button, not in the list below —
              on a phone that list starts past the fold, so the only proof the tap
              worked was a card you had to scroll to find. */}
          {saved && (
            <p className="mt-3 rounded-2xl bg-emerald-100 px-4 py-3 text-sm font-bold text-emerald-800">
              {saved.text}
            </p>
          )}
          <div className="mt-2 flex justify-end gap-2">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setDraft({ date: todayKey, h: "", m: "", report: "", rooms: "" });
                }}
                className="rounded-full px-4 py-2.5 text-sm font-bold text-gray-400 transition active:scale-95"
              >
                Never mind
              </button>
            )}
            <button
              type="button"
              onClick={submit}
              disabled={saving}
              className="rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-emerald-500/40 transition active:scale-95 disabled:opacity-50"
            >
              {saving ? "Saving…" : editingId ? "Save it" : "Send it"}
            </button>
          </div>
        </div>
        )}

        {/* History — a staff member's own submissions. A cleaner's work is the
            rota above, so this would repeat it. */}
        {view === "work" && me.kind === "staff" && (
        <div className="flex flex-col gap-2 pb-6">
          {loading && entries.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-400">One sec…</p>
          ) : entries.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-400">
              Nothing here yet — log your first day up top.
            </p>
          ) : (
            entriesByMonth.map((g, gi) => {
              const open = isMonthOpen(g.month, gi);
              return (
                <div key={g.month} className="flex flex-col gap-2">
                  {/* The header answers the month on its own, so a folded one is
                      still informative: how many days, how long, and whether
                      anything in there is unsettled. */}
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMonths((m) => ({ ...m, [g.month]: !open }))
                    }
                    aria-expanded={open}
                    className="flex w-full items-center gap-2 rounded-2xl bg-white px-4 py-3 text-left shadow-sm transition active:scale-[0.98]"
                  >
                    <FaChevronDown
                      size={12}
                      className={`shrink-0 text-gray-400 transition-transform ${
                        open ? "" : "-rotate-90"
                      }`}
                    />
                    <span className="text-sm font-bold text-gray-900">
                      {fmtMonth(g.month)}
                    </span>
                    <span className="text-xs text-gray-400">
                      {g.items.length} {g.items.length === 1 ? "day" : "days"} &middot;{" "}
                      {formatHrMin(g.hours)}
                    </span>
                    <span className="ml-auto flex shrink-0 items-center gap-1">
                      {g.waiting > 0 && (
                        <span
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-black ${STATUS_STYLE.submitted}`}
                        >
                          {g.waiting} pending
                        </span>
                      )}
                      {g.rejected > 0 && (
                        <span
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-black ${STATUS_STYLE.rejected}`}
                        >
                          {g.rejected} didn't count
                        </span>
                      )}
                    </span>
                  </button>

                  {open &&
                    g.items.map((e) => (
              <div key={e.id} className="rounded-3xl bg-white p-4 shadow-lg shadow-violet-200/40">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-gray-900">{fmtDay(e.date)}</span>
                  <span className="text-sm font-semibold text-gray-600">
                    {formatHrMin(e.hours)}
                  </span>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-black ${STATUS_STYLE[e.status]}`}
                  >
                    {STATUS_LABEL[e.status]}
                  </span>
                  {e.status === "approved" && e.approvedRate > 0 && (
                    <span className="ml-auto text-sm font-bold text-emerald-600">
                      {money(Math.round(e.hours * e.approvedRate * 100) / 100)}
                    </span>
                  )}
                </div>
                {e.report && (
                  <p className="mt-1.5 whitespace-pre-line text-sm text-gray-600">{e.report}</p>
                )}
                {e.hostNote && (
                  <p className="mt-2 rounded-2xl bg-gray-50 px-3 py-2 text-xs font-medium text-gray-500">
                    Anh-Tuan says: {e.hostNote}
                  </p>
                )}
                {/* Only an unreviewed day can be changed. Once it is approved the
                    figure has been counted, and editing it would quietly move
                    what is owed. */}
                {e.status === "submitted" && (
                  <div className="mt-2 flex gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(e.id);
                        const hm = decimalToHm(e.hours);
                        setDraft({ date: e.date, h: hm.h, m: hm.m, report: e.report, rooms: "" });
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="text-xs font-semibold text-gray-500 hover:text-gray-700"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(e.id)}
                      className="text-xs font-semibold text-red-400 hover:text-red-600"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
                    ))}
                </div>
              );
            })
          )}
        </div>
        )}

        {/* The worker's half of the promise, which the mark at the top states.
            Repeating the motto itself here would make it wallpaper.

            Said in terms of the work the reader ACTUALLY does. Office staff were
            being thanked for rooms they never clean — this line sat outside every
            me.kind branch — and a personal thank-you for somebody else's job is
            worse than no thank-you at all. */}
        <p className="pb-6 text-center text-xs leading-relaxed text-gray-400">
          {me.kind === "cleaner"
            ? "Every room you leave ready is how we keep that promise to our guests. You're the reason it works 🤍"
            : "Everything you do behind the scenes is how we keep that promise to our guests. You're the reason it works 🤍"}
        </p>
      </div>

      {/* Same shape as TiMag's log-out confirm, so the two apps ask the same
          question the same way — but it NAMES the cost instead of only asking.
          "Are you sure?" stops the stray tap and nothing else; the person who
          taps deliberately, tidying up at the end of a shift, says yes and is
          locked out just the same. What they do not know is that getting back
          in needs a code somebody else has to send them.

          The second line answers the question anyone hovering here is really
          asking. Until now the only place TiWork promised the hours survive was
          the revoked-code warning on the way back IN — which is too late to
          reassure the person deciding whether to leave. */}
      {showSignOutConfirm && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm">
          <div className="flex w-80 max-w-full flex-col gap-5 rounded-[28px] bg-white px-6 py-7 shadow-2xl">
            <div className="flex flex-col gap-1.5">
              <span className="text-2xl font-black tracking-tight text-gray-900">Sign out?</span>
              <span className="text-sm leading-relaxed text-gray-500">
                You'll need your code from Anh-Tuan to get back in. Your hours are safe
                either way — nothing disappears.
              </span>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowSignOutConfirm(false)}
                className="flex-1 rounded-full bg-gray-100 py-3.5 text-base font-bold text-gray-600 transition active:scale-95"
              >
                Stay signed in
              </button>
              <button
                type="button"
                onClick={signOut}
                className="flex-1 rounded-full bg-rose-500 py-3.5 text-base font-bold text-white shadow-lg shadow-rose-500/40 transition active:scale-95"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TiWork;
