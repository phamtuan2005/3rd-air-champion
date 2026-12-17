# TiLearn

A study and revision app for students: maths, physics and chemistry at school
level, plus Engineering Fundamentals, which bridges the gap between finishing
school (German Gymnasium or American high school) and the first year of an
engineering degree.

A student adds material in one of three ways: uploading a file (PDF, a photo of
notes or the board, or a text file), pasting notes, or naming a topic. For each
material TiLearn can make:

- **Summary**: the key ideas, formulas, terms and common mistakes.
- **Overview**: how the topics fit together, what to know first, and the order
  to revise in.
- **Quiz**: multiple-choice questions with an explanation for every answer.
- **Mock exam**: a timed paper in exam style, with a point-by-point mark scheme
  the student ticks off, and worked solutions.

A quiz and a mock exam remember where a student got to on that device: the
answers, the ticked mark scheme and the clock all survive a refresh or a trip
to another tab. That matters because making one is a paid request, so the saved
quiz is the thing worth coming back to — "Make a new one" charges for a fresh
one.

TiLearn works in **English and German**, switched with EN | DE in the top bar.
The choice is remembered, and a browser set to German starts in German. Claude
writes study material in the language chosen in the app, whatever language the
upload is in. Formulas render with KaTeX, including chemical equations.

Each subject also has a **formula sheet**: every formula for school and
first-year university work, grouped by topic, with what each symbol means and
the mistakes to watch for. Students can search it, link to a topic, and print
it. The sheets are written by hand, not generated, so they cost nothing to open.

The same sheet can be dealt out as **flashcards**: the name on the front, the
formula and its symbols on the back, one topic or the whole subject, shuffled.
At the end a student can go again with just the ones they missed. Nothing here
is generated either, so a revision session costs nothing however long it runs.

A run is kept as positions on the sheet rather than as the cards themselves, so
switching EN | DE partway through turns the card on screen and the rest of the
deck into the other language on the spot, without reshuffling, losing the place
or bringing back a card already answered.

Tapping a formula opens the longer version: where it comes from and how it is
derived step by step, what each symbol stands for and what it does to the
result, when the formula applies, what it is saying in a real situation, and
what people get wrong with it. Unlike the sheet itself this part is written by
Claude, so it is labelled as such. It belongs to the formula rather than to a
student, so it is written once per language and saved: the first person to ask
for it pays for it and every tap after that is free.

Every material also has a **workspace**, the Workspace tab on its page: the
document on one side and the student's own boards on the other, with a divider
to drag between them (on a phone, one side at a time). The document can be
zoomed (buttons, Ctrl + wheel, a trackpad or two-finger pinch), scrolled or
dragged around (the hand tool, or the middle mouse button with any tool), and
marked up with a pen, a highlighter, sticky notes, text boxes and an eraser.
Text boxes take maths, chemistry and units: a palette of buttons (fractions,
roots, Greek letters, reaction arrows, state symbols, scientific notation,
units) writes the LaTeX for students who do not know it, with a preview of how
it will look, and every button's output is checked to render in
[client/src/workspace/mathInput.test.ts](client/src/workspace/mathInput.test.ts).
The molecule tool draws a structure from its name: a student types an IUPAC
name ("propan-2-ol", or the German "Ethansäure") and gets the skeletal
formula with its molecular formula underneath. The structure comes from
OPSIN, a rule-based name parser (its public web service at the EBI), never
from Claude, and a name it cannot read is refused rather than guessed. A
German name is tried again in English, and a common name ("aspirin") is
looked up on PubChem; either way the student is shown the name it was read
as. A name with no position numbers where they matter ("ethanediol") draws
with a note to check it. Only the name is sent to those services, and each
name is looked up once and saved in `data/molecules/`. A molecule can be
drawn three ways: skeletal, as a Lewis structure (every atom and the lone
pairs, as dots in English and as bars in German, the way each country's
schools draw them), or as a simplified Lewis structure (groups like CH₃ and
OH with the bonds between them). It is dragged with the select tool and opens
on a tap. The lasso
picks marks up to move, recolour or delete them, and the ruler lies over the
page in true centimetres (for a PDF or pasted notes), turns, and makes a pen
stroke started along its edge perfectly straight. Pasted notes and text files
are laid out as an A4 page that scales with the zoom rather than reflowing, so
they take the same pen, notes and text boxes as a PDF and the marks stay on
their words; they can also be edited, as a copy that leaves the original the
summary and quiz were made from. The boards are mind maps, flow diagrams,
flashcard decks, tables, and paper (blank, lined, squared or dotted A4, written
on with the same pens, lasso and ruler as the document) that the student builds by hand, with maths in them like anywhere
else. Selecting text in the document puts an "Add to board" button next to it.
None of it is generated, so none of it costs anything: it is saved as the
student goes, to `workspace.json` in the material's folder, and undoes
separately on each side. The home page has a **Your notes** box for the
student's own documents, from any class or none: upload a file or paste notes
there, with no subject to pick, and it opens straight in its workspace (at
`/notes/<id>`). Such a document has a subject of `null`: it gets the
workspace but no summary, quiz or exam, because those are written for a
subject, and it stays out of the subject pages and the rest of the home page.
The box lists these documents and has one-click tiles to mark one up or start
a mind map, flow diagram or flashcard deck for it. Documents can be grouped into
folders (`folders.json` in the data folder; each document names its own
folder in `material.json`). A document added while a folder is open goes into
it, and deleting a folder keeps its documents, just outside any folder.

The top bar has **Subjects**, **Notes** and **Recent** menus beside the logo,
so nothing needs a scroll down the home page: each subject with its formula
sheet, practice and flashcards; all notes, each folder (which opens the notes
box on that folder) and the latest notes; and where the student left off plus
the newest materials.

TiLearn is its own project. It shares a repository with the TT House apps
(TiMag, TiBook, TiWork) but no code, data or history with them.

## Running it

You need Node 20 or newer.

```bash
npm install
cp server/.env.example server/.env   # then put your Claude API key in it
npm run dev                          # client on :5173, server on :3001
```

Open http://localhost:5173.

The app runs without a key: adding and browsing material works, but making
study material shows a message saying the server is not connected yet. To try
every page without a key, add a demo material with a ready-made summary,
overview, quiz and exam:

```bash
npm run seed:demo
```

## Checks

```bash
npm run typecheck
npm test
npm run build
```

## How it is put together

| Folder | What it is |
|---|---|
| `shared/` | Subjects, the shapes of a summary, overview, quiz and exam (Zod schemas), upload limits, and the quiz and exam scoring. Used by both sides, so they cannot drift apart. |
| `server/` | Express. Stores materials, checks uploads, and calls Claude. |
| `client/` | React + Vite. |

- **Claude calls** live in [server/src/generate.ts](server/src/generate.ts) and
  the prompts in [server/src/prompts.ts](server/src/prompts.ts). Each call uses
  `claude-opus-5` with structured outputs, so the reply always matches the
  schema in `shared/`. Refused requests fall back server-side to the model
  Anthropic recommends.
- **Formula sheets** live in [shared/src/formulas/](shared/src/formulas/), one
  file per subject, with the German versions in `de/`.
  [client/src/formulas.test.ts](client/src/formulas.test.ts) renders every
  formula in both languages with KaTeX, fails on a typo naming the formula, and
  fails if a formula has no German translation.
- **Languages**: every word of the interface is in
  [client/src/i18n/messages.ts](client/src/i18n/messages.ts); the German half
  is typed against the English, so a missing string fails the typecheck. The
  server's messages are in [server/src/messages.ts](server/src/messages.ts) and
  follow the `x-tilearn-language` header the client sends.
- **The logo** is drawn, not set in type, so it looks the same whatever font
  the system has. It exists twice: [client/src/components/Logo.tsx](client/src/components/Logo.tsx)
  for the topbar, which takes its colours from the theme, and
  [client/public/icon.svg](client/public/icon.svg) for the browser tab, which is
  loaded on its own and so carries its own copy of the palette. Change the
  shapes in one and change them in the other.
- **The workspace** lives in [client/src/workspace/](client/src/workspace/),
  its saved shape in [shared/src/workspace.ts](shared/src/workspace.ts). That
  shape is never sent to Claude, so unlike `study.ts` it can carry limits. PDFs
  are drawn with pdf.js, loaded only on the workspace page. Marks are stored as
  fractions of the page width, so they stay on the same words at any zoom.
- **Storage** is plain files under `server/data/`, one folder per material, and
  formula explanations under `server/data/explanations/`, filed by subject,
  topic and the English formula name.
  Everything that touches it goes through
  [server/src/store.ts](server/src/store.ts), so moving to a database later means
  changing that one file.
- **Cost**: each summary, overview, quiz or exam is one paid request. It is
  saved, and later visits read the saved copy. A new one is only requested when
  a student presses "Make a new one".

## Not built yet

- Accounts: every student currently sees every material.
- Hosting: it runs locally for now.
- The rest of the Engineering Fundamentals problem set: three of its eleven
  topics have problems (units and dimensions, fluid mechanics, thermodynamics
  and heat transfer — the ones a chemical engineer spends a first year in). The
  other eight are still empty, and `practiceSet()` leaves a sheet topic out when
  there is no set for it. Writing more means `shared/src/practice/engineering.ts`
  and its German half, then the counts in `client/src/labels.ts`.
- Flashcard results that outlive the session: how a student did is kept only
  for the current run, because it belongs to a student rather than to a browser
  and there are no accounts yet.
- More subjects: adding one to `SUBJECT_IDS` in `shared/src/subjects.ts` makes
  the typecheck name every other place that needs filling in — the formula
  sheet and its German translation, the practice sets, `SUBJECT_ICONS`, the
  counts in `client/src/labels.ts` and the tutor guidance in
  `server/src/prompts.ts`. Also give it a colour in `client/src/styles.css`
  (`.subject-<id>`, light and dark) and widen `chooseSubject` in
  `server/src/messages.ts`, neither of which the typecheck can catch.
