import { WORKSPACE_VERSION, emptyWorkspace, type Annotation, type Board, type Workspace } from "@tilearn/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../api";
import { change, redo, startHistory, undo, type History } from "./history";

export type SaveState = "saved" | "saving" | "unsaved" | "failed";

/** What the document side changes: the marks on the pages, and edited notes. */
export interface DocumentState {
  annotations: Annotation[];
  editedText: string | null;
}

export interface Undoable<T> {
  value: T;
  set: (next: T | ((current: T) => T), key?: string | null) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

// Long enough that a stroke or a word typed into a box does not each send a
// request, short enough that closing the tab straight after rarely loses one.
const SAVE_DELAY_MS = 700;

/**
 * Loads a material's workspace and saves every change as the student goes.
 *
 * The document and the boards undo separately: a student drawing on page 3
 * who presses undo on the mind map expects the mind map to change, not their
 * last stroke to vanish from a page they are not looking at.
 */
export function useWorkspace(materialId: string) {
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [doc, setDoc] = useState<History<DocumentState>>(() => startHistory({ annotations: [], editedText: null }));
  const [boards, setBoards] = useState<History<Board[]>>(() => startHistory([]));
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    // A second answer to an old load (React runs this twice in development)
    // would replace what is on screen and look like a change, sending a save
    // the student never made.
    let stale = false;
    api.workspace(materialId).then(
      (saved) => {
        if (stale) return;
        const workspace = saved ?? emptyWorkspace();
        setDoc(startHistory({ annotations: workspace.annotations, editedText: workspace.editedText }));
        setBoards(startHistory(workspace.boards));
        setLoaded(true);
      },
      (e: Error) => {
        if (!stale) setLoadError(e.message);
      },
    );
    return () => {
      stale = true;
    };
  }, [materialId]);

  // ---- Saving ---------------------------------------------------------------

  const latest = useRef<Workspace | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const inFlight = useRef<Promise<void> | null>(null);
  const dirty = useRef(false);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    // One save at a time, always of the newest state: two overlapping PUTs
    // could otherwise land in the wrong order and put back an older version.
    while (inFlight.current) await inFlight.current;
    if (!dirty.current || !latest.current) return;
    dirty.current = false;
    const workspace = latest.current;
    setSaveState("saving");
    inFlight.current = api
      .saveWorkspace(materialId, workspace)
      .then(
        () => {
          setSaveState(dirty.current ? "unsaved" : "saved");
          setSaveError(null);
        },
        (e: Error) => {
          dirty.current = true;
          setSaveState("failed");
          setSaveError(e.message);
        },
      )
      .finally(() => {
        inFlight.current = null;
      });
    await inFlight.current;
  }, [materialId]);

  const first = useRef(true);
  useEffect(() => {
    if (!loaded) return;
    latest.current = { version: WORKSPACE_VERSION, ...doc.present, boards: boards.present };
    // The load itself is not a change worth saving.
    if (first.current) {
      first.current = false;
      return;
    }
    dirty.current = true;
    setSaveState("unsaved");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
  }, [loaded, doc.present, boards.present, flush]);

  // Save straight away when the student leaves the page or switches tab,
  // rather than losing the last few strokes to the delay above.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    const onLeave = (event: BeforeUnloadEvent) => {
      if (!dirty.current && !inFlight.current) return;
      void flush();
      event.preventDefault();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onLeave);
      void flush();
    };
  }, [flush]);

  const documentSide: Undoable<DocumentState> = {
    value: doc.present,
    set: (next, key = null) => setDoc((h) => change(h, typeof next === "function" ? next(h.present) : next, key)),
    undo: () => setDoc(undo),
    redo: () => setDoc(redo),
    canUndo: doc.past.length > 0,
    canRedo: doc.future.length > 0,
  };

  const boardSide: Undoable<Board[]> = {
    value: boards.present,
    set: (next, key = null) => setBoards((h) => change(h, typeof next === "function" ? next(h.present) : next, key)),
    undo: () => setBoards(undo),
    redo: () => setBoards(redo),
    canUndo: boards.past.length > 0,
    canRedo: boards.future.length > 0,
  };

  return { loaded, loadError, document: documentSide, boards: boardSide, saveState, saveError, retry: flush };
}
