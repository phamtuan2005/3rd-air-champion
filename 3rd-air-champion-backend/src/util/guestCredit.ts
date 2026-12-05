import Guest from "../model/guestSchema";

// A guest's credit: money the house owes them (Alaa's $25 for being moved from
// King and Queen to Chill, 2026-12-05).
//
// It belongs to the GUEST, not to a stay (host, 2026-12-05). The first version
// wrote it onto the guest's next stay by itself, and it landed on a stay he had
// already settled rather than the holds he was about to pay for. Now it is one
// amount on the guest record: TiBook shows it beside what they owe, and the
// host edits or removes it in TiMag — when it has been used, or was entered
// wrong.

export const guestCreditOf = async (guestId: string) => {
  const guest: any = await Guest.findById(guestId).select("credit creditNote").lean();
  if (!guest) return null;
  const credit = Number(guest.credit) || 0;
  return { credit, note: credit > 0 ? String(guest.creditNote ?? "") : "" };
};
