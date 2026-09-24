import { isSubjectId, subjectText, type SubjectId } from "@tilearn/shared";
import { formulaSheet } from "@tilearn/shared/formulas";
import { useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { Formula, Rich } from "../components/Rich";
import { cardsFrom, cardsOfTopic, deckFrom, shuffledKeys, type DeckCard } from "../deck";
import { useLanguage } from "../i18n";

export default function FlashcardsPage() {
  const { subject } = useParams();
  if (!isSubjectId(subject)) return <Navigate to="/" replace />;
  return <Flashcards key={subject} subject={subject} />;
}

const ALL = "all";

function Flashcards({ subject }: { subject: SubjectId }) {
  const { language, t } = useLanguage();
  const info = subjectText(subject, language);
  const sheet = useMemo(() => formulaSheet(subject, language), [subject, language]);
  const [topicId, setTopicId] = useState<string>(ALL);

  const all = useMemo(() => cardsFrom(sheet), [sheet]);
  const chosen = useMemo(() => cardsOfTopic(all, topicId === ALL ? null : topicId), [all, topicId]);

  /**
   * A run is an order of keys, never the cards themselves.
   *
   * The cards are then looked up in whatever language the sheet is in when it
   * comes to drawing them, so hitting EN/DE halfway through a deck turns the
   * card the student is looking at — and the rest of the run — into the other
   * language on the spot, with the shuffle, the place in the deck and the
   * answers so far all left alone.
   */
  const [order, setOrder] = useState<string[]>(() => shuffledKeys(chosen));
  const deck = useMemo(() => deckFrom(order, all), [order, all]);
  const [at, setAt] = useState(0);
  const [flipped, setFlipped] = useState(false);
  // Only for this run. Which formulas a student knows is worth keeping one day,
  // but it belongs to a student rather than to a browser, and there are no
  // accounts yet.
  const [knew, setKnew] = useState<Record<string, boolean>>({});
  const [runOf, setRunOf] = useState(topicId);

  // A new topic is a new run: carrying the old position into it would start a
  // student halfway through a deck they have not seen. Changing language is
  // not, which is the whole point of keeping the run as keys.
  if (runOf !== topicId) {
    // Reset during render rather than in an effect, so the new deck is the
    // first thing drawn instead of a frame of the old one.
    setRunOf(topicId);
    setOrder(shuffledKeys(chosen));
    setAt(0);
    setFlipped(false);
    setKnew({});
  }

  function restart(cards: DeckCard[]) {
    setOrder(shuffledKeys(cards));
    setAt(0);
    setFlipped(false);
    setKnew({});
  }

  function answer(gotIt: boolean) {
    setKnew((current) => ({ ...current, [order[at]]: gotIt }));
    setFlipped(false);
    setAt((i) => i + 1);
  }

  function back() {
    const previous = at - 1;
    setAt(previous);
    setFlipped(false);
    // The answer goes too: it is being asked again, so counting the old one
    // would mark a card the student is about to re-answer.
    setKnew((current) => {
      const next = { ...current };
      delete next[order[previous]];
      return next;
    });
  }

  const done = at >= deck.length;
  const missed = deck.filter((card) => knew[card.key] === false);
  const knewCount = deck.filter((card) => knew[card.key] === true).length;

  return (
    <div className={`subject-${subject} flashcards-page`}>
      <nav className="crumbs">
        <Link to="/">{t.subjects}</Link> / <Link to={`/${subject}`}>{info.name}</Link>
      </nav>
      <h1 className="subject-heading">{t.flashcards.title(info.name)}</h1>
      <p className="lede">{t.flashcards.lede}</p>
      <p className="muted small">{t.flashcards.fromTheSheet}</p>

      <div className="flashcard-tools">
        <label className="flashcard-topic">
          <span className="muted small">{t.flashcards.topic}</span>
          <select value={topicId} onChange={(e) => setTopicId(e.target.value)}>
            <option value={ALL}>{t.flashcards.allTopics}</option>
            {sheet.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.name} ({topic.formulas.length})
              </option>
            ))}
          </select>
        </label>
        <button className="button-quiet" onClick={() => restart(chosen)}>
          {t.flashcards.shuffle}
        </button>
      </div>

      {done ? (
        <div className="card flashcard-done">
          <span className="score-number">
            {knewCount}/{deck.length}
          </span>
          <p>{missed.length === 0 ? t.flashcards.allKnown : t.flashcards.done(knewCount, deck.length)}</p>
          <div className="actions">
            {missed.length > 0 && (
              <button className="button" onClick={() => restart(missed)}>
                {t.flashcards.againWithMissed(missed.length)}
              </button>
            )}
            <button className="button-quiet" onClick={() => restart(chosen)}>
              {t.flashcards.startOver}
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="muted small" aria-live="polite">
            {t.flashcards.cardOf(at + 1, deck.length)}
          </p>
          <div className="progress-bar" aria-hidden>
            <span style={{ width: `${(at / deck.length) * 100}%` }} />
          </div>

          <button
            type="button"
            className={flipped ? "card flashcard turned" : "card flashcard"}
            aria-expanded={flipped}
            onClick={() => setFlipped((f) => !f)}
          >
            <span className="pill">{deck[at].topicName}</span>
            <span className="flashcard-name">{deck[at].formula.name}</span>
            {flipped ? (
              <span className="flashcard-back">
                <Formula latex={deck[at].formula.latex} />
                {deck[at].formula.symbols && (
                  <span className="muted small">
                    <Rich>{deck[at].formula.symbols}</Rich>
                  </span>
                )}
                {deck[at].formula.note && (
                  <span className="formula-note small">
                    <Rich>{deck[at].formula.note}</Rich>
                  </span>
                )}
              </span>
            ) : (
              <span className="muted small flashcard-prompt">{t.flashcards.turnOver}</span>
            )}
          </button>

          <div className="flashcard-actions">
            {at > 0 ? (
              <button className="button-quiet" onClick={back}>
                {t.flashcards.back}
              </button>
            ) : (
              <span />
            )}
            {/* Marking a card turns it over first: answering "I knew it" without
                having looked is how a revision session quietly becomes useless. */}
            <button className="button-quiet" onClick={() => answer(false)} disabled={!flipped}>
              {t.flashcards.notYet}
            </button>
            <button className="button" onClick={() => answer(true)} disabled={!flipped}>
              {t.flashcards.knew}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
