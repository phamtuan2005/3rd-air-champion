/* TiMag's phone alerts, loaded into the app's service worker (vite.config,
 * workbox.importScripts). The server sends a booking-request alert here
 * (backend util/pushAlert); this shows it even when TiMag is closed, and a tap
 * opens TiMag on its Requests screen.
 *
 * Plain JS in public/, not part of the bundle: the service worker is generated
 * by workbox and this file is pulled into it as is. */

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "TiMag", {
      body: data.body || "",
      icon: "/timag-icon-192.png",
      badge: "/timag-icon-192.png",
      // The same guest sending again replaces their alert instead of stacking.
      tag: data.tag || "timag",
      // ...but still buzzes, because a replaced alert is still a new request.
      renotify: true,
      data: { url: data.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/mag", self.location.origin);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // TiMag lives at /mag (at "/" before 2026-12-18, which is TiBook now);
      // TiBook and TiWork share this worker and must not be the window a
      // host's alert lands in.
      const timag = windows.find((w) => new URL(w.url).pathname.startsWith("/mag"));
      if (timag) {
        await timag.focus();
        // Already open: tell it to show Requests rather than reloading the page
        // under whatever the host was doing.
        timag.postMessage({ type: "timag-open", open: url.searchParams.get("open") });
        return;
      }
      await self.clients.openWindow(url.href);
    })(),
  );
});
