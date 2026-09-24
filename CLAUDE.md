# TiLearn

A study and revision app for students: maths, physics and chemistry at school
level, plus Engineering Fundamentals for the step from school into an
engineering degree. Students add material (a file, pasted notes, or a topic)
and TiLearn makes a summary, an overview, a quiz and a mock exam from it. See
README.md for the layout.

This is not part of the TT House apps. None of their rules or business facts
apply here.

## Commands

```bash
npm run dev          # client :5173 + server :3001
npm run typecheck
npm test
npm run build
npm run seed:demo    # demo material, no API key needed
```

Run the typecheck and the tests before calling a change finished.

## Rules

**The Claude API key stays on the server.** It lives in `server/.env`, which is
never committed. Nothing Claude-related goes in the client, and never put a
secret behind a `VITE_` name: those are compiled into the public bundle.

**Stage files by path, never `git add -A`.**

**A change to what Claude returns starts in `shared/src/study.ts`.** Those Zod
schemas are the structured-output formats sent to Claude and also the types the
client renders. Keep them free of `.int()`, `.min()`, `.max()` and `.optional()`:
the API accepts only part of JSON Schema. Enforce such limits in
`shared/src/checks.ts` instead.

**Generated text is Markdown with KaTeX.** Render it through
`client/src/components/Rich.tsx`, never with `dangerouslySetInnerHTML`: it comes
from uploads students control. Chemistry uses mhchem (`\ce{}`), which only works
while there is one copy of `katex` installed (`npm ls katex`).

**Every generation costs money.** Save what is generated. Never regenerate
without the student asking.

**Correctness matters more than anything else here.** A student revising from a
wrong formula learns the mistake. Hand-written content (the formula sheets in
`shared/src/formulas/`, the demo seed) gets checked by hand. The formula test
only proves the LaTeX renders, not that the physics is right.

**A formula sheet stays hand-written; its explanations are not.** Tapping a
formula asks Claude to explain that exact entry — the entry is sent to it, so it
explains the sheet's version rather than the one it would have written. The
formula a student reads is still the checked one, and the explanation under it
says plainly that it is not. Explanations are filed by the ENGLISH formula name
in both languages, so renaming an English formula orphans its saved
explanations as well as its translation.

**Formula sheets:** separate equations in one entry go side by side with
`\qquad`, which the page splits onto their own lines. Topic ids are link
anchors, so do not rename them. Adding or removing a topic means updating
`FORMULA_TOPIC_COUNTS` in `client/src/labels.ts`; the test says so if you
forget.

**Everything a student reads exists in English and German.** Interface text
goes in `client/src/i18n/messages.ts` (both halves), server replies in
`server/src/messages.ts`, subject names in `shared/src/subjects.ts`. Never put
an English sentence straight into a component. Write whole phrases per case
rather than gluing words together: German changes articles and endings
("meine Zusammenfassung", "mein Quiz").

**German formulas follow German schools**: decimal commas and · come
automatically from `germanNumbers()`, but symbols that differ (U for voltage, D
for the spring constant, K_S for the acid constant) need a `latex` override in
`shared/src/formulas/de/`. A new English formula needs its German entry, keyed
by the English name, or the test fails.

## Tone

TiLearn's students are teenagers and young adults, so it talks the way they do,
like a friendly older student: everyday words, contractions ("you're", "it's"),
short sentences, no officialese ("Give it another go", not "Please retry").
Always second person ("Your materials"); in German a casual "du" with everyday
forms ("Probier's nochmal", "Check, was du schon kannst", not "Versuchen Sie" or
"Wähle"). Friendly, not try-hard: no memes or forced slang, which dates fast and
reads as fake. Say what will happen or what to do next, not what went wrong in
the abstract. Anything about correctness (the AI disclaimer, a wrong answer)
stays plain and clear, however casual the rest is.
