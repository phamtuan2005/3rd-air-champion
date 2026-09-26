import type { Formula, FormulaTopic } from "@tilearn/shared/formulas";

export interface DeckCard {
  /**
   * Where the formula sits on the sheet, rather than what it is called.
   *
   * Both language versions of a sheet hold the same topics in the same order
   * with the same formulas in the same order — formulas.test.ts fails if a
   * formula has no German entry — so a position means the same formula in
   * either language, and a name does not.
   */
  key: string;
  topicId: string;
  topicName: string;
  formula: Formula;
}

/** Every formula on a sheet, flattened into cards in the sheet's own order. */
export function cardsFrom(sheet: FormulaTopic[]): DeckCard[] {
  return sheet.flatMap((topic) =>
    topic.formulas.map((formula, i) => ({
      key: `${topic.id}#${i}`,
      topicId: topic.id,
      topicName: topic.name,
      formula,
    })),
  );
}

/** The cards of one topic, or all of them. */
export function cardsOfTopic(cards: DeckCard[], topicId: string | null): DeckCard[] {
  return topicId === null ? cards : cards.filter((card) => card.topicId === topicId);
}

/** A run's order: the keys, shuffled. Fisher-Yates, on a copy. */
export function shuffledKeys(cards: { key: string }[]): string[] {
  const keys = cards.map((card) => card.key);
  for (let i = keys.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [keys[i], keys[j]] = [keys[j], keys[i]];
  }
  return keys;
}

/**
 * The run's cards, looked up in whichever language the sheet is in now.
 *
 * This is why a run is stored as an order of keys rather than as the cards
 * themselves. A student who switches EN/DE halfway through a deck gets the rest
 * of it — and the card they are looking at — in the new language, without the
 * deck being reshuffled, their place being lost, or the ones they have already
 * been through coming round again.
 *
 * A key with nothing behind it is dropped rather than left as a hole, so a
 * sheet that has lost a formula since the run started shortens the deck instead
 * of rendering an empty card.
 */
export function deckFrom(order: string[], cards: DeckCard[]): DeckCard[] {
  const byKey = new Map(cards.map((card) => [card.key, card]));
  return order.flatMap((key) => {
    const card = byKey.get(key);
    return card ? [card] : [];
  });
}
