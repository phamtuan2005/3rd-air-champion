import axios from "axios";

const BACKEND_ENDPOINT = import.meta.env.VITE_BACKEND_ENDPOINT || "";

export type WorkStatus = "submitted" | "approved" | "rejected";

export interface WorkMe {
  id: string;
  // Which kind of worker signed in. Cleaners get a schedule; office staff log
  // free-standing days. Everything else about the screen is the same.
  kind: "staff" | "cleaner";
  name: string;
  title: string;
  hiredOn: string;
  payType: "hourly" | "biweekly";
  payRate: number;
  character: string; // the illustrated avatar the host assigned
  photo: string;
  paidAmount: number;
  payments: { amount: number; paidOn: string; note: string }[];
  host: string;
}

// One VISIT on a cleaner's rota — a day and the rooms done that day. Hours are
// claimed per visit, not per room: several rooms are cleaned in one trip and the
// business pays for the trip.
export interface WorkShift {
  date: string;
  // guests = how many people arrive in that room after the clean (the next
  // check-in, same rule as TiMag's Plan tab). null when nothing is booked yet.
  rooms: {
    name: string;
    color: string;
    guests?: number | null;
    // True when `guests` is what this room USUALLY takes rather than a booking:
    // nobody is booked for that day and the night is likely to sell. TiWork
    // words it as a likelihood; it must never be printed as a fact.
    guestsEstimated?: boolean;
    sofaBed?: boolean;
    // The arriving guest asked to get in early AND arrives on the day of this
    // clean, so this room has to be done first. The server leaves it false
    // for an early guest arriving on a later day; it changes nothing that
    // morning.
    earlyCheckin?: boolean;
    // When that guest arrives, "HH:mm" (util/earlyCheckin): the room must be
    // ready by then. "" if the host has not said.
    earlyCheckinAt?: string;
    // The arriving stay's special request, in the host's words. "" or absent
    // when there is none, or when the headcount is only an estimate.
    specialRequest?: string;
    // The arriving guest has stayed here before, so the cleaner puts out the
    // snacks. False when the headcount is only an estimate: nobody is booked
    // yet, so nobody can be welcomed back.
    returningGuest?: boolean;
    // The guest LEAVING this morning has a late checkout: clean this room
    // last. `lateCheckoutAt` is the hour read from the host's words ("1pm"),
    // "" when nobody wrote it down; the minutes order two late rooms.
    lateCheckout?: boolean;
    lateCheckoutAt?: string;
    lateCheckoutMinutes?: number | null;
    // Turns over only if tonight sells — TiMag's dashed chip.
    likely?: boolean;
  }[];
  // Extra jobs on this visit beyond its rooms (windows, baseboards…), by name:
  // the visit is longer than its rooms, and paid by the hours as always.
  extras?: { name: string; note: string }[];
  // The house's word on this visit, written in TiMag's Clean screen. isNew
  // until the worker has seen this wording; an edit makes it new again.
  // reply: the worker's own answer to it, when they have written one.
  feedback?: { verdict: "" | "great" | "good" | "fix"; text: string; isNew: boolean; reply?: string } | null;
  recordedHours: number | null;
  claim: {
    id: string;
    hours: number;
    status: WorkStatus;
    report: string;
    hostNote: string;
  } | null;
}

export interface WorkEntryType {
  id: string;
  date: string; // yyyy-MM-dd
  hours: number;
  report: string;
  status: WorkStatus;
  approvedRate: number;
  approvedOn: string;
  hostNote: string;
}

// Credentials travel with every call. TiWork has no session: staff have no TiMag
// login, so identity is proved per request rather than assumed — the same reason
// the routes sit outside the JWT gate.
export interface WorkCreds {
  identifier: string; // email or phone, whichever they have
  code: string;
}

const unwrap = (err: any, fallback: string) =>
  err?.response?.data?.error ?? fallback;

// WHY a sign-in failed, not merely that it did.
//
// Three outcomes need three different responses and TiWork could not tell them
// apart, because unwrap() flattens everything to a string and the status code is
// lost:
//
//   401 — the server answered and refused. The saved code is genuinely dead.
//   403 — answered, code fine, but the account is ended or on leave. Nothing to
//         re-enter; the server's own sentence is the only useful thing to say.
//   anything else, or no response at all — the server was never reached. The
//         saved code is almost certainly still good.
//
// Treating the last case like the first is expensive here. Anh-Tuan changes the
// access code RARELY, so a failed sign-in is far more often a phone with no
// signal than a rotation — and TiWork installs to the home screen and precaches
// its shell, so its icon opens instantly inside a house with no bars. The app
// was discarding a working code at exactly the moment it was least likely to be
// the problem, then sending the worker to ask for a replacement that did not
// exist.
export interface WorkSignInFailure {
  message: string;
  // The server replied and said no. False means we never got an answer, which
  // is not evidence about the code at all.
  refused: boolean;
  // A refusal of the CODE specifically (401), as opposed to an account that is
  // closed or paused (403). Only this one means "ask for the new code".
  codeRejected: boolean;
}

export const workSignIn = async (creds: WorkCreds): Promise<WorkMe> => {
  try {
    const res = await axios.post(`${BACKEND_ENDPOINT}/work/signin`, creds);
    return res.data;
  } catch (err: any) {
    const status = err?.response?.status;
    // A 5xx is the server falling over, not a judgement on the credentials.
    const refused = status === 401 || status === 403;
    const failure: WorkSignInFailure = {
      message:
        err?.response?.data?.error ??
        (status
          ? "Couldn't sign you in."
          : "Can't reach TiWork right now — check your connection and try again."),
      refused,
      codeRejected: status === 401,
    };
    throw failure;
  }
};

export const fetchMyEntries = async (creds: WorkCreds): Promise<WorkEntryType[]> => {
  try {
    const res = await axios.post(`${BACKEND_ENDPOINT}/work/entries`, creds);
    return res.data;
  } catch (err) {
    throw unwrap(err, "Couldn't load your hours.");
  }
};

export const fetchMySchedule = async (
  creds: WorkCreds,
  range: { from: string; to: string },
): Promise<WorkShift[]> => {
  try {
    const res = await axios.post(`${BACKEND_ENDPOINT}/work/schedule`, { ...creds, ...range });
    return res.data;
  } catch (err) {
    throw unwrap(err, "Couldn't load your schedule.");
  }
};

// The same shape the host's Pay tab works from, for one person.
export interface PaySummary {
  year: string;
  owed: number;
  unpaidHours: number;
  unpaidSince: string | null;
  monthLabel: string; // yyyy-MM
  days: { date: string; hours: number; earned: number }[];
  monthGross: number;
  paid: number; // all-time, the basis of the balance
  openingPaid: number; // paid before itemised records began
  payments: {
    id: string;
    amount: number;
    paidOn: string;
    note: string;
    // Money on TOP of wages, not a wage payment. computeCleanerPay has always
    // sent this; the type here did not have it, so TiWork could not see it and
    // a cleaner's tips looked like ordinary payouts on their own screen while
    // the host saw them marked.
    tip?: boolean;
  }[];
  hours: number; // year to date
  earned: number; // year to date
  paidThisYear: number;
  // The last six months, oldest first: paid to them that month (tips included,
  // by payday) and hours worked that month.
  months?: { month: string; paid: number; hours: number }[];
}

export const fetchMyPay = async (creds: WorkCreds): Promise<PaySummary> => {
  try {
    const res = await axios.post(`${BACKEND_ENDPOINT}/work/pay-summary`, creds);
    return res.data;
  } catch (err) {
    throw unwrap(err, "Couldn't load your pay.");
  }
};

export const addMyEntry = async (
  creds: WorkCreds,
  entry: { date: string; hours: number; report: string; rooms?: string[] },
): Promise<WorkEntryType> => {
  try {
    const res = await axios.post(`${BACKEND_ENDPOINT}/work/entry`, { ...creds, ...entry });
    return res.data;
  } catch (err) {
    throw unwrap(err, "Couldn't save that.");
  }
};

export const editMyEntry = async (
  creds: WorkCreds,
  entry: { id: string; date?: string; hours?: number; report?: string },
): Promise<WorkEntryType> => {
  try {
    const res = await axios.patch(`${BACKEND_ENDPOINT}/work/entry`, { ...creds, ...entry });
    return res.data;
  } catch (err) {
    throw unwrap(err, "Couldn't save that change.");
  }
};

export const deleteMyEntry = async (creds: WorkCreds, id: string) => {
  try {
    const res = await axios.delete(`${BACKEND_ENDPOINT}/work/entry`, {
      data: { ...creds, id },
    });
    return res.data;
  } catch (err) {
    throw unwrap(err, "Couldn't remove that.");
  }
};

// The worker's answer to the house's feedback on one of their visits. An empty
// text takes the reply back. Returns the reply as saved.
export const replyToFeedback = async (creds: WorkCreds, date: string, text: string): Promise<string> => {
  try {
    const res = await axios.post(`${BACKEND_ENDPOINT}/work/feedback/reply`, { ...creds, date, text });
    return res.data?.reply ?? "";
  } catch (err) {
    throw unwrap(err, "Couldn't send that reply.");
  }
};

// A guest's review of a stay this cleaner prepared — 4-5 stars, about the
// cleaning work, dated to the morning they cleaned the room. Which reviews,
// and why only those, is decided on the server (util/cleanerReviews.ts in the
// backend).
export interface CleanerReview {
  id: string;
  cleanDate: string; // yyyy-MM-dd, the morning they cleaned
  stayDate: string; // yyyy-MM-dd, the night the guest arrived
  roomName: string;
  roomColor: string;
  guestFirstName: string;
  stars: number;
  text: string;
  // The words, as written in `text`, that make it about the work.
  workWords: string[];
}

// Present when there has been a run of good reviews lately — the server's call.
export interface CleanerPraise {
  count: number;
  fiveStars: number;
  days: number;
}

export interface MyReviews {
  reviews: CleanerReview[];
  praise: CleanerPraise | null;
}

export const fetchMyReviews = async (creds: WorkCreds): Promise<MyReviews> => {
  try {
    const res = await axios.post(`${BACKEND_ENDPOINT}/work/reviews`, creds);
    return { reviews: res.data?.reviews ?? [], praise: res.data?.praise ?? null };
  } catch (err) {
    throw unwrap(err, "Couldn't load the guest reviews.");
  }
};

// The worker has read the house's feedback on these days, so it stops showing
// as New next time. Best effort: failing only means it reads New once more.
export const markFeedbackSeen = async (creds: WorkCreds, dates: string[]): Promise<void> => {
  if (!dates.length) return;
  await axios.post(`${BACKEND_ENDPOINT}/work/feedback/seen`, { ...creds, dates }).catch(() => {});
};
