// Writes the explanation for every formula on every sheet that does not have
// one yet, in English and German, so the first student to tap a formula reads
// a saved copy instead of waiting on (and paying for) a fresh one. It goes
// through the same generator and store as the app's own route, so what it
// saves is exactly what a tap would have saved.
//
// Every explanation is a paid Claude request, so a plain run only counts what
// is missing and spends nothing; add --go to write them. Saved ones are always
// skipped (the sheet never changes, so there is nothing to remake), which
// also means a run stopped halfway picks up where it left off.
//
//   npm run explain:all -w server                      count what is missing
//   npm run explain:all -w server -- --go              write them all
//   npm run explain:all -w server -- --go --subject physics --language de
import { LANGUAGES, SUBJECT_IDS, isLanguage, isSubjectId, type FormulaKey } from "@tilearn/shared";
import { FORMULA_SHEETS, findFormula } from "@tilearn/shared/formulas";
import { config } from "../src/config.js";
import { ClaudeGenerator } from "../src/generate.js";
import { MaterialStore } from "../src/store.js";

// A few at a time: quicker than one by one, without tripping the API's rate
// limit and failing half the batch.
const CONCURRENCY = 4;

function option(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at === -1 ? undefined : process.argv[at + 1];
}

const go = process.argv.includes("--go");
const subjectArg = option("--subject");
const languageArg = option("--language");
if (subjectArg !== undefined && !isSubjectId(subjectArg)) {
  throw new Error(`--subject must be one of ${SUBJECT_IDS.join(", ")}`);
}
if (languageArg !== undefined && !isLanguage(languageArg)) {
  throw new Error(`--language must be one of ${LANGUAGES.join(", ")}`);
}
const subjects = subjectArg ? [subjectArg] : SUBJECT_IDS;
const languages = languageArg ? [languageArg] : LANGUAGES;

const store = new MaterialStore(config.dataDir);

const missing: FormulaKey[] = [];
let saved = 0;
for (const subject of subjects) {
  for (const topic of FORMULA_SHEETS[subject]) {
    for (const formula of topic.formulas) {
      for (const language of languages) {
        const key = { subject, topicId: topic.id, formula: formula.name, language };
        if (await store.getExplanation(key)) saved++;
        else missing.push(key);
      }
    }
  }
}

console.log(`${saved} already saved, ${missing.length} to write (data in ${config.dataDir}).`);
if (!go) {
  if (missing.length) console.log("Nothing was spent. Run again with --go to write them.");
  process.exit(0);
}
if (!process.env.ANTHROPIC_API_KEY) {
  console.warn("ANTHROPIC_API_KEY is not set; this only works if you signed in with `ant auth login`.");
}

const generator = new ClaudeGenerator();
const failed: { key: FormulaKey; error: unknown }[] = [];
let done = 0;

async function write(key: FormulaKey): Promise<void> {
  const label = `${key.subject}/${key.topicId}/${key.formula} [${key.language}]`;
  try {
    const found = findFormula(key.subject, key.topicId, key.formula, key.language)!;
    const content = await generator.explain({ subject: key.subject, language: key.language, ...found });
    await store.saveExplanation({ ...key, generatedAt: new Date().toISOString(), content });
    console.log(`${++done}/${missing.length} ${label}`);
  } catch (error) {
    failed.push({ key, error });
    console.error(`${++done}/${missing.length} FAILED ${label}: ${error instanceof Error ? error.message : error}`);
  }
}

const queue = [...missing];
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let key = queue.shift(); key; key = queue.shift()) await write(key);
  }),
);

console.log(`Wrote ${missing.length - failed.length}, ${failed.length} failed.`);
// The failures are still missing, so running again retries just those.
if (failed.length) process.exitCode = 1;
