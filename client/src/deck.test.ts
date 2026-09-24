import { LANGUAGES, SUBJECT_IDS } from "@tilearn/shared";
import { formulaSheet } from "@tilearn/shared/formulas";
import { describe, expect, it } from "vitest";
import { cardsFrom, cardsOfTopic, deckFrom, shuffledKeys } from "./deck";

describe("cardsFrom", () => {
  it("deals every formula on the sheet, in the sheet's order", () => {
    for (const subject of SUBJECT_IDS) {
      const sheet = formulaSheet(subject, "en");
      const cards = cardsFrom(sheet);
      expect(cards.length, subject).toBe(sheet.reduce((sum, topic) => sum + topic.formulas.length, 0));
      expect(cards[0].formula, subject).toBe(sheet[0].formulas[0]);
    }
  });

  it("gives every card its own key", () => {
    for (const subject of SUBJECT_IDS) {
      const keys = cardsFrom(formulaSheet(subject, "en")).map((card) => card.key);
      expect(new Set(keys).size, subject).toBe(keys.length);
    }
  });

  /**
   * The one the whole approach rests on. A run is stored as keys and the cards
   * are looked up per render, so if a key meant a different formula in German
   * than in English, switching language mid-deck would silently swap the cards
   * around — and a student would see one they had already been through.
   */
  it("gives a formula the same key in both languages", () => {
    for (const subject of SUBJECT_IDS) {
      const [en, de] = LANGUAGES.map((language) => cardsFrom(formulaSheet(subject, language)).map((card) => card.key));
      expect(de, subject).toEqual(en);
    }
  });
});

describe("cardsOfTopic", () => {
  const cards = cardsFrom(formulaSheet("physics", "en"));

  it("keeps everything when no topic is picked", () => {
    expect(cardsOfTopic(cards, null)).toBe(cards);
  });

  it("keeps only the topic asked for", () => {
    const optics = cardsOfTopic(cards, "optics");
    expect(optics.length).toBeGreaterThan(0);
    expect(optics.every((card) => card.topicId === "optics")).toBe(true);
  });
});

describe("shuffledKeys", () => {
  const cards = cardsFrom(formulaSheet("physics", "en"));

  it("returns each key exactly once", () => {
    expect(shuffledKeys(cards).sort()).toEqual(cards.map((card) => card.key).sort());
  });

  it("does not disturb the sheet it was given", () => {
    const before = cards.map((card) => card.key);
    shuffledKeys(cards);
    expect(cards.map((card) => card.key)).toEqual(before);
  });
});

describe("deckFrom", () => {
  const en = cardsFrom(formulaSheet("physics", "en"));
  const de = cardsFrom(formulaSheet("physics", "de"));

  it("follows the order it is given, not the sheet's", () => {
    const order = [en[4].key, en[0].key, en[2].key];
    expect(deckFrom(order, en).map((card) => card.key)).toEqual(order);
  });

  // What the student actually asked for: hit DE mid-deck and the same cards,
  // in the same order, come back in German.
  it("gives the same run back in the other language", () => {
    const order = shuffledKeys(en).slice(0, 10);
    const german = deckFrom(order, de);
    expect(german.map((card) => card.key)).toEqual(order);
    // Same position on the sheet, different words on the card.
    const english = deckFrom(order, en);
    expect(german.map((card) => card.formula.name)).not.toEqual(english.map((card) => card.formula.name));
    expect(german.every((card) => card.topicName.length > 0)).toBe(true);
  });

  it("drops a key with no formula behind it rather than leaving a hole", () => {
    const order = [en[1].key, "gone#99", en[3].key];
    expect(deckFrom(order, en).map((card) => card.key)).toEqual([en[1].key, en[3].key]);
  });
});
