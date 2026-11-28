import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "katex/dist/katex.min.css";
// Bundled rather than left to the system: styles.css asked for Inter for a
// long time without loading it, so the site looked different on every machine.
import "@fontsource-variable/inter";
import "./styles.css";
import { Layout } from "./Layout";
import { LanguageProvider, useLanguage } from "./i18n";
import { Home } from "./pages/Home";
import { SubjectPage } from "./pages/SubjectPage";

// Loaded on first visit: the three formula sheets are only needed on this page.
const FormulaSheetPage = lazy(() => import("./pages/FormulaSheetPage"));

// Same again: the problem sets are far longer than the sheets, and only this
// page needs them.
const PracticePage = lazy(() => import("./pages/PracticePage"));

// And again for the flashcards, which are the formula sheets dealt out one at
// a time rather than a second copy of them.
const FlashcardsPage = lazy(() => import("./pages/FlashcardsPage"));

// And the workspace, which brings the PDF reader with it, the biggest thing in
// the app, for students who never open it.
const WorkspacePage = lazy(() => import("./pages/WorkspacePage"));

// And a material's own page, which renders Markdown and KaTeX. Imported
// straight in, it made the home page preload Rich and KaTeX for students who
// had only come to pick a subject.
// And focus mode, which brings the document viewer (and with it the PDF reader).
const FocusStart = lazy(() => import("./pages/FocusPage").then((m) => ({ default: m.FocusStart })));
const FocusSession = lazy(() => import("./pages/FocusPage").then((m) => ({ default: m.FocusSession })));

const MaterialPage = lazy(() => import("./pages/MaterialPage").then((m) => ({ default: m.MaterialPage })));

function SheetLoading() {
  const { t } = useLanguage();
  return <p className="muted">{t.sheet.loading}</p>;
}

function PracticeLoading() {
  const { t } = useLanguage();
  return <p className="muted">{t.practice.loading}</p>;
}

function WorkspaceLoading() {
  const { t } = useLanguage();
  return <p className="muted">{t.workspace.loading}</p>;
}

function PageLoading() {
  const { t } = useLanguage();
  return <p className="muted">{t.loading}</p>;
}

function FlashcardsLoading() {
  const { t } = useLanguage();
  return <p className="muted">{t.flashcards.loading}</p>;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LanguageProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path=":subject" element={<SubjectPage />} />
            <Route
              path=":subject/formulas"
              element={
                <Suspense fallback={<SheetLoading />}>
                  <FormulaSheetPage />
                </Suspense>
              }
            />
            <Route
              path=":subject/practice"
              element={
                <Suspense fallback={<PracticeLoading />}>
                  <PracticePage />
                </Suspense>
              }
            />
            <Route
              path=":subject/flashcards"
              element={
                <Suspense fallback={<FlashcardsLoading />}>
                  <FlashcardsPage />
                </Suspense>
              }
            />
            <Route
              path=":subject/:id/workspace"
              element={
                <Suspense fallback={<WorkspaceLoading />}>
                  <WorkspacePage />
                </Suspense>
              }
            />
            {/* Before :subject, which would otherwise read "focus" as a subject. */}
            <Route
              path="focus"
              element={
                <Suspense fallback={<PageLoading />}>
                  <FocusStart />
                </Suspense>
              }
            />
            <Route
              path="focus/:id"
              element={
                <Suspense fallback={<PageLoading />}>
                  <FocusSession />
                </Suspense>
              }
            />
            <Route
              path="notes/:id"
              element={
                <Suspense fallback={<WorkspaceLoading />}>
                  <WorkspacePage />
                </Suspense>
              }
            />
            <Route
              path=":subject/:id/:kind?"
              element={
                <Suspense fallback={<PageLoading />}>
                  <MaterialPage />
                </Suspense>
              }
            />
          </Route>
        </Routes>
      </BrowserRouter>
    </LanguageProvider>
  </StrictMode>,
);
