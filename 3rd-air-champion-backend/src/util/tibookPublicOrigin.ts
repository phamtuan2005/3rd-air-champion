import { TIBOOK_ORIGIN, cleanOrigin } from "../shared/generated/util/tibookSite";

/**
 * The address TiBook is published at, for links the backend writes into the
 * room pages and the public API's description. TIBOOK_ORIGIN in the shared
 * util/tibookSite is the one place it is set; TIBOOK_PUBLIC_ORIGIN in the
 * backend's .env only overrides it, to try a domain before committing it.
 */
export const tibookPublicOrigin = () => cleanOrigin(process.env.TIBOOK_PUBLIC_ORIGIN || TIBOOK_ORIGIN);

/**
 * Whether a browser request comes from TiBook's own address, or its www.
 * name. The site calls the backend through CloudFront's /api on the same
 * address, and a browser still sends an Origin on a POST, so CORS has to know
 * it. Read from the code rather than only CLIENT_ORIGIN in .env, so that
 * moving the address (TIBOOK_ORIGIN) can't leave bookings refused on the new
 * one because an .env line was missed.
 */
export const isTibookOrigin = (origin: string) => {
  const own = new URL(tibookPublicOrigin());
  let asked: URL;
  try {
    asked = new URL(origin);
  } catch {
    return false;
  }
  const host = asked.host.replace(/^www\./, "");
  return asked.protocol === own.protocol && host === own.host.replace(/^www\./, "");
};
