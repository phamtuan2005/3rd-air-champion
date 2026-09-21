import type { FormulaExplanationItem, SubjectId } from "@tilearn/shared";
import { useEffect, useState } from "react";
import { api } from "../api";
import { useLanguage } from "../i18n";
import { Formula, Rich } from "./Rich";

type State =
  | { status: "loading" }
  | { status: "none" }
  | { status: "making" }
  | { status: "ready"; item: FormulaExplanationItem }
  | { status: "failed"; message: string };

/**
 * The longer explanation behind a formula on the sheet: where it comes from,
 * what every symbol does, and what it says in a real situation.
 *
 * Two rules shape this. The sheet costs nothing to open and has to stay that
 * way, so opening a formula only ever reads: the explanation is written on a
 * separate tap, and once written it is saved and shared, so nobody pays for the
 * same formula twice. And the formula above it is hand-written and checked,
 * while this is not, which is why the disclaimer says which half is which.
 */
export function FormulaExplanation({
  subject,
  topicId,
  englishName,
}: {
  subject: SubjectId;
  topicId: string;
  englishName: string;
}) {
  const { language, t } = useLanguage();
  const [state, setState] = useState<State>({ status: "loading" });

  // Language is a dependency because the two languages are two saved
  // explanations of the same formula, not one translated in the browser.
  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    api
      .formulaExplanation(subject, topicId, englishName)
      .then((item) => active && setState(item ? { status: "ready", item } : { status: "none" }))
      .catch((error: Error) => active && setState({ status: "failed", message: error.message }));
    return () => {
      active = false;
    };
  }, [subject, topicId, englishName, language]);

  async function explain() {
    setState({ status: "making" });
    try {
      setState({ status: "ready", item: await api.explainFormula(subject, topicId, englishName) });
    } catch (error) {
      setState({ status: "failed", message: (error as Error).message });
    }
  }

  if (state.status === "loading") {
    return <p className="muted small formula-explanation">{t.loading}</p>;
  }

  if (state.status === "making") {
    return (
      <div className="formula-explanation" aria-live="polite">
        <p className="small">{t.sheet.explaining}</p>
        <p className="muted small">{t.sheet.explainingTakes}</p>
      </div>
    );
  }

  if (state.status === "none" || state.status === "failed") {
    return (
      <div className="formula-explanation">
        <p className="muted small">{t.sheet.explainHint}</p>
        {state.status === "failed" && (
          <p className="notice notice-error" role="alert">
            {state.message}
          </p>
        )}
        <button type="button" className="button" onClick={explain}>
          {t.sheet.explain}
        </button>
      </div>
    );
  }

  const { in_short, symbols, derivation, conditions, in_context, pitfalls } = state.item.content;
  return (
    <div className="formula-explanation">
      <section>
        <h3>{t.sheet.inShort}</h3>
        <Rich>{in_short}</Rich>
      </section>

      {symbols.length > 0 && (
        <section>
          <h3>{t.sheet.whatTheSymbolsMean}</h3>
          <dl className="symbol-list">
            {symbols.map((symbol) => (
              <div key={symbol.symbol}>
                <dt>
                  <Rich inline>{`$${symbol.symbol}$`}</Rich>
                  <span className="symbol-name">{symbol.name}</span>
                  <span className="symbol-unit muted">
                    {symbol.unit ? <Rich inline>{`$${symbol.unit}$`}</Rich> : t.sheet.noUnit}
                  </span>
                </dt>
                <dd>
                  <Rich>{symbol.meaning}</Rich>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section>
        <h3>{t.sheet.whereItComesFrom}</h3>
        <Rich>{derivation.start}</Rich>
        {derivation.steps.length > 0 && (
          <ol className="derivation">
            {derivation.steps.map((step, index) => (
              <li key={index}>
                {step.maths && <Formula latex={step.maths} />}
                <Rich>{step.why}</Rich>
              </li>
            ))}
          </ol>
        )}
      </section>

      <Bullets title={t.sheet.whenItApplies} lines={conditions} />
      <Bullets title={t.sheet.inContext} lines={in_context} />
      <Bullets title={t.sheet.pitfalls} lines={pitfalls} />

      <p className="muted small formula-explanation-note">{t.sheet.explanationDisclaimer}</p>
    </div>
  );
}

function Bullets({ title, lines }: { title: string; lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <section>
      <h3>{title}</h3>
      <ul>
        {lines.map((line, index) => (
          <li key={index}>
            <Rich>{line}</Rich>
          </li>
        ))}
      </ul>
    </section>
  );
}
