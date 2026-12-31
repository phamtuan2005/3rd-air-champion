import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterAll, describe, expect, it, vi } from "vitest";
import { t, TiBookLanguageProvider } from "../contexts/TiBookLanguageContext";
import { askTT, AskTTContext, toTTRoom } from "./askTT";
import { summaryLines } from "./ttBooking";
import { roomType } from "./types/roomType";

// The nightly price (a range until 2026-12-31, the room's own rate since) is a
// line on screens a guest reads in any of TiBook's five languages. A line
// missing from one dictionary shows that guest English mid-page, and a slot
// lost in translation shows them no price at all — and neither fails a
// typecheck. So every price line is rendered in every language.

// Each line exactly as the code passes it to t(), with the slots it fills.
const RANGE_LINES: [string, Record<string, string>][] = [
  ["Prices are per night. Pick your dates and book.", {}],
  ["Your agreed prices are shown; the others are each room's own price.", {}],
  ["/ night", {}],
  ["This room is {range} a night. Pick your dates and book.", { range: "$55" }],
  ["These rooms are {range} a night. Pick your dates and book.", { range: "$55–$85" }],
  ["{room}: {range} a night.", { room: "Cozy", range: "$55" }],
  ["Prices a night:", {}],
  ["The price is {range} a night.", { range: "$55" }],
];

const renderIn = (lang: string) => {
  vi.stubGlobal("localStorage", { getItem: () => lang, setItem: () => {} });
  renderToString(createElement(TiBookLanguageProvider, null));
};
afterAll(() => {
  renderIn("en");
  vi.unstubAllGlobals();
});

const cozy: roomType = {
  id: "z",
  name: "Cozy",
  price: 55,
  roomCode: "1224#",
  active: true,
  airbnbUrl: "https://www.airbnb.com/rooms/1177648203505001777",
};
const ctx = (): AskTTContext => ({
  today: new Date(2026, 9, 2),
  rooms: [toTTRoom(cozy)],
  freeRoomsOn: () => [toTTRoom(cozy)],
  myRates: new Map(),
  hostFirstName: "Anh-Tuan",
  cancellationFullRefundDays: 14,
  cancellationHalfRefundDays: 7,
});

describe.each(["en", "de", "zh", "ko", "es", "vi"])("the nightly price in %s", (lang) => {
  it("has every line, translated, with its slots filled", () => {
    renderIn(lang);
    for (const [en, vars] of RANGE_LINES) {
      const shown = t(en, vars);
      expect(shown, en).not.toMatch(/\{\w+\}/);
      for (const v of Object.values(vars)) expect(shown, en).toContain(v);
      // Every language but English must have its own wording, not the fallback.
      if (lang !== "en") expect(shown, en).not.toBe(fallback(en, vars));
    }
  });

  it("is what TT says when a new guest asks the price, and in the booking read-back", () => {
    renderIn(lang);
    const said = askTT("how much is a room", ctx()).lines.join("\n");
    expect(said).toContain("$55");
    expect(said).not.toContain("$55–");
    expect(said).not.toMatch(/\{\w+\}/);
    const readBack = summaryLines(
      { id: 1, roomId: "z", dates: ["2026-10-10", "2026-10-11"], party: 1, name: "Mai", phone: "4085550123" } as Parameters<typeof summaryLines>[0],
      toTTRoom(cozy),
      ctx(),
    ).join("\n");
    expect(readBack).toMatch(/\$55(?![–\d])/);
    expect(readBack).not.toContain("$55–");
    expect(readBack).not.toMatch(/\{\w+\}/);
  });
});

// The English a line falls back to when a dictionary is missing it.
const fallback = (en: string, vars: Record<string, string>) => en.replace(/\{(\w+)\}/g, (_, k: string) => vars[k]);
