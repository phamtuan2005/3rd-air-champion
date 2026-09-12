import { Link, Outlet } from "react-router-dom";

export function Layout() {
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden>
            Ti
          </span>
          TiLearn
        </Link>
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  );
}
