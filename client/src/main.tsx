import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "katex/dist/katex.min.css";
import "./styles.css";
import { Layout } from "./Layout";
import { LanguageProvider, useLanguage } from "./i18n";
import { Home } from "./pages/Home";
import { MaterialPage } from "./pages/MaterialPage";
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
            <Route
              path="notes/:id"
              element={
                <Suspense fallback={<WorkspaceLoading />}>
                  <WorkspacePage />
                </Suspense>
              }
            />
            <Route path=":subject/:id/:kind?" element={<MaterialPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </LanguageProvider>
  </StrictMode>,
);
