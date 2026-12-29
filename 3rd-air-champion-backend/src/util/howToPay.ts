import Host from "../model/hostSchema";
import type { PayWays } from "../shared/generated/util/payWays";
import { guestCreditsOf } from "./guestCredit";
import { addNights, houseToday } from "./houseNights";
import { loadHeldGuests } from "./payments";
import { samePhone } from "./stayCodeRules";

// What a guest owes and how to send it, for TiBook's Pay button (host,
// 2026-12-29: "On TiBook the guest should have a button that says pay").
//
// The amount comes from loadHeldGuests, the very list a payment is matched
// against when it arrives (util/settlePayment). A figure worked out in TiBook
// from the guest's rate missed the credit taken off when the server booked the
// stay: the text said $145, TiBook said $165, and a guest who paid what TiBook
// said would have waited for the host's tap over a total that did not match.

/** The host's ways to be paid, as the text and TiBook name them. */
export const payWaysOf = (host: { name?: string; phone?: string; venmoUsername?: string; venmoQr?: string }): PayWays => ({
  zellePhone: host.phone ?? "",
  zelleName: host.name ?? "",
  venmoUsername: host.venmoUsername ?? "",
  venmoQr: host.venmoQr ?? "",
});

export interface ToPay extends PayWays {
  /** What to send now. */
  total: number;
  /** Guest credit in that: taken off when booked, and any still unused. */
  credit: number;
  /** Money of theirs that arrived already and did not cover a stay. */
  received: number;
  /** Check-in days, yyyy-MM-dd, for the payment's note. */
  checkIns: string[];
}

const round = (n: number) => Math.round(n * 100) / 100;

/** null: nothing is held for this number. */
export const howToPay = async (hostId: string, phone: string, now = new Date()): Promise<ToPay | null> => {
  const host: any = await Host.findById(hostId).select("_id calendar name phone venmoUsername venmoQr").lean();
  if (!host) return null;
  const guest = (await loadHeldGuests(host, now)).find((g) => samePhone(g.phone, phone));
  // The stays TiBook shows as held: not the ones already over, which the host
  // settles with the guest in person.
  const today = houseToday(now);
  const stays = (guest?.stays ?? []).filter((s) => addNights(s.start, s.nights) > today);
  if (!guest || stays.length === 0) return null;

  const owed = stays.reduce((s, x) => s + x.owed, 0);
  const taken = stays.reduce((s, x) => s + (x.credit ?? 0), 0);
  // Credit is the guest's, not a stay's, and TiBook has always taken what is
  // unused off the total it asks for (host, 2026-12-05).
  const unused = Math.min((await guestCreditsOf(guest.id))?.unused ?? 0, owed);
  return {
    ...payWaysOf(host),
    total: round(Math.max(0, owed - unused - guest.partPaid)),
    credit: round(taken + unused),
    received: guest.partPaid,
    checkIns: stays.map((s) => s.start),
  };
};
