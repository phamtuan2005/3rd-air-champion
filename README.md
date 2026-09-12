# TiLearn

A study and revision app for students, starting with maths, physics and
chemistry.

A student adds material in one of three ways: uploading a file (PDF, a photo of
notes or the board, or a text file), pasting notes, or naming a topic. For each
material TiLearn can make:

- **Summary**: the key ideas, formulas, terms and common mistakes.
- **Overview**: how the topics fit together, what to know first, and the order
  to revise in.
- **Quiz**: multiple-choice questions with an explanation for every answer.
- **Mock exam**: a timed paper in exam style, with a point-by-point mark scheme
  the student ticks off, and worked solutions.

Claude writes each one in the language of the material, so German worksheets
get German quizzes. Formulas render with KaTeX, including chemical equations.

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
- **Storage** is plain files under `server/data/`, one folder per material.
  Everything that touches it goes through
  [server/src/store.ts](server/src/store.ts), so moving to a database later means
  changing that one file.
- **Cost**: each summary, overview, quiz or exam is one paid request. It is
  saved, and later visits read the saved copy. A new one is only requested when
  a student presses "Make a new one".

## Not built yet

- Accounts: every student currently sees every material.
- Hosting: it runs locally for now.
- More subjects: add them to `shared/src/subjects.ts` and
  `server/src/prompts.ts`.
