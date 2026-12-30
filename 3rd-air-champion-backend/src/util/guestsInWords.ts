// How many are coming, when the guest says so plainly (host, 2026-12-30: "Why
// it keep saying the alert does not say so", then "Fix it"). AirBnB's alert
// carries no number for a guest's message, and David had written "it will just
// be me".
//
// This is the ONE thing a guest's own words decide. Whether a stay goes in,
// which room and which nights come from AirBnB's title (util/airbnbAlertText).
//
// 0 for anything short of plain, and the stay goes in with 1 as before. A wrong
// number is worse than none: from three guests on the sofa bed is made up, and
// a count that looks known is a count nobody checks. So a question, a "maybe",
// somebody else mentioned beside the count, or two different numbers are all 0.

const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const N = String.raw`(\d{1,2}|one|two|three|four|five|six)`;
const toNumber = (s: string) => WORDS[s] ?? Number(s);
/** The most the booking takes (route/airbnbAlertHostRoute). More is not a party for one room. */
const MOST = 10;

// One person beside the guest, and any others whose mention leaves the count open.
const PARTNER = "wife|husband|partner|spouse|girlfriend|boyfriend|gf|bf|fianc[eé]e?|friend|sister|brother|mom|mum|mother|dad|father|son|daughter|cousin|coworker|co-worker|colleague|roommate";
const OTHERS = new RegExp(String.raw`\b(?:${PARTNER}|friends|sisters|brothers|parents|sons|daughters|cousins|coworkers|co-workers|colleagues|kids?|child|children|bab(?:y|ies)|infants?|toddlers?|teens?|teenagers?|famil(?:y|ies)|grand\w+|aunts?|uncles?|nephews?|nieces?|in-laws?)\b`);

// The people they are going to see are not staying here: "visiting my parents".
const VISITING = new RegExp(String.raw`\b(?:visit(?:ing)?|see(?:ing)?|meet(?:ing)?(?: with)?|pick(?:ing)? up|drop(?:ping)? off)\s+(?:(?:my|our|some|the|a|his|her|their|old)\s+)*(?:${PARTNER}|friends|sisters|brothers|parents|sons|daughters|cousins|coworkers|colleagues|kids?|child|children|family|grand\w+|aunts?|uncles?|nephews?|nieces?|in-laws?)\b(?:['’]s?)?`, "g");

// Not plain: a guess, a condition, a choice, another time, or people who come and go.
const OPEN = /\b(?:if|can|could|may|might|maybe|perhaps|possibly|probably|unless|whether|or|not|n[o']t|(?:is|are|was|were|wo|do|does|did)n['’]?t|was|were|last|before|previous(?:ly)?|usually|normally|used to|more|extra|another|additional|other|others|rest|third|then|later|first|mostly|most of|max(?:imum)?|up to|at least|sleeps?|fits?|allow(?:s|ed)?|listing)\b/;
// "Just me and John": a name is anybody's word, so what follows "and" has to be
// one of these for the count before it to stand.
const AND_SOMEBODY = /^\s*(?:,\s*)?(?:and|&|\+|plus|with)\s*(?!(?:i|we|i['’]\w+|we['’]\w+|will|would|are|am|is|have|need|plan|love|arriv\w+|visit\w*|stay\w*|look\w*|(?:a|my|our|one|1) (?:small |little )?(?:car|dog|cat|pet|suitcase|bag)s?)\b)\S/;
// Said anywhere, it leaves the whole message open.
const GROWS = new RegExp(String.raw`(?:\bplus\s+(?:one|1)\b|\+\s*1\b|\bbook(?:ed|ing)?\s+(?:\w+\s+){0,3}for\s+(?:my|our|his|her|their|someone|somebody|a)\b|\b(?:my|our)\s+guests?\b)|\b(?:join(?:s|ing|ed)?|(?:another|extra|additional|one more|${N} more|a third|maybe|or)\s+(?:${N}\s+)?(?:person|people|guests?|friends?|adults?|of us|${N})|${N}\s*(?:-|–|to|or)\s*${N}\s+(?:people|persons|guests?|adults?|of us))\b`);

const ALONE = [
  /\b(?:just|only)\s+(?:be\s+)?(?:me|myself)\b/,
  /\b(?:travel(?:l)?ing|coming|staying|arriving|visiting|be|here|there|am|i['’]?m)\s+(?:all\s+)?(?:alone|solo|by myself|on my own)\b/,
  /\bsolo\s+(?:travel(?:l)?er|trip|guest|stay)\b/,
];
const PAIR = [
  new RegExp(String.raw`\bmy\s+(?:${PARTNER})\s+(?:and|&|\+)\s+(?:i|me|myself)\b`),
  new RegExp(String.raw`\b(?:i|me|myself)\s*,?\s+(?:and|&|\+|plus)\s+my\s+(?:${PARTNER})\b`),
  new RegExp(String.raw`\b(?:travel(?:l)?ing|coming|arriving)\s+with\s+my\s+(?:${PARTNER})\b`),
  /\bboth of us\b/,
  /\bwe both\b/,
  /\bwe(?:['’]?re| are) a (?:married |young |quiet )*couple\b/,
];
const OF_US = new RegExp(String.raw`\b${N}\s+of\s+us\b`);
const PARTY = new RegExp(String.raw`\b(?:party|group|family)\s+of\s+${N}\b`);
const ADULTS = new RegExp(String.raw`\b${N}\s+adults?\b(?:\s*(?:,|and|&|\+|plus|with)?\s*${N}\s+(?:kids?|child|children)\b)?`);
// "2 people" alone could be anybody ("a meeting with 4 people"), so it counts
// only where the sentence is about the stay.
const PEOPLE = new RegExp(
  String.raw`(?:^|\b(?:it['’]?s|it is|it['’]?ll be|it will be|we['’]?re|we are|we['’]?ll be|we will be|there['’]?s|there is|there are|there['’]?ll be|there will be|just|only|total of|(?:booked|booking|reservation|reserved|room|stay) (?:is |was )?for))\s*(?:just |only |a total of )*${N}\s+(?:people|persons?|guests?|adults?)\b`,
);

/** The count in one sentence, 0 when it has none, NaN when it has one that is not plain. */
const inSentence = (said: string): number => {
  const s = said.replace(VISITING, " ");
  let rest = s;
  const counts = new Set<number>();
  const take = (re: RegExp, count: (m: RegExpMatchArray) => number) => {
    const m = rest.match(re);
    if (!m) return;
    counts.add(AND_SOMEBODY.test(rest.slice((m.index ?? 0) + m[0].length)) ? NaN : count(m));
    rest = rest.replace(m[0], " ");
  };
  for (const re of PAIR) take(re, () => 2);
  take(OF_US, (m) => toNumber(m[1]));
  take(PARTY, (m) => toNumber(m[1]));
  take(ADULTS, (m) => toNumber(m[1]) + (m[2] ? toNumber(m[2]) : 0));
  take(PEOPLE, (m) => toNumber(m[1]));
  // "Just me and my wife" is the two of them, said once, and taken above.
  if (!counts.size) for (const re of ALONE) take(re, () => 1);
  if (!counts.size) return 0;
  if (counts.size > 1 || OPEN.test(s) || OTHERS.test(rest)) return NaN;
  const [n] = counts;
  // "One of us arrives late" counts nobody.
  if (n === 1 && OF_US.test(s)) return NaN;
  return n >= 1 && n <= MOST ? n : NaN;
};

/** How many guests the guest's own message says are coming; 0 when it does not say so plainly. */
export const guestsInWords = (message: string): number => {
  const text = message.toLowerCase().replace(/\s*\n+\s*/g, ". ").replace(/[^\S\n]+/g, " ");
  if (GROWS.test(text)) return 0;
  const counts = new Set<number>();
  for (const said of text.match(/[^.!?;]+[.!?;]*/g) ?? []) {
    // Asking about a number is not giving one.
    if (said.includes("?")) continue;
    const n = inSentence(said.replace(/[.!;]+$/, "").trim());
    if (n) counts.add(n);
    else if (Number.isNaN(n)) return 0;
  }
  if (counts.size !== 1) return 0;
  const [n] = counts;
  // "Just me" from somebody who goes on about "we".
  return n === 1 && /\b(?:we|us)\b/.test(text) ? 0 : n;
};
