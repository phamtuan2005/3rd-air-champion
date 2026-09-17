import type { Difficulty, Language, StudyKind } from "@tilearn/shared";

// Every word the app shows, in English and German. The German object is typed
// against the English one, so the typecheck fails if a string is missing on
// either side. TiLearn's students are teenagers and young adults, so both
// halves talk the way they do: everyday words, short sentences, German with a
// casual "du" ("probier's nochmal"). See the Tone section in CLAUDE.md.

type PerKind = Record<StudyKind, string>;

const en = {
  languageName: { en: "English", de: "German" } as Record<Language, string>,
  languageSwitch: "Language",
  locale: "en-GB",

  loading: "Loading…",
  subjects: "Subjects",
  serverUnreachable: "Can't reach TiLearn's server right now. Check it's running, then try again.",
  somethingWrong: "Oops, something went wrong. Give it another go.",
  backToTop: "Back to the top",
  backToTopShort: "Back to top",

  home: {
    title: "Your notes, turned into revision",
    lede: "Upload a worksheet, lecture slides or a photo of the board, and TiLearn turns it into a summary, a topic overview, a quiz and a mock exam with a mark scheme.",
    continueLabel: "Pick up where you left off",
    newestLabel: "Your latest material",
    // Whole phrases per kind: German changes the ending ("zu deiner Zusammenfassung", "zu deinem Quiz").
    backTo: { summary: "Back to your summary", overview: "Back to your overview", quiz: "Back to your quiz", exam: "Back to your mock exam" } as PerKind,
    open: "Open",
    start: "Let's go",
    pickSubject: "Pick a subject to get started",
    recentlyAdded: "Recently added",
    materialCount: (n: number) => `${n} ${n === 1 ? "material" : "materials"}`,
    formulaTopics: (n: number) => `${n} formula ${n === 1 ? "topic" : "topics"}`,
    howItWorks: "How it works",
    howItWorksNote: "This disappears once you've added something.",
    stepAdd: "Add your notes",
    steps: {
      add: "A worksheet, slides, a photo of the board, or just a topic you want to learn.",
      summary: "All the important stuff on one page.",
      quiz: "See what you've got and what you haven't, with an explanation for every answer.",
      exam: "A timed practice paper you mark yourself with the mark scheme.",
    },
  },

  subject: {
    yourMaterials: "Your materials",
    addMaterial: "Add material",
    closeAdd: "Close",
    noMaterials: "Nothing here yet. Add something and it'll show up here, ready to revise.",
    added: (date: string) => `added ${date}`,
    confirmDelete: (title: string) => `Delete "${title}" and everything made from it? You can't undo this.`,
    delete: "Delete",
    deleteNamed: (title: string) => `Delete ${title}`,
  },

  add: {
    ways: "How do you want to add it?",
    file: "Upload a file",
    text: "Paste notes",
    topic: "Just a topic",
    fileTooBig: (size: string, max: string) => `That file's ${size}. The limit is ${max}, so split it into chapters.`,
    chooseFile: "Choose a file",
    fileKinds: (max: string) => `PDF, photo or text, up to ${max}`,
    officeFiles: "Got a Word or PowerPoint file? Save it as a PDF first, then upload that.",
    titleOptional: "Title (optional)",
    fileTitleExample: "e.g. Worksheet 4: Kinematics",
    pastePlaceholder: "Paste your lecture notes, a bit of your textbook or your own summary.",
    tooMuchText: "That's too much for one go. Split it into chapters.",
    textTitlePlaceholder: "Leave it empty and we'll use the first line",
    topicPlaceholder: "What do you want to learn?",
    adding: "Adding…",
    submit: "Add it & start revising",
  },

  source: {
    file: (name: string, size: string) => `${name} (${size})`,
    text: (characters: string) => `Pasted notes, ${characters} characters`,
    topic: "Topic",
  },

  kinds: { summary: "Summary", overview: "Overview", quiz: "Quiz", exam: "Mock exam" } as PerKind,
  blurbs: {
    summary: "All the key ideas, formulas and terms on one page, plus the mistakes people make most.",
    overview: "How the topics fit together, what you need to know first, and what order to revise in.",
    quiz: "Multiple-choice questions that explain why each answer is right or wrong.",
    exam: "A timed paper just like the real thing. Write your answers, then mark them with the mark scheme.",
  } as PerKind,
  // Whole phrases rather than "Make my " + kind: German needs a different
  // article and ending for each ("meine Zusammenfassung", "mein Quiz").
  make: { summary: "Make my summary", overview: "Make my overview", quiz: "Make my quiz", exam: "Make my mock exam" } as PerKind,
  makeNewTitle: {
    summary: "Make a new summary",
    overview: "Make a new overview",
    quiz: "Make a new quiz",
    exam: "Make a new mock exam",
  } as PerKind,
  writing: {
    summary: "Writing your summary…",
    overview: "Writing your overview…",
    quiz: "Writing your quiz…",
    exam: "Writing your mock exam…",
  } as PerKind,

  material: {
    backToSubjects: "Back to subjects",
    downloadOriginal: "Download original",
    tabs: "Study material",
    beingMade: "being written",
    writingTakes: "This usually takes 1–3 minutes. Feel free to check another tab in the meantime – it'll be ready when you're back.",
    replace: "Replace it",
    keepCurrent: "Keep this one",
    made: (date: string) => `Made ${date}`,
    makeNew: "Make a new one",
    otherLanguage: (language: string) => `This one's in ${language}. Make a new one to get it in English.`,
    disclaimer: "Written by AI from your material. If something looks off, double-check it against your notes.",
  },

  rail: {
    label: "Progress and formulas",
    thisMaterial: "This material",
    madeOf: (made: number, total: number) => `${made} of ${total} ready`,
    made: "Ready",
    notYet: "Not yet",
    beingMade: "Writing…",
    openSheet: "Open the formula sheet",
  },

  options: {
    level: "Level",
    questions: "Questions",
    length: "Length",
    minutes: (m: number) => `${m} min`,
    difficulty: { foundation: "Just starting", standard: "Exam level", advanced: "Challenge me" } as Record<Difficulty, string>,
  },

  summary: { keyFormulas: "Key formulas", keyTerms: "Key terms", mistakes: "Common mistakes" },

  overview: {
    knowFirst: "Know these first",
    topics: "Topics",
    connections: "How it all connects",
    order: "Revise in this order",
    weight: { low: "Rarely comes up", medium: "Comes up a lot", high: "Exam favourite" },
  },

  quiz: {
    empty: "This quiz came back without any usable questions. Make a new one.",
    question: (n: number) => `Question ${n}`,
    optionsFor: (n: number) => `Question ${n} options`,
    right: "Correct!",
    skipped: (letter: string) => `Skipped. The answer is ${letter}.`,
    answerIs: (letter: string) => `The answer is ${letter}.`,
    answered: (done: number, total: number) => `${done} of ${total} answered`,
    check: "Check my answers",
    tryAgain: "Try again",
    allRight: "All correct – nice work!",
    solid: "Solid! Read the explanations for the ones you missed.",
    readAndRetry: "Have a look at the explanations below, then give it another go.",
  },

  exam: {
    empty: "This exam came back without any usable questions. Make a new one.",
    minutes: (n: number) => `${n} minutes`,
    questions: (n: number) => `${n} questions`,
    marks: (n: number) => `${n} marks`,
    markCount: (n: number) => `[${n} ${n === 1 ? "mark" : "marks"}]`,
    onPaperFirst: "Write your answers on paper first. Then open each mark scheme and tick the points you got – TiLearn adds them up for you.",
    markMyAnswer: "Mark my answer",
    hideScheme: "Hide mark scheme",
    markScheme: "Mark scheme",
    gaveYourself: (earned: number, total: number) => `you gave yourself ${earned} of ${total}`,
    workedSolution: "Worked solution",
    soFar: (percent: number) => `${percent}% on the questions you've marked so far.`,
    startTimer: (minutes: number) => `Start the ${minutes}-minute timer`,
    timeLeft: (clock: string) => `${clock} left`,
    timeUp: "Time's up! Finish your sentence, then mark your paper.",
    stop: "Stop",
  },

  sheet: {
    title: (subject: string) => `${subject} formula sheet`,
    lede: "Every formula you need, sorted by topic, with what each symbol means and the mistakes to watch out for.",
    searchLabel: "Find a formula",
    searchPlaceholder: "Search, e.g. half-life or Snell",
    print: "Print this sheet",
    loading: "Loading the formula sheet…",
    noMatch: (query: string) => `Nothing matches “${query}”. Try a shorter word, or clear the search to see everything.`,
    found: (n: number) => `${n} ${n === 1 ? "formula" : "formulas"} found`,
    topics: "Topics",
    topicsWithMatches: "Topics with matches",
    topicCount: (n: number) => `${n} ${n === 1 ? "topic" : "topics"}`,
    formulaCount: (n: number) => `${n} ${n === 1 ? "formula" : "formulas"}`,
    columnTopic: "Topic",
    columnCovers: "What's in it",
    columnFormulas: "Formulas",
    columnMatches: "Matches",
  },
};

export type Messages = typeof en;

const de: Messages = {
  languageName: { en: "Englisch", de: "Deutsch" },
  languageSwitch: "Sprache",
  locale: "de-DE",

  loading: "Wird geladen…",
  subjects: "Fächer",
  serverUnreachable: "Der TiLearn-Server ist gerade nicht erreichbar. Check, ob er läuft, und probier's dann nochmal.",
  somethingWrong: "Ups, da ist was schiefgelaufen. Probier's nochmal.",
  backToTop: "Zurück nach oben",
  backToTopShort: "Nach oben",

  home: {
    title: "Deine Notizen, fertig zum Lernen",
    lede: "Lad ein Arbeitsblatt, Folien oder ein Foto von der Tafel hoch – TiLearn macht daraus eine Zusammenfassung, einen Überblick, ein Quiz und eine Probeklausur mit Erwartungshorizont.",
    continueLabel: "Mach da weiter, wo du aufgehört hast",
    newestLabel: "Dein neuestes Material",
    backTo: {
      summary: "Zurück zu deiner Zusammenfassung",
      overview: "Zurück zu deinem Überblick",
      quiz: "Zurück zu deinem Quiz",
      exam: "Zurück zu deiner Probeklausur",
    },
    open: "Öffnen",
    start: "Los geht's",
    pickSubject: "Such dir ein Fach aus",
    recentlyAdded: "Zuletzt hinzugefügt",
    materialCount: (n) => `${n} ${n === 1 ? "Material" : "Materialien"}`,
    formulaTopics: (n) => `${n} ${n === 1 ? "Formelthema" : "Formelthemen"}`,
    howItWorks: "So geht's",
    howItWorksNote: "Das hier verschwindet, sobald du was hinzugefügt hast.",
    stepAdd: "Unterlagen hinzufügen",
    steps: {
      add: "Ein Arbeitsblatt, Folien, ein Foto von der Tafel oder einfach ein Thema, das du lernen willst.",
      summary: "Das Wichtigste auf einer Seite.",
      quiz: "Check, was du schon kannst und was nicht – mit Erklärung zu jeder Antwort.",
      exam: "Eine Probeklausur auf Zeit, die du mit dem Erwartungshorizont selbst bewertest.",
    },
  },

  subject: {
    yourMaterials: "Deine Materialien",
    addMaterial: "Material hinzufügen",
    closeAdd: "Schließen",
    noMaterials: "Hier ist noch nichts. Füg was hinzu, dann taucht es hier auf und du kannst loslernen.",
    added: (date) => `hinzugefügt am ${date}`,
    confirmDelete: (title) => `„${title}“ und alles, was daraus gemacht wurde, löschen? Das kannst du nicht rückgängig machen.`,
    delete: "Löschen",
    deleteNamed: (title) => `${title} löschen`,
  },

  add: {
    ways: "Wie willst du es hinzufügen?",
    file: "Datei hochladen",
    text: "Notizen einfügen",
    topic: "Nur ein Thema",
    fileTooBig: (size, max) => `Die Datei ist ${size} groß. Mehr als ${max} geht nicht, also teil sie in Kapitel auf.`,
    chooseFile: "Datei auswählen",
    fileKinds: (max) => `PDF, Foto oder Text, bis ${max}`,
    officeFiles: "Word- oder PowerPoint-Datei? Speicher sie erst als PDF und lad dann die hoch.",
    titleOptional: "Titel (optional)",
    fileTitleExample: "z. B. Arbeitsblatt 4: Kinematik",
    pastePlaceholder: "Füg deine Mitschrift, einen Abschnitt aus dem Schulbuch oder deine eigene Zusammenfassung ein.",
    tooMuchText: "Das ist zu viel auf einmal. Teil es in Kapitel auf.",
    textTitlePlaceholder: "Leer lassen, dann nehmen wir die erste Zeile",
    topicPlaceholder: "Was willst du lernen?",
    adding: "Wird hinzugefügt…",
    submit: "Hinzufügen & loslernen",
  },

  source: {
    file: (name, size) => `${name} (${size})`,
    text: (characters) => `Eingefügte Notizen, ${characters} Zeichen`,
    topic: "Thema",
  },

  kinds: { summary: "Zusammenfassung", overview: "Überblick", quiz: "Quiz", exam: "Probeklausur" },
  blurbs: {
    summary: "Alle wichtigen Ideen, Formeln und Begriffe auf einer Seite – plus die Fehler, die am häufigsten passieren.",
    overview: "Wie die Themen zusammenhängen, was du vorher können solltest und in welcher Reihenfolge du am besten lernst.",
    quiz: "Multiple-Choice-Fragen, die dir erklären, warum eine Antwort richtig oder falsch ist.",
    exam: "Eine Klausur auf Zeit, wie die echte. Schreib deine Antworten auf und bewerte sie dann mit dem Erwartungshorizont.",
  },
  make: {
    summary: "Meine Zusammenfassung erstellen",
    overview: "Meinen Überblick erstellen",
    quiz: "Mein Quiz erstellen",
    exam: "Meine Probeklausur erstellen",
  },
  makeNewTitle: {
    summary: "Neue Zusammenfassung erstellen",
    overview: "Neuen Überblick erstellen",
    quiz: "Neues Quiz erstellen",
    exam: "Neue Probeklausur erstellen",
  },
  writing: {
    summary: "Deine Zusammenfassung wird geschrieben…",
    overview: "Dein Überblick wird geschrieben…",
    quiz: "Dein Quiz wird geschrieben…",
    exam: "Deine Probeklausur wird geschrieben…",
  },

  material: {
    backToSubjects: "Zurück zu den Fächern",
    downloadOriginal: "Original herunterladen",
    tabs: "Lernmaterial",
    beingMade: "wird geschrieben",
    writingTakes: "Das dauert meistens 1–3 Minuten. Du kannst solange in einen anderen Tab schauen – wenn du zurückkommst, ist es fertig.",
    replace: "Ersetzen",
    keepCurrent: "Das hier behalten",
    made: (date) => `Erstellt am ${date}`,
    makeNew: "Neu erstellen",
    otherLanguage: (language) => `Das hier ist auf ${language}. Erstell es neu, dann bekommst du es auf Deutsch.`,
    disclaimer: "Von einer KI aus deinem Material geschrieben. Wenn dir was komisch vorkommt, check es mit deinen Unterlagen.",
  },

  rail: {
    label: "Fortschritt und Formeln",
    thisMaterial: "Dieses Material",
    madeOf: (made, total) => `${made} von ${total} fertig`,
    made: "Fertig",
    notYet: "Noch nicht",
    beingMade: "Wird geschrieben…",
    openSheet: "Zur Formelsammlung",
  },

  options: {
    level: "Niveau",
    questions: "Fragen",
    length: "Dauer",
    minutes: (m) => `${m} Min.`,
    difficulty: { foundation: "Für den Anfang", standard: "Prüfungsniveau", advanced: "Knackig" },
  },

  summary: { keyFormulas: "Wichtige Formeln", keyTerms: "Wichtige Begriffe", mistakes: "Typische Fehler" },

  overview: {
    knowFirst: "Das solltest du vorher können",
    topics: "Themen",
    connections: "Wie alles zusammenhängt",
    order: "Lern in dieser Reihenfolge",
    weight: { low: "Kommt selten dran", medium: "Kommt oft dran", high: "Prüfungsklassiker" },
  },

  quiz: {
    empty: "Bei diesem Quiz ist nichts Brauchbares rausgekommen. Erstell ein neues.",
    question: (n) => `Frage ${n}`,
    optionsFor: (n) => `Antworten zu Frage ${n}`,
    right: "Richtig!",
    skipped: (letter) => `Übersprungen. Richtig ist ${letter}.`,
    answerIs: (letter) => `Richtig ist ${letter}.`,
    answered: (done, total) => `${done} von ${total} beantwortet`,
    check: "Antworten checken",
    tryAgain: "Nochmal probieren",
    allRight: "Alles richtig – stark!",
    solid: "Gut gemacht! Lies dir die Erklärungen zu den Fragen durch, die du falsch hattest.",
    readAndRetry: "Lies dir die Erklärungen unten durch und probier's dann nochmal.",
  },

  exam: {
    empty: "Bei dieser Probeklausur ist nichts Brauchbares rausgekommen. Erstell eine neue.",
    minutes: (n) => `${n} Minuten`,
    questions: (n) => `${n} ${n === 1 ? "Aufgabe" : "Aufgaben"}`,
    marks: (n) => `${n} ${n === 1 ? "Punkt" : "Punkte"}`,
    markCount: (n) => `[${n} ${n === 1 ? "Punkt" : "Punkte"}]`,
    onPaperFirst: "Schreib deine Antworten erst auf Papier. Dann öffnest du jeweils den Erwartungshorizont und hakst ab, was du geschafft hast – TiLearn rechnet es für dich zusammen.",
    markMyAnswer: "Meine Antwort bewerten",
    hideScheme: "Erwartungshorizont ausblenden",
    markScheme: "Erwartungshorizont",
    gaveYourself: (earned, total) => `du hast dir ${earned} von ${total} gegeben`,
    workedSolution: "Musterlösung",
    soFar: (percent) => `${percent} % bei den Aufgaben, die du bisher bewertet hast.`,
    startTimer: (minutes) => `${minutes}-Minuten-Timer starten`,
    timeLeft: (clock) => `noch ${clock}`,
    timeUp: "Zeit ist um! Schreib noch deinen Satz fertig und bewerte dann deine Klausur.",
    stop: "Stopp",
  },

  sheet: {
    title: (subject) => `Formelsammlung ${subject}`,
    lede: "Alle Formeln, die du brauchst, nach Themen sortiert – mit der Bedeutung jedes Symbols und den Fehlern, auf die du achten solltest.",
    searchLabel: "Formel suchen",
    searchPlaceholder: "Suchen, z. B. Halbwertszeit oder Brechungsgesetz",
    print: "Formelsammlung drucken",
    loading: "Formelsammlung wird geladen…",
    noMatch: (query) => `Nichts gefunden für „${query}“. Probier ein kürzeres Wort oder lösch die Suche, dann siehst du alles.`,
    found: (n) => `${n} ${n === 1 ? "Formel" : "Formeln"} gefunden`,
    topics: "Themen",
    topicsWithMatches: "Themen mit Treffern",
    topicCount: (n) => `${n} ${n === 1 ? "Thema" : "Themen"}`,
    formulaCount: (n) => `${n} ${n === 1 ? "Formel" : "Formeln"}`,
    columnTopic: "Thema",
    columnCovers: "Was drin ist",
    columnFormulas: "Formeln",
    columnMatches: "Treffer",
  },
};

export const MESSAGES: Record<Language, Messages> = { en, de };
