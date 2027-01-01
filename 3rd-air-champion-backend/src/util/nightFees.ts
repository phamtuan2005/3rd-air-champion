import { loyaltyFee } from "../shared/generated/util/loyaltyDiscount";
import { nightPrice } from "../shared/generated/util/nightPrice";

// What a stay's nights cost beyond the one price a night it is stamped with.
//
// A booking carries ONE price, written on every night (bookDays): the guest's
// own rate, or the room's Fri–Sun one. What a night really costs is decided
// night by night (shared util/nightPrice), so the difference rides beside the
// price as per-STAY fees, each said for what it is and counted once.
//
// One place for both ways a stay is booked: by the server when a guest sends a
// request (util/autoBookRequest), and by the host adding it by hand in TiMag
// (resolver bookDays). They were priced apart until the host asked for the
// Mon–Thu price, and then for his own price on a night, on stays he adds by
// hand as well (2026-12-31: "Yes, use my price").

export const DEAL_FEE_LABEL = "Last-minute deal";
// The busy-night difference on a stay booked at the room's own rate: Mon–Thu
// nights cost the room's peakPrice (shared util/airbnbPrice; host, 2026-12-31:
// "Monday, Tue, Wed, Thurs peak, Friday, Sat, Sun low").
export const PEAK_FEE_LABEL = "Mon–Thu nights";
// What the nights the host priced above the stamped rate add, for a guest with
// no rate of their own (util/nightPrice; host, 2026-12-31).
export const SET_PRICE_FEE_LABEL = "Nights at a set price";

/** The rows worked out here, never typed: rebuilt whenever the nights are priced again. */
export const NIGHT_FEE_LABELS: readonly string[] = [PEAK_FEE_LABEL, SET_PRICE_FEE_LABEL, DEAL_FEE_LABEL];

export interface Fee {
  label: string;
  amount: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export const nightFees = (stay: {
  room: { price?: number | null; peakPrice?: number | null };
  /** yyyy-MM-dd, every night of the stay. */
  nights: string[];
  /** The prices the host set on this room, by night. */
  setOn: Map<string, number>;
  /** The guest's own rate for the room, or null. */
  ownRate: number | null;
  /** What the booking is stamped at on every night. */
  price: number;
  loyaltyPerNight: number;
}): { fees: Fee[]; loyalty: Fee | null } => {
  const { room, nights, setOn, ownRate, price, loyaltyPerNight } = stay;
  let peakOn = 0;
  let setUp = 0;
  let dealOff = 0;
  let dealNights = 0;
  for (const n of nights) {
    const p = nightPrice(room, n, setOn.get(n), ownRate, loyaltyPerNight);
    const over = p.rate - price;
    if (p.deal) dealNights += 1;
    // A deal on a Mon–Thu night can sit ABOVE the stamped Fri–Sun rate: $75 on
    // a night that is $85, on a stay stamped $68. It was worked out as money
    // off, came to less than nothing and was dropped, so the guest TiBook
    // showed $75 was booked at $68.
    if (p.deal && over < 0) dealOff -= over;
    else if (p.deal || p.raised) setUp += over;
    else peakOn += over;
  }
  const fees: Fee[] = [];
  if (round2(peakOn) > 0) fees.push({ label: PEAK_FEE_LABEL, amount: round2(peakOn) });
  if (round2(setUp) > 0) fees.push({ label: SET_PRICE_FEE_LABEL, amount: round2(setUp) });
  if (round2(dealOff) > 0) fees.push({ label: DEAL_FEE_LABEL, amount: -round2(dealOff) });
  // The loyalty discount on the other nights. A deal night already sells below
  // the guest's rate; both off the same night would be a discount on a discount.
  return { fees, loyalty: loyaltyFee(loyaltyPerNight, nights.length - dealNights) };
};
