import { useEffect } from "react";

/**
 * /assistant: on to /llms.txt, the page that explains TiBook's connector for AI
 * assistants, the public API and how to book for a guest.
 *
 * Nothing was ever at this address. The connector is at /api/assistant/mcp, and
 * whoever dropped the rest of that address got a white page (Anh-Tuan,
 * 2026-12-29). Sent on rather than given words of its own: llms.txt is built
 * from the same facts as every other page, and a second copy would drift.
 *
 * A real navigation, not the router's: llms.txt is a file, not a page of this
 * app. replace(), so Back does not land here and bounce forward again.
 */
const ForAssistants = () => {
  useEffect(() => {
    window.location.replace("/llms.txt");
  }, []);
  return null;
};

export default ForAssistants;
