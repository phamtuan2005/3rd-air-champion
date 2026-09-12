import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "katex/dist/katex.min.css";
import "./styles.css";
import { Layout } from "./Layout";
import { Home } from "./pages/Home";
import { MaterialPage } from "./pages/MaterialPage";
import { SubjectPage } from "./pages/SubjectPage";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path=":subject" element={<SubjectPage />} />
          <Route path=":subject/:id/:kind?" element={<MaterialPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
