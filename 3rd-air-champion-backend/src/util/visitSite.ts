// The address a TiBook visit came in on, as a bare host name:
// "booktthouse.com", "www.booktthouse.com", "d1f5i4gx320d8t.cloudfront.net".
//
// The page says it (tibookVisitOperations sends `site`), because the backend
// sits behind CloudFront and cannot see the name the guest typed. A phone still
// running an older TiBook sends nothing, so the browser's own Origin header is
// the fallback: browsers send it on a POST.
//
// Anyone can call the visit route, so this is held to the shape of a host name
// (with a port, for localhost) and nothing else can be stored through it.
const HOST = /^[a-z0-9](?:[a-z0-9-]{0,62}\.)*[a-z0-9-]{1,63}(?::\d{1,5})?$/;

const clean = (value: unknown): string => {
  if (typeof value !== "string") return "";
  const host = value.trim().toLowerCase();
  return host.length <= 253 && HOST.test(host) ? host : "";
};

export const visitSite = (sent: unknown, origin: string | undefined): string => {
  const fromPage = clean(sent);
  if (fromPage) return fromPage;
  if (!origin) return "";
  try {
    return clean(new URL(origin).host);
  } catch {
    return "";
  }
};
