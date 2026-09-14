import type { Difficulty, Language, StudyKind } from "@tilearn/shared";

// Every word the app shows, in English and German. The German object is typed
// against the English one, so the typecheck fails if a string is missing on
// either side. German talks to the student as "du", as German learning apps do.

type PerKind = Record<StudyKind, string>;

const en = {
  languageName: { en: "English", de: "German" } as Record<Language, string>,
  languageSwitch: "Language",
  locale: "en-GB",

  loading: "Loading…",
  subjects: "Subjects",
  serverUnreachable: "TiLearn's server is not reachable. Check that it is running, then try again.",
  somethingWrong: "Something went wrong. Try again.",
  backToTop: "Back to the top of the page",
  backToTopShort: "Back to top",

  home: {
    title: "Revise from your own notes",
    lede: "Upload a worksheet, lecture slides or a photo of the board. TiLearn turns it into a summary, an overview of the topic, a quiz and a mock exam with a mark scheme.",
  },

  subject: {
    sheetLinkTitle: (subject: string) => `${subject} formula sheet`,
    sheetLinkText: (topics: number) => `${topics} topics, with what every symbol means. Search it or print it.`,
    yourMaterials: "Your materials",
    noMaterials: "What you add above appears here, ready to revise from.",
    added: (date: string) => `added ${date}`,
    confirmDelete: (title: string) => `Delete "${title}" and everything made from it?`,
    delete: "Delete",
    deleteNamed: (title: string) => `Delete ${title}`,
  },

  add: {
    ways: "How to add material",
    file: "Upload a file",
    text: "Paste notes",
    topic: "Learn a topic",
    fileTooBig: (size: string, max: string) => `That file is ${size}. Files up to ${max} can be uploaded, so split it into chapters.`,
    chooseFile: "Choose a file",
    fileKinds: (max: string) => `PDF, photo or text, up to ${max}`,
    officeFiles: "Word or PowerPoint files? Save them as PDF first and upload that.",
    titleOptional: "Title (optional)",
    fileTitleExample: "e.g. Worksheet 4: Kinematics",
    pastePlaceholder: "Paste lecture notes, a textbook section or your own summary.",
    tooMuchText: "That is more than one material can hold. Split it into chapters.",
    textTitlePlaceholder: "Taken from the first line if left empty",
    topicPlaceholder: "What do you want to learn?",
    adding: "Adding…",
    submit: "Add and start revising",
  },

  source: {
    file: (name: string, size: string) => `${name} (${size})`,
    text: (characters: string) => `Pasted notes, ${characters} characters`,
    topic: "Topic",
  },

  kinds: { summary: "Summary", overview: "Overview", quiz: "Quiz", exam: "Mock exam" } as PerKind,
  blurbs: {
    summary: "Every key idea, formula and term on one page, plus the mistakes students most often make.",
    overview: "How the topics fit together, what you need to know first, and the order to revise them in.",
    quiz: "Multiple-choice questions that tell you why each answer is right or wrong.",
    exam: "A timed paper in real exam style. Write your answers, then mark them against the mark scheme.",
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
    beingMade: "being made",
    writingTakes: "This usually takes one to three minutes. You can read another tab meanwhile; it will be here when you come back.",
    replace: "Replace it",
    keepCurrent: "Keep the current one",
    made: (date: string) => `Made ${date}`,
    makeNew: "Make a new one",
    otherLanguage: (language: string) => `This one is in ${language}. Make a new one to get it in English.`,
    disclaimer: "Written by AI from your material. Check anything that looks wrong against your notes.",
  },

  options: {
    level: "Level",
    questions: "Questions",
    length: "Length",
    minutes: (m: number) => `${m} min`,
    difficulty: { foundation: "Getting started", standard: "Exam level", advanced: "Stretch me" } as Record<Difficulty, string>,
  },

  summary: { keyFormulas: "Key formulas", keyTerms: "Key terms", mistakes: "Mistakes to avoid" },

  overview: {
    knowFirst: "Know these first",
    topics: "Topics",
    connections: "How it connects",
    order: "Revise in this order",
    weight: { low: "Comes up rarely", medium: "Comes up often", high: "Exam favourite" },
  },

  quiz: {
    empty: "This quiz came back without usable questions. Make a new one.",
    question: (n: number) => `Question ${n}`,
    optionsFor: (n: number) => `Question ${n} options`,
    right: "Right.",
    skipped: (letter: string) => `Skipped. The answer is ${letter}.`,
    answerIs: (letter: string) => `The answer is ${letter}.`,
    answered: (done: number, total: number) => `${done} of ${total} answered`,
    check: "Check my answers",
    tryAgain: "Try again",
    allRight: "Every one right.",
    solid: "Solid. Read the explanations for the ones you missed.",
    readAndRetry: "Read the explanations below, then try again.",
  },

  exam: {
    empty: "This exam came back without usable questions. Make a new one.",
    minutes: (n: number) => `${n} minutes`,
    questions: (n: number) => `${n} questions`,
    marks: (n: number) => `${n} marks`,
    markCount: (n: number) => `[${n} ${n === 1 ? "mark" : "marks"}]`,
    onPaperFirst: "Write your answers on paper first. Then open each mark scheme and tick the points you earned — TiLearn adds them up.",
    markMyAnswer: "Mark my answer",
    hideScheme: "Hide mark scheme",
    markScheme: "Mark scheme",
    gaveYourself: (earned: number, total: number) => `you gave yourself ${earned} of ${total}`,
    workedSolution: "Worked solution",
    soFar: (percent: number) => `${percent}% from the questions you have marked so far.`,
    startTimer: (minutes: number) => `Start the ${minutes}-minute timer`,
    timeLeft: (clock: string) => `${clock} left`,
    timeUp: "Time is up. Finish your sentence, then mark your paper.",
    stop: "Stop",
  },

  sheet: {
    title: (subject: string) => `${subject} formula sheet`,
    lede: "Every formula you need, topic by topic, with what each symbol means and the mistakes to watch for.",
    searchLabel: "Find a formula",
    searchPlaceholder: "Find a formula, e.g. half-life or Snell",
    print: "Print this sheet",
    loading: "Loading the formula sheet…",
    noMatch: (query: string) => `No formula matches “${query}”. Try a shorter word, or clear the search to see every topic.`,
    found: (n: number) => `${n} ${n === 1 ? "formula" : "formulas"} found`,
    topics: "Topics",
    topicsWithMatches: "Topics with matches",
    topicCount: (n: number) => `${n} ${n === 1 ? "topic" : "topics"}`,
    formulaCount: (n: number) => `${n} ${n === 1 ? "formula" : "formulas"}`,
    columnTopic: "Topic",
    columnCovers: "What it covers",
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
  serverUnreachable: "Der TiLearn-Server ist nicht erreichbar. Prüfe, ob er läuft, und versuch es dann noch einmal.",
  somethingWrong: "Etwas ist schiefgelaufen. Versuch es noch einmal.",
  backToTop: "Zurück zum Seitenanfang",
  backToTopShort: "Nach oben",

  home: {
    title: "Lerne mit deinen eigenen Unterlagen",
    lede: "Lade ein Arbeitsblatt, Vorlesungsfolien oder ein Foto der Tafel hoch. TiLearn macht daraus eine Zusammenfassung, einen Themenüberblick, ein Quiz und eine Probeklausur mit Erwartungshorizont.",
  },

  subject: {
    sheetLinkTitle: (subject) => `Formelsammlung ${subject}`,
    sheetLinkText: (topics) => `${topics} Themen, mit der Bedeutung jedes Symbols. Zum Durchsuchen und Ausdrucken.`,
    yourMaterials: "Deine Materialien",
    noMaterials: "Was du oben hinzufügst, erscheint hier und ist bereit zum Lernen.",
    added: (date) => `hinzugefügt am ${date}`,
    confirmDelete: (title) => `„${title}“ und alles, was daraus erstellt wurde, löschen?`,
    delete: "Löschen",
    deleteNamed: (title) => `${title} löschen`,
  },

  add: {
    ways: "Wie möchtest du Material hinzufügen?",
    file: "Datei hochladen",
    text: "Notizen einfügen",
    topic: "Thema lernen",
    fileTooBig: (size, max) => `Diese Datei ist ${size} groß. Dateien bis ${max} können hochgeladen werden, teile sie also in Kapitel auf.`,
    chooseFile: "Datei auswählen",
    fileKinds: (max) => `PDF, Foto oder Text, bis ${max}`,
    officeFiles: "Word- oder PowerPoint-Dateien? Speichere sie zuerst als PDF und lade das hoch.",
    titleOptional: "Titel (optional)",
    fileTitleExample: "z. B. Arbeitsblatt 4: Kinematik",
    pastePlaceholder: "Füge Vorlesungsnotizen, einen Abschnitt aus dem Schulbuch oder deine eigene Zusammenfassung ein.",
    tooMuchText: "Das ist mehr, als in ein Material passt. Teile es in Kapitel auf.",
    textTitlePlaceholder: "Leer lassen, dann wird die erste Zeile genommen",
    topicPlaceholder: "Was möchtest du lernen?",
    adding: "Wird hinzugefügt…",
    submit: "Hinzufügen und loslernen",
  },

  source: {
    file: (name, size) => `${name} (${size})`,
    text: (characters) => `Eingefügte Notizen, ${characters} Zeichen`,
    topic: "Thema",
  },

  kinds: { summary: "Zusammenfassung", overview: "Überblick", quiz: "Quiz", exam: "Probeklausur" },
  blurbs: {
    summary: "Alle wichtigen Ideen, Formeln und Begriffe auf einer Seite, dazu die Fehler, die am häufigsten passieren.",
    overview: "Wie die Themen zusammenhängen, was du vorher wissen musst und in welcher Reihenfolge du lernen solltest.",
    quiz: "Multiple-Choice-Fragen, die dir erklären, warum jede Antwort richtig oder falsch ist.",
    exam: "Eine Klausur mit Zeitvorgabe wie in der echten Prüfung. Schreib deine Antworten auf und bewerte sie dann mit dem Erwartungshorizont.",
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
    beingMade: "wird erstellt",
    writingTakes: "Das dauert meist ein bis drei Minuten. Du kannst solange einen anderen Reiter lesen; wenn du zurückkommst, ist es fertig.",
    replace: "Ersetzen",
    keepCurrent: "Das aktuelle behalten",
    made: (date) => `Erstellt am ${date}`,
    makeNew: "Neu erstellen",
    otherLanguage: (language) => `Dieses hier ist auf ${language}. Erstelle es neu, um es auf Deutsch zu bekommen.`,
    disclaimer: "Von einer KI aus deinem Material geschrieben. Prüfe alles, was falsch aussieht, mit deinen Unterlagen.",
  },

  options: {
    level: "Niveau",
    questions: "Fragen",
    length: "Dauer",
    minutes: (m) => `${m} Min.`,
    difficulty: { foundation: "Einstieg", standard: "Prüfungsniveau", advanced: "Herausforderung" },
  },

  summary: { keyFormulas: "Wichtige Formeln", keyTerms: "Wichtige Begriffe", mistakes: "Typische Fehler" },

  overview: {
    knowFirst: "Das solltest du vorher können",
    topics: "Themen",
    connections: "Wie alles zusammenhängt",
    order: "Lerne in dieser Reihenfolge",
    weight: { low: "Kommt selten dran", medium: "Kommt oft dran", high: "Prüfungsklassiker" },
  },

  quiz: {
    empty: "Dieses Quiz kam ohne brauchbare Fragen zurück. Erstelle ein neues.",
    question: (n) => `Frage ${n}`,
    optionsFor: (n) => `Antworten zu Frage ${n}`,
    right: "Richtig.",
    skipped: (letter) => `Übersprungen. Richtig ist ${letter}.`,
    answerIs: (letter) => `Richtig ist ${letter}.`,
    answered: (done, total) => `${done} von ${total} beantwortet`,
    check: "Antworten prüfen",
    tryAgain: "Nochmal versuchen",
    allRight: "Alles richtig.",
    solid: "Gut gemacht. Lies die Erklärungen zu den Fragen, die du falsch hattest.",
    readAndRetry: "Lies die Erklärungen unten und versuch es dann noch einmal.",
  },

  exam: {
    empty: "Diese Probeklausur kam ohne brauchbare Aufgaben zurück. Erstelle eine neue.",
    minutes: (n) => `${n} Minuten`,
    questions: (n) => `${n} ${n === 1 ? "Aufgabe" : "Aufgaben"}`,
    marks: (n) => `${n} ${n === 1 ? "Punkt" : "Punkte"}`,
    markCount: (n) => `[${n} ${n === 1 ? "Punkt" : "Punkte"}]`,
    onPaperFirst: "Schreib deine Antworten zuerst auf Papier. Öffne dann jeweils den Erwartungshorizont und hake die Punkte ab, die du erreicht hast — TiLearn zählt sie zusammen.",
    markMyAnswer: "Meine Antwort bewerten",
    hideScheme: "Erwartungshorizont ausblenden",
    markScheme: "Erwartungshorizont",
    gaveYourself: (earned, total) => `du hast dir ${earned} von ${total} gegeben`,
    workedSolution: "Musterlösung",
    soFar: (percent) => `${percent} % aus den Aufgaben, die du bisher bewertet hast.`,
    startTimer: (minutes) => `${minutes}-Minuten-Timer starten`,
    timeLeft: (clock) => `noch ${clock}`,
    timeUp: "Die Zeit ist um. Schreib deinen Satz zu Ende und bewerte dann deine Klausur.",
    stop: "Stopp",
  },

  sheet: {
    title: (subject) => `Formelsammlung ${subject}`,
    lede: "Jede Formel, die du brauchst, nach Themen geordnet, mit der Bedeutung jedes Symbols und den Fehlern, auf die du achten solltest.",
    searchLabel: "Formel suchen",
    searchPlaceholder: "Formel suchen, z. B. Halbwertszeit oder Brechungsgesetz",
    print: "Formelsammlung drucken",
    loading: "Formelsammlung wird geladen…",
    noMatch: (query) => `Keine Formel passt zu „${query}“. Versuch ein kürzeres Wort oder lösche die Suche, um alle Themen zu sehen.`,
    found: (n) => `${n} ${n === 1 ? "Formel" : "Formeln"} gefunden`,
    topics: "Themen",
    topicsWithMatches: "Themen mit Treffern",
    topicCount: (n) => `${n} ${n === 1 ? "Thema" : "Themen"}`,
    formulaCount: (n) => `${n} ${n === 1 ? "Formel" : "Formeln"}`,
    columnTopic: "Thema",
    columnCovers: "Worum es geht",
    columnFormulas: "Formeln",
    columnMatches: "Treffer",
  },
};

export const MESSAGES: Record<Language, Messages> = { en, de };
