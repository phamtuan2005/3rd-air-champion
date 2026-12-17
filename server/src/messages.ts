import { LANGUAGE_HEADER, isLanguage, type Language } from "@tilearn/shared";
import type { Request } from "express";

// Everything the server says to a student, in both languages, in the same
// everyday voice as the app (German with a casual "du"). The two messages
// about the API key stay technical: they are for whoever runs the server.

export type GenerationProblem =
  | "refused"
  | "tooLong"
  | "incomplete"
  | "badKey"
  | "rateLimited"
  | "unreadable"
  | "unreachable"
  | "claudeTrouble"
  | "notConnected";

interface Messages {
  chooseSubject: string;
  unsupportedFile: (extensions: string) => string;
  fileTooBig: (megabytes: number) => string;
  tooMuchText: string;
  nothingToLearnFrom: string;
  materialGone: string;
  noFile: string;
  formulaGone: string;
  unknownStudyType: string;
  unavailableSettings: string;
  workspaceUnreadable: string;
  workspaceTooBig: string;
  oneFileAtATime: string;
  unreadableRequest: string;
  notesOnly: string;
  folderName: (max: number) => string;
  folderGone: string;
  nothingToFocusOn: string;
  foldersForNotes: string;
  serverError: string;
  moleculeName: (max: number) => string;
  unknownMolecule: (name: string) => string;
  moleculeLookupDown: string;
  generation: Record<GenerationProblem, string>;
}

const en: Messages = {
  chooseSubject: "Pick maths, physics, chemistry or engineering.",
  unsupportedFile: (extensions) => `TiLearn can read ${extensions} files. Got something else? Save it as a PDF first.`,
  fileTooBig: (mb) => `Files can be up to ${mb} MB. Split bigger ones into chapters.`,
  tooMuchText: "That's too much text for one go. Split it into chapters.",
  nothingToLearnFrom: "Add a file, paste some notes or type in a topic.",
  materialGone: "This material doesn't exist anymore.",
  noFile: "There's no file for this material.",
  formulaGone: "That formula isn't on the sheet. Open the formula sheet and tap one there.",
  unknownStudyType: "TiLearn doesn't know that study type.",
  unavailableSettings: "Those quiz or exam settings aren't available.",
  workspaceUnreadable: "TiLearn couldn't save that – it had something in it TiLearn doesn't know. Reload the page and give it another go.",
  workspaceTooBig: "That's more than TiLearn can save for one material. Clear a few drawings or boards and it'll save again.",
  oneFileAtATime: "Add one file at a time. Each one gets its own page.",
  unreadableRequest: "TiLearn couldn't read what your browser sent. Reload the page and give it another go.",
  notesOnly: "This is one of your own documents, so it's for your notes, not for a summary or quiz. Add it under a subject to get those.",
  folderName: (max) => `Give the folder a name, up to ${max} characters.`,
  folderGone: "That folder doesn't exist anymore. Reload the page to see your folders.",
  nothingToFocusOn: "There's no document in this one to work on. Pick something you uploaded or pasted.",
  foldersForNotes: "Folders are for your own notes. Materials under a subject stay on that subject's page.",
  serverError: "Something went wrong on the server. Give it another go.",
  moleculeName: (max) => `Type the molecule's name, up to ${max} characters.`,
  unknownMolecule: (name) =>
    `"${name}" isn't a name TiLearn can draw. Check the spelling, the locants and the hyphens, like "propan-2-ol" or "2-methylbut-1-ene".`,
  moleculeLookupDown: "TiLearn can't reach the name lookup right now. Check the internet connection and try again in a minute.",
  generation: {
    refused: "TiLearn couldn't make anything from this upload. Try a different file, or just type in a topic.",
    tooLong: "This is too long to do in one go. Split it into chapters and upload them one by one.",
    incomplete: "The answer got cut off. Try again.",
    badKey: "The server's Claude API key is missing or wrong. Set ANTHROPIC_API_KEY in server/.env.",
    rateLimited: "Too many requests right now. Wait a minute and try again.",
    unreadable: "Claude couldn't read this. That usually happens with PDFs over 600 pages or broken files.",
    unreachable: "The server can't reach Claude right now. Check the internet connection and try again.",
    claudeTrouble: "Claude's having trouble right now. Try again in a few minutes.",
    notConnected:
      "TiLearn isn't connected to Claude yet, so it can't write study material. Whoever runs the server needs to set ANTHROPIC_API_KEY in server/.env and restart it.",
  },
};

const de: Messages = {
  chooseSubject: "Such dir Mathe, Physik, Chemie oder Ingenieurgrundlagen aus.",
  unsupportedFile: (extensions) => `TiLearn kann diese Dateien lesen: ${extensions}. Alles andere speicherst du am besten erst als PDF.`,
  fileTooBig: (mb) => `Dateien dürfen bis zu ${mb} MB groß sein. Teil größere in Kapitel auf.`,
  tooMuchText: "Das ist zu viel Text auf einmal. Teil ihn in Kapitel auf.",
  nothingToLearnFrom: "Lad eine Datei hoch, füg Notizen ein oder gib ein Thema ein.",
  materialGone: "Dieses Material gibt's nicht mehr.",
  noFile: "Zu diesem Material gibt's keine Datei.",
  formulaGone: "Diese Formel steht nicht auf der Formelsammlung. Mach die Formelsammlung auf und tipp dort eine an.",
  unknownStudyType: "Diese Lernart kennt TiLearn nicht.",
  unavailableSettings: "Diese Quiz- oder Klausur-Einstellungen gibt's nicht.",
  workspaceUnreadable: "Das konnte TiLearn nicht speichern – da war was drin, was es nicht kennt. Lad die Seite neu und probier's nochmal.",
  workspaceTooBig: "Das ist mehr, als TiLearn für ein Material speichern kann. Lösch ein paar Zeichnungen oder Boards, dann klappt's wieder.",
  oneFileAtATime: "Lad eine Datei nach der anderen hoch. Jede bekommt ihre eigene Seite.",
  unreadableRequest: "TiLearn konnte nicht lesen, was dein Browser geschickt hat. Lad die Seite neu und probier's nochmal.",
  notesOnly: "Das ist eins deiner eigenen Dokumente, also für deine Notizen, nicht für Zusammenfassung oder Quiz. Füg es unter einem Fach hinzu, dann gibt's die auch.",
  folderName: (max) => `Gib dem Ordner einen Namen, höchstens ${max} Zeichen.`,
  folderGone: "Diesen Ordner gibt's nicht mehr. Lad die Seite neu, dann siehst du deine Ordner.",
  nothingToFocusOn: "Hier gibt's kein Dokument zum Bearbeiten. Such dir was aus, das du hochgeladen oder eingefügt hast.",
  foldersForNotes: "Ordner sind für deine eigenen Notizen. Materialien unter einem Fach bleiben auf der Seite von dem Fach.",
  serverError: "Auf dem Server ist was schiefgelaufen. Probier's nochmal.",
  moleculeName: (max) => `Tipp den Namen des Moleküls ein, höchstens ${max} Zeichen.`,
  unknownMolecule: (name) =>
    `„${name}" kann TiLearn nicht zeichnen. Check die Schreibweise, die Ziffern und die Bindestriche, zum Beispiel „Propan-2-ol" oder „2-Methylbut-1-en".`,
  moleculeLookupDown: "TiLearn erreicht die Namenssuche gerade nicht. Check die Internetverbindung und probier's in einer Minute nochmal.",
  generation: {
    refused: "Aus diesem Upload konnte TiLearn nichts machen. Probier eine andere Datei oder gib einfach ein Thema ein.",
    tooLong: "Das ist zu lang für einen Durchgang. Teil es in Kapitel auf und lad sie einzeln hoch.",
    incomplete: "Die Antwort ist abgebrochen. Probier's nochmal.",
    badKey: "Der Claude-API-Schlüssel des Servers fehlt oder stimmt nicht. Trag ANTHROPIC_API_KEY in server/.env ein.",
    rateLimited: "Gerade kommen zu viele Anfragen rein. Wart kurz und probier's in einer Minute nochmal.",
    unreadable: "Claude konnte das nicht lesen. Meistens liegt's an PDFs mit über 600 Seiten oder an kaputten Dateien.",
    unreachable: "Der Server kommt gerade nicht an Claude ran. Check die Internetverbindung und probier's nochmal.",
    claudeTrouble: "Claude hat gerade Probleme. Probier's in ein paar Minuten nochmal.",
    notConnected:
      "TiLearn ist noch nicht mit Claude verbunden und kann deshalb kein Lernmaterial schreiben. Wer den Server betreibt, muss ANTHROPIC_API_KEY in server/.env eintragen und ihn neu starten.",
  },
};

const MESSAGES: Record<Language, Messages> = { en, de };

export function languageOf(req: Request): Language {
  const value = req.get(LANGUAGE_HEADER);
  return isLanguage(value) ? value : "en";
}

export function messagesFor(req: Request): Messages {
  return MESSAGES[languageOf(req)];
}
