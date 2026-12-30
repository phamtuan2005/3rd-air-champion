import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import Private from "./routes/Private.tsx";
import Authorization from "./components/destkop/Authorization.tsx";
import TiWork from "./routes/TiWork";
import TiBook from "./routes/TiBook.tsx";
import Front from "./routes/Front.tsx";
import ForAssistants from "./routes/ForAssistants.tsx";
import { installAuthInterceptors } from "./util/authSession.ts";

// Before any component can fire a request: an expired access token is renewed
// and the request retried, rather than failing into empty data.
installAuthInterceptors();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        {/* "/" is TiBook, for guests and for anything reading the address
            (chatbots showed booktthouse.com as "TiMag"); TiMag moved to /mag. */}
        <Route path="/" element={<Front />} />
        <Route
          path="/mag"
          element={
            <Private>
              <App />
            </Private>
          }
        />
        <Route path="/login" element={<Authorization />} />
        <Route path="/book" element={<TiBook />} />
        <Route path="/work" element={<TiWork />} />
        <Route path="/assistant" element={<ForAssistants />} />
        {/* CloudFront answers every address with this app, so one with no
            route here was a white page. TiBook is what a visitor came for. */}
        <Route path="*" element={<Navigate to="/book" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
