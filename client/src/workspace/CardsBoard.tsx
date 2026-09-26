import type { CardsBoard as Cards, Flashcard } from "@tilearn/shared";
import { Plus, Shuffle, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Rich } from "../components/Rich";
import { shuffledKeys } from "../deck";
import { useLanguage } from "../i18n";
import { ICON_STROKE } from "../icons";
import { newId } from "./geometry";

interface Props {
  board: Cards;
  onChange: (next: Cards, key?: string | null) => void;
  /** A card just added from the document, to scroll to and write the back of. */
  focusCard: string | null;
}

/** A deck the student writes themselves: edit the cards, then test yourself on them. */
export function CardsBoard({ board, onChange, focusCard }: Props) {
  const { t } = useLanguage();
  const [practising, setPractising] = useState(false);
  const [newest, setNewest] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);

  const target = newest ?? focusCard;
  useEffect(() => {
    if (!target) return;
    const card = list.current?.querySelector<HTMLElement>(`[data-card="${target}"]`);
    card?.scrollIntoView({ block: "nearest" });
    // A new card starts on its front; one from the document already has a
    // front, so it starts on the back.
    card?.querySelectorAll<HTMLTextAreaElement>("textarea")[target === newest ? 0 : 1]?.focus();
  }, [target, newest]);

  function update(id: string, change: Partial<Flashcard>, key: string) {
    onChange({ ...board, cards: board.cards.map((c) => (c.id === id ? { ...c, ...change } : c)) }, key);
  }

  function add() {
    const card: Flashcard = { id: newId(), front: "", back: "" };
    onChange({ ...board, cards: [...board.cards, card] });
    setNewest(card.id);
  }

  if (practising) return <Practice cards={board.cards.filter((c) => c.front.trim())} onStop={() => setPractising(false)} />;

  return (
    <div className="cards-board">
      <div className="cards-head">
        <span className="muted small">{t.workspace.cardCount(board.cards.length)}</span>
        <button type="button" className="button" disabled={!board.cards.some((c) => c.front.trim())} onClick={() => setPractising(true)}>
          {t.workspace.practise}
        </button>
      </div>
      {board.cards.length === 0 && <p className="notice">{t.workspace.noCards}</p>}
      <ol ref={list} className="card-list">
        {board.cards.map((card, i) => (
          <li key={card.id} data-card={card.id} className="card card-edit">
            <span className="card-number muted small">{i + 1}</span>
            <label>
              <span className="small muted">{t.workspace.front}</span>
              <textarea
                value={card.front}
                rows={2}
                maxLength={4000}
                placeholder={t.workspace.frontPlaceholder}
                onChange={(e) => update(card.id, { front: e.target.value }, `front-${card.id}`)}
              />
            </label>
            <label>
              <span className="small muted">{t.workspace.back}</span>
              <textarea
                value={card.back}
                rows={2}
                maxLength={8000}
                placeholder={t.workspace.backPlaceholder}
                onChange={(e) => update(card.id, { back: e.target.value }, `back-${card.id}`)}
              />
            </label>
            <button
              type="button"
              className="icon-button"
              aria-label={t.workspace.deleteCard}
              title={t.workspace.deleteCard}
              onClick={() => onChange({ ...board, cards: board.cards.filter((c) => c.id !== card.id) })}
            >
              <Trash2 size={16} strokeWidth={ICON_STROKE} aria-hidden />
            </button>
          </li>
        ))}
      </ol>
      <button type="button" className="button-quiet add-card" onClick={add}>
        <Plus size={16} strokeWidth={ICON_STROKE} aria-hidden />
        {t.workspace.addCard}
      </button>
    </div>
  );
}

/**
 * The same run as the formula flashcards: turn it over, say whether you knew
 * it, and at the end go again with just the ones you missed. Kept only for
 * this run, like those.
 */
function Practice({ cards, onStop }: { cards: Flashcard[]; onStop: () => void }) {
  const { t } = useLanguage();
  const keyed = cards.map((c) => ({ key: c.id, card: c }));
  const [order, setOrder] = useState(() => shuffledKeys(keyed));
  const [at, setAt] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [knew, setKnew] = useState<Record<string, boolean>>({});
  const byId = new Map(cards.map((c) => [c.id, c]));
  const deck = order.map((id) => byId.get(id)).filter((c): c is Flashcard => !!c);

  function restart(ids: string[]) {
    setOrder(shuffledKeys(ids.map((key) => ({ key }))));
    setAt(0);
    setFlipped(false);
    setKnew({});
  }

  function answer(gotIt: boolean) {
    setKnew((k) => ({ ...k, [order[at]]: gotIt }));
    setFlipped(false);
    setAt((i) => i + 1);
  }

  const card = deck[at];
  const missed = order.filter((id) => knew[id] === false);

  return (
    <div className="cards-practice">
      <div className="cards-head">
        <button type="button" className="link-button" onClick={onStop}>
          {t.workspace.stopPractising}
        </button>
        {card && <span className="muted small">{t.flashcards.cardOf(at + 1, deck.length)}</span>}
        <button type="button" className="icon-button" onClick={() => restart(order)} title={t.flashcards.shuffle} aria-label={t.flashcards.shuffle}>
          <Shuffle size={16} strokeWidth={ICON_STROKE} aria-hidden />
        </button>
      </div>
      {card ? (
        <>
          <button type="button" className={`card flashcard${flipped ? " turned" : ""}`} onClick={() => setFlipped((f) => !f)} aria-live="polite">
            <span className="flashcard-name">
              <Rich inline>{card.front}</Rich>
            </span>
            {flipped ? (
              <span className="flashcard-back">
                <Rich>{card.back}</Rich>
              </span>
            ) : (
              <span className="flashcard-prompt muted small">{t.flashcards.turnOver}</span>
            )}
          </button>
          {flipped && (
            <div className="flashcard-actions">
              <span />
              <button type="button" className="button-quiet" onClick={() => answer(false)}>
                {t.flashcards.notYet}
              </button>
              <button type="button" className="button" onClick={() => answer(true)}>
                {t.flashcards.knew}
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="card flashcard-done">
          <p>
            <strong>{t.flashcards.done(deck.length - missed.length, deck.length)}</strong>
          </p>
          {missed.length === 0 && <p className="muted">{t.flashcards.allKnown}</p>}
          {missed.length > 0 && (
            <button type="button" className="button" onClick={() => restart(missed)}>
              {t.flashcards.againWithMissed(missed.length)}
            </button>
          )}
          <button type="button" className="button-quiet" onClick={() => restart(cards.map((c) => c.id))}>
            {t.flashcards.startOver}
          </button>
        </div>
      )}
    </div>
  );
}
