import { Navigate, useLocation } from "react-router";
import { getToken } from "../util/authSession";
import TiBook from "./TiBook";

/**
 * "/": TiBook. It was TiMag until 2026-12-18, and anything that read the
 * address without running the app (chatbots, link previews) called
 * booktthouse.com "TiMag". The host's TiMag moved to /mag.
 *
 * A browser signed in to TiMag goes on to /mag instead, keeping ?open= from a
 * push alert: the TiMag already installed on the host's phone still opens "/"
 * until the phone re-reads its manifest, and old alerts point at "/?open=…".
 * The host can still see the guest's view at /book.
 */
const Front = () => {
  const { search, hash } = useLocation();
  if (getToken()) return <Navigate to={{ pathname: "/mag", search, hash }} replace />;
  return <TiBook />;
};

export default Front;
