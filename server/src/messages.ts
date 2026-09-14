import { LANGUAGE_HEADER, isLanguage, type Language } from "@tilearn/shared";
import type { Request } from "express";

// Everything the server says to a student, in both languages. German talks to
// the student as "du", like the German side of the app.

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
  unknownStudyType: string;
  unavailableSettings: string;
  serverError: string;
  generation: Record<GenerationProblem, string>;
}

const en: Messages = {
  chooseSubject: "Choose maths, physics or chemistry.",
  unsupportedFile: (extensions) => `TiLearn reads ${extensions} files. Export other formats to PDF first.`,
  fileTooBig: (mb) => `Files up to ${mb} MB can be uploaded. Split larger ones into chapters.`,
  tooMuchText: "That is more text than one material can hold. Split it into chapters.",
  nothingToLearnFrom: "Add a file, paste some notes, or name a topic.",
  materialGone: "This material no longer exists.",
  noFile: "There is no file for this material.",
  unknownStudyType: "Unknown study type.",
  unavailableSettings: "Those quiz or exam settings are not available.",
  serverError: "Something went wrong on the server. Try again.",
  generation: {
    refused: "TiLearn could not make study material from this upload. Try a different file, or a topic name instead.",
    tooLong: "This material is too long to cover in one go. Split it into chapters and upload them separately.",
    incomplete: "The answer came back incomplete. Try again.",
    badKey: "The server's Claude API key is missing or wrong. Set ANTHROPIC_API_KEY in server/.env.",
    rateLimited: "Too many requests right now. Try again in a minute.",
    unreadable: "Claude could not read this material. PDFs over 600 pages and damaged files are the usual cause.",
    unreachable: "The server could not reach Claude. Check the internet connection and try again.",
    claudeTrouble: "Claude is having trouble right now. Try again in a few minutes.",
    notConnected:
      "TiLearn is not connected to Claude yet, so it cannot write study material. Whoever runs the server needs to set ANTHROPIC_API_KEY in server/.env and restart it.",
  },
};

const de: Messages = {
  chooseSubject: "Wähle Mathematik, Physik oder Chemie.",
  unsupportedFile: (extensions) => `TiLearn liest Dateien vom Typ ${extensions}. Exportiere andere Formate zuerst als PDF.`,
  fileTooBig: (mb) => `Dateien bis ${mb} MB können hochgeladen werden. Teile größere Dateien in Kapitel auf.`,
  tooMuchText: "Das ist mehr Text, als in ein Material passt. Teile ihn in Kapitel auf.",
  nothingToLearnFrom: "Lade eine Datei hoch, füge Notizen ein oder nenne ein Thema.",
  materialGone: "Dieses Material gibt es nicht mehr.",
  noFile: "Zu diesem Material gibt es keine Datei.",
  unknownStudyType: "Diese Lernart gibt es nicht.",
  unavailableSettings: "Diese Quiz- oder Prüfungseinstellungen gibt es nicht.",
  serverError: "Auf dem Server ist etwas schiefgelaufen. Versuch es noch einmal.",
  generation: {
    refused: "Aus diesem Upload konnte TiLearn kein Lernmaterial erstellen. Versuch es mit einer anderen Datei oder stattdessen mit einem Thema.",
    tooLong: "Dieses Material ist zu lang für einen Durchgang. Teile es in Kapitel auf und lade sie einzeln hoch.",
    incomplete: "Die Antwort kam unvollständig zurück. Versuch es noch einmal.",
    badKey: "Der Claude-API-Schlüssel des Servers fehlt oder ist falsch. Trage ANTHROPIC_API_KEY in server/.env ein.",
    rateLimited: "Gerade gibt es zu viele Anfragen. Versuch es in einer Minute noch einmal.",
    unreadable: "Claude konnte dieses Material nicht lesen. Meist liegt es an PDFs mit mehr als 600 Seiten oder an beschädigten Dateien.",
    unreachable: "Der Server konnte Claude nicht erreichen. Prüfe die Internetverbindung und versuch es noch einmal.",
    claudeTrouble: "Claude hat gerade Probleme. Versuch es in ein paar Minuten noch einmal.",
    notConnected:
      "TiLearn ist noch nicht mit Claude verbunden und kann deshalb kein Lernmaterial schreiben. Wer den Server betreibt, muss ANTHROPIC_API_KEY in server/.env eintragen und den Server neu starten.",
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
