// GENERATED FILE — DO NOT EDIT.
//
// Copied from 3rd-air-champion-frontend/src/util/reminderMessage.ts by
// scripts/sync-cleaning-rule.js, so the apps and the backend answer this
// question with one piece of code instead of two that can disagree.
//
// Change the rule in the FRONTEND file and run `npm run build` (or
// `node scripts/sync-cleaning-rule.js`). Editing this copy is undone by
// the next build, and the drift test will fail in the meantime.

import { addDays, format } from "date-fns";
import { bookingType } from "./types/bookingType";
import { dayType } from "./types/dayType";

// The reminder text itself: the default template, how a template becomes a
// message, and which nights a message covers.
//
// Split out of reminderTemplate.ts (2026-12-11) so the backend can build the
// SAME message for the phone that texts reminders by itself
// (route/reminderPhoneRoute) — scripts/sync-cleaning-rule.js copies this file
// in. A second copy of the wording is how a guest would get one text from the
// To Do button and another from the phone. Nothing in here may touch the
// browser (localStorage, window): the backend runs it too. The browser-only
// part, where the template is saved, stays in reminderTemplate.ts.

// {{itinerary}} expands to the room for a single-room stay, or a night-by-night
// room breakdown when the guest's stay rolls across multiple rooms.
//
// {{houseRules}} belongs in the DEFAULT, not only in a saved template. The saved
// one lives in this browser's localStorage, so clearing site data or opening
// TiMag on another device falls back here — and a default without house rules
// meant guests silently stopped being told them, with nothing to indicate the
// message had changed. resolveTemplate drops the placeholder cleanly when no
// rules are set, so carrying it costs nothing.
export const DEFAULT_TEMPLATE =
  "Hello {{name}}, I would like to remind you that you will stay at TT House for {{stayDuration}} ({{startDate}}).\n{{itinerary}}\nThe main entrance door code is {{doorCode}}. Many thanks for staying at TT House. I wish you a pleasant stay!\n{{houseRules}}";

const parseLocal = (s: string) => new Date(s.split("T")[0] + "T00:00:00");

// One line per booking in the stay: date (or date range) + room + room code.
const itineraryLines = (chain: bookingType[]) =>
  chain.map((b) => {
    const start = parseLocal(b.startDate);
    const nights = b.duration || 1;
    const label =
      nights === 1
        ? format(start, "EEE MMM d")
        : `${format(start, "EEE MMM d")} – ${format(addDays(start, nights - 1), "EEE MMM d")}`;
    return `• ${label}: ${b.room.name}${b.room.roomCode ? ` (${b.room.roomCode})` : ""}`;
  });

const buildItinerary = (chain: bookingType[]) => {
  const first = chain[0];
  if (chain.length === 1) {
    return `Your room is ${first.room.name}${first.room.roomCode ? ` (${first.room.roomCode})` : ""}.`;
  }
  return `Your stay is in a different room each part of your visit:\n${itineraryLines(chain).join("\n")}\nEach new room is ready after 2 PM. If you head out earlier, feel free to leave your belongings — our cleaning team will happily move them to your next room for you.`;
};

export const resolveTemplate = (
  template: string,
  // A single booking, or the rolled-up chain of the guest's consecutive stays
  // across rooms (chain[0] = the arriving booking, the rest = later nights).
  bookingOrChain: bookingType | bookingType[],
  startDate: string,
  doorCode: string,
  airBnBName: string = "",
  airBnBAddress: string = "",
  houseRules: string = "",
  // Whether the template was saved by someone who could see {{houseRules}}
  // (loadTemplate). Decides what a missing placeholder means — see below.
  templateKnowsRules: boolean = false,
) => {
  const chain = Array.isArray(bookingOrChain) ? bookingOrChain : [bookingOrChain];
  const primary = chain[0];
  const totalNights = chain.reduce((sum, b) => sum + (b.duration || 1), 0);
  const stayDuration =
    totalNights === 1 ? "tomorrow night" : `${totalNights} nights, starting tomorrow`;

  let message = template
    // When there are no house rules, remove the placeholder along with the blank
    // line above it so the message doesn't end with stray newlines.
    .replace(/\n*\{\{houseRules\}\}/g, houseRules.trim() ? `\n\n${houseRules.trim()}` : "")
    .replace(/\{\{name\}\}/g, primary.guest.alias || primary.alias || primary.guest.name)
    .replace(/\{\{itinerary\}\}/g, buildItinerary(chain))
    .replace(/\{\{stayDuration\}\}/g, stayDuration)
    .replace(/\{\{duration\}\} \{\{nightWord\}\}, starting tomorrow/g, stayDuration)
    .replace(
      /\{\{duration\}\} \{\{nightWord\}\}/g,
      totalNights === 1 ? "tomorrow night" : `${totalNights} nights`,
    )
    .replace(/\{\{duration\}\}/g, String(totalNights))
    .replace(/\{\{nightWord\}\}/g, totalNights === 1 ? "night" : "nights")
    .replace(/\{\{startDate\}\}/g, startDate)
    .replace(/\{\{room\}\}/g, primary.room.name)
    .replace(/\{\{roomCode\}\}/g, primary.room.roomCode || "")
    .replace(/\{\{doorCode\}\}/g, doorCode)
    .replace(/\{\{airBnBName\}\}/g, airBnBName)
    .replace(/\{\{airBnBAddress\}\}/g, airBnBAddress.split("\n").join(", "));

  // Backward-compat: a multi-room stay under a template that has no
  // {{itinerary}} placeholder still gets the room-by-room breakdown appended,
  // so no room is ever left off the reminder.
  if (chain.length > 1 && !template.includes("{{itinerary}}")) {
    message += `\n\nYour room changes during the stay:\n${itineraryLines(chain).join("\n")}`;
  }

  // Same backward-compat for house rules. A template saved before the
  // placeholder existed lives in that browser's localStorage and overrides the
  // default forever, so fixing the default alone leaves every existing device
  // silently sending reminders with no rules — and each phone would have to be
  // reset by hand. Append them instead when the template has no placeholder.
  //
  // ...unless the template was saved by someone who could see the
  // placeholder and left it out. Anh-Tuan removed {{houseRules}} from his
  // template and the rules kept arriving (2026-10-01): this rule could not
  // tell an old template from an edited one. TEMPLATE_KNOWS_RULES_KEY now
  // tells them apart, and a deliberate removal stays removed.
  if (houseRules.trim() && !template.includes("{{houseRules}}") && !templateKnowsRules) {
    message += `\n\n${houseRules.trim()}`;
  }

  return message;
};

// Roll a stay forward across rooms: a guest thinks of consecutive nights in
// different rooms as ONE booking, so the reminder should cover this night plus
// every following night the same guest continues (into another room). Sending
// from the arriving booking covers the whole remaining stay; miss it and the
// next night's reminder still covers what's left.
//
// Moved here from the To Do list so the phone's reminder rolls the stay the
// same way the button does.
export const buildStayChain = (
  first: bookingType,
  monthMap: Map<string, dayType>,
): bookingType[] => {
  const chain: bookingType[] = [first];
  let current = first;
  for (let i = 0; i < 30; i++) {
    const lastNight = current.endDate.split("T")[0];
    const nextKey = format(addDays(new Date(lastNight + "T00:00:00"), 1), "yyyy-MM-dd");
    const next = monthMap
      .get(nextKey)
      ?.bookings.find(
        (b) =>
          b.room != null &&
          !b.reserved &&
          b.guest?.id === current.guest.id &&
          b.startDate.split("T")[0] === nextKey,
      );
    if (!next) break;
    chain.push(next);
    current = next;
  }
  return chain;
};
