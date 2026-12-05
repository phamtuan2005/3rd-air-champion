import Guest from "../model/guestSchema";

// A guest's credits: money the house owes them (Alaa's $25 for being moved
// from King and Queen to Chill, 2026-12-05).
//
// They belong to the GUEST, not to a stay (host, 2026-12-05). The first version
// wrote credit onto the guest's next stay by itself, and it landed on a stay he
// had already settled rather than the holds he was about to pay for. Now each
// credit is an entry on the guest — amount, reason, the day given, used or
// not — kept after it is used, so the host can see every credit a guest has
// had. TiBook shows the total NOT yet used beside what the guest owes.

export interface CreditEntry {
  id: string;
  amount: number;
  note: string;
  givenOn: string;
  used: boolean;
  usedOn: string;
}

const toEntry = (c: any): CreditEntry => ({
  id: String(c._id),
  amount: Number(c.amount) || 0,
  note: String(c.note ?? ""),
  givenOn: String(c.givenOn ?? ""),
  used: !!c.used,
  usedOn: String(c.usedOn ?? ""),
});

// What is still owed: the credits not marked used, and their reasons.
export const unusedCredit = (credits: CreditEntry[]) => {
  const open = credits.filter((c) => !c.used && c.amount > 0);
  return {
    total: Math.round(open.reduce((s, c) => s + c.amount, 0) * 100) / 100,
    note: open.map((c) => c.note).filter(Boolean).join(" · "),
  };
};

export const guestCreditsOf = async (guestId: string) => {
  const guest: any = await Guest.findById(guestId).select("credits").lean();
  if (!guest) return null;
  // Newest first: the one the host is most likely to be looking for.
  const credits = ((guest.credits ?? []) as any[])
    .map(toEntry)
    .sort((a, b) => b.givenOn.localeCompare(a.givenOn));
  return { credits, unused: unusedCredit(credits).total };
};
