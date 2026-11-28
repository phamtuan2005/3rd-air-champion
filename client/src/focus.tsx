import { Crosshair, Maximize, Timer } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  FOCUS_STORAGE_KEY,
  endSession,
  focusClock,
  leavesPage,
  readSession,
  timeIsUp,
  type FocusEnded,
  type FocusKind,
  type FocusSession,
} from "./focusSession";
import { useLanguage } from "./i18n";
import { ICON_STROKE } from "./icons";

// Focus mode keeps a student on one page until they end it; exam mode is the
// same with the exam's clock running and its mark schemes shut, like sitting
// the real paper.
//
// A web page cannot stop anyone opening another tab or app, and this does not
// pretend to. What it can do inside TiLearn it does: every way to the notes,
// summaries and formula sheets is hidden, any navigation that gets through is
// sent straight back, closing or reloading asks first, and each time the
// student goes somewhere else it is counted and shown to them, the way an
// invigilator would notice.

interface FocusValue {
  session: FocusSession | null;
  ended: FocusEnded | null;
  /** Starts on the current page. An exam passes the moment its clock runs out. */
  start: (kind: FocusKind, endsAt?: number) => void;
  end: () => void;
  dismissEnded: () => void;
  /** True for a few seconds after a way out was blocked, so the bar can say why nothing happened. */
  blocked: boolean;
}

const FocusContext = createContext<FocusValue | null>(null);

export function useFocus(): FocusValue {
  const value = useContext(FocusContext);
  if (!value) throw new Error("useFocus must be used inside FocusProvider");
  return value;
}

function loadSaved(): FocusSession | null {
  try {
    return readSession(sessionStorage.getItem(FOCUS_STORAGE_KEY));
  } catch {
    return null;
  }
}

function save(session: FocusSession | null) {
  try {
    if (session) sessionStorage.setItem(FOCUS_STORAGE_KEY, JSON.stringify(session));
    else sessionStorage.removeItem(FOCUS_STORAGE_KEY);
  } catch {
    // Private windows can refuse storage. The session still works; it just won't survive a reload.
  }
}

export function FocusProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<FocusSession | null>(loadSaved);
  const [ended, setEnded] = useState<FocusEnded | null>(null);
  const [blocked, setBlocked] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const blockedTimer = useRef<number | undefined>(undefined);
  // The latest session for the callbacks below, so ending one reads it
  // directly instead of from inside a state updater, which React may run twice.
  const sessionRef = useRef(session);
  sessionRef.current = session;

  useEffect(() => save(session), [session]);

  const flashBlocked = useCallback(() => {
    setBlocked(true);
    window.clearTimeout(blockedTimer.current);
    blockedTimer.current = window.setTimeout(() => setBlocked(false), 4000);
  }, []);
  useEffect(() => () => window.clearTimeout(blockedTimer.current), []);

  const start = useCallback((kind: FocusKind, endsAt?: number) => {
    setEnded(null);
    setSession({ kind, path: window.location.pathname, startedAt: Date.now(), endsAt: endsAt ?? null, leaves: 0 });
    // Full screen is what makes it feel like an exam hall, but it is a nice
    // extra: a browser that refuses it still gets everything else.
    document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, []);

  const end = useCallback(() => {
    const current = sessionRef.current;
    if (!current) return;
    setEnded(endSession(current, Date.now()));
    setSession(null);
  }, []);

  // Back, forward, a link the hiding missed, a bookmark typed into the
  // address bar of this tab: all of them land here, and all go back.
  useEffect(() => {
    if (session && location.pathname !== session.path) {
      navigate(session.path, { replace: true });
      flashBlocked();
    }
  }, [session, location.pathname, navigate, flashBlocked]);

  // Links are stopped before they go anywhere, in the capture phase so this
  // runs ahead of React Router's own click handling, which then sees
  // defaultPrevented and leaves the page alone. Links inside generated text
  // (to Wikipedia, say) are stopped too: an exam with a browser open is not one.
  useEffect(() => {
    if (!session) return;
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!(link instanceof HTMLAnchorElement) || link.hasAttribute("download")) return;
      if (!leavesPage(link.href, session, window.location.href)) return;
      event.preventDefault();
      event.stopPropagation();
      flashBlocked();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [session, flashBlocked]);

  // Closing the tab or reloading gets the browser's own "Leave site?" prompt.
  // A reload that goes ahead still comes back to the session, from sessionStorage.
  useEffect(() => {
    if (!session) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [session]);

  // Each trip away counts once, however it happens: switching tab hides the
  // page, while switching to another window or app only blurs it, and doing
  // both fires both. `away` joins them into one.
  const active = session !== null;
  useEffect(() => {
    if (!active) return;
    let away = document.visibilityState === "hidden";
    const leave = () => {
      if (away) return;
      away = true;
      setSession((current) => (current ? { ...current, leaves: current.leaves + 1 } : current));
    };
    const back = () => {
      if (document.visibilityState === "visible") away = false;
    };
    const onVisibility = () => (document.visibilityState === "hidden" ? leave() : back());
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", leave);
    window.addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", leave);
      window.removeEventListener("focus", back);
    };
  }, [active]);

  // Pens down when the exam's time is up. Checked on load too, for a tab
  // reopened after the time ran out while it was closed.
  const endsAt = session?.endsAt ?? null;
  useEffect(() => {
    if (endsAt === null) return;
    const check = () => {
      const current = sessionRef.current;
      if (current && timeIsUp(current, Date.now())) end();
    };
    check();
    const tick = window.setInterval(check, 1000);
    return () => window.clearInterval(tick);
  }, [endsAt, end]);

  useEffect(() => {
    if (!active && document.fullscreenElement) document.exitFullscreen?.().catch(() => undefined);
  }, [active]);

  const value: FocusValue = { session, ended, start, end, dismissEnded: () => setEnded(null), blocked };
  return <FocusContext.Provider value={value}>{children}</FocusContext.Provider>;
}

/** Takes the place of the menus next to the logo while a session runs. */
export function FocusBar() {
  const { t } = useLanguage();
  const { session, end, blocked } = useFocus();
  const [now, setNow] = useState(() => Date.now());
  const [confirming, setConfirming] = useState(false);
  const [fullScreen, setFullScreen] = useState(() => document.fullscreenElement !== null);

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);

  useEffect(() => {
    const onChange = () => setFullScreen(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  if (!session) return null;
  const f = t.focus;
  const exam = session.kind === "exam";
  const clock = focusClock(session, now);
  const Icon = exam ? Timer : Crosshair;

  return (
    <div className={`focus-bar${exam ? " focus-bar-exam" : ""}`} role="region" aria-label={exam ? f.examMode : f.focusMode}>
      <span className="focus-bar-mode">
        <Icon size={17} strokeWidth={ICON_STROKE} aria-hidden />
        <span className="focus-bar-mode-label">{exam ? f.examMode : f.focusMode}</span>
      </span>
      <span className="focus-bar-clock" role="timer">
        {exam ? f.timeLeft(clock) : f.timeSoFar(clock)}
      </span>
      {session.leaves > 0 && <span className="focus-bar-leaves">{f.leaves(session.leaves)}</span>}
      <span className="focus-bar-blocked" aria-live="polite">
        {blocked ? (exam ? f.blockedExam : f.blockedFocus) : ""}
      </span>
      <span className="focus-bar-actions">
        {!fullScreen && document.documentElement.requestFullscreen && (
          <button
            type="button"
            className="button-quiet small-button"
            onClick={() => document.documentElement.requestFullscreen().catch(() => undefined)}
          >
            <Maximize size={15} strokeWidth={ICON_STROKE} aria-hidden /> {f.fullScreen}
          </button>
        )}
        {confirming ? (
          <>
            <span className="focus-bar-confirm">{exam ? f.confirmExam : f.confirmFocus}</span>
            <button
              type="button"
              className="button small-button"
              onClick={() => {
                setConfirming(false);
                end();
              }}
            >
              {exam ? f.handInNow : f.endNow}
            </button>
            <button type="button" className="button-quiet small-button" onClick={() => setConfirming(false)} autoFocus>
              {f.keepGoing}
            </button>
          </>
        ) : (
          // A step to confirm, on the page rather than in a confirm() box: the
          // box blurs the window in some browsers, which would count as leaving.
          <button type="button" className="button-quiet small-button" onClick={() => setConfirming(true)}>
            {exam ? f.handIn : f.end}
          </button>
        )}
      </span>
    </div>
  );
}

/** What happened, once it is over. Stays until the student closes it, so a time-up while they were writing isn't missed. */
export function FocusSummary() {
  const { t } = useLanguage();
  const { ended, dismissEnded } = useFocus();
  if (!ended) return null;
  const f = t.focus;
  const headline = ended.kind === "focus" ? f.endedFocus(ended.minutes) : ended.timeUp ? f.endedTimeUp : f.endedExam(ended.minutes);
  return (
    <div className="notice focus-summary" role="status">
      <span>
        <strong>{headline}</strong> {ended.leaves === 0 ? f.leftNever : f.leftSome(ended.leaves)}
      </span>
      <button type="button" className="link-button" onClick={dismissEnded}>
        {f.dismiss}
      </button>
    </div>
  );
}
