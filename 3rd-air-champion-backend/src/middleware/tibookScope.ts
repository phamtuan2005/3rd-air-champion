import { Request, Response, NextFunction } from "express";
import { isManager, isTiBook } from "./requireManager";
import { tibookReadScrubber } from "../util/tibookScrub";

// Behind the JWT gate, who gets what (2026-12-20).
//
// authenticateToken only asks "is the token real?", and TiBook's token is real
// and public: its login is in TiBook's bundle (util/tibookScrub). Most routes
// behind the gate never asked anything more, so a TiBook visitor with devtools
// could read every guest and change the door code, delete a room or rewrite a
// booking. Now:
//
//   - the host and cohosts reach everything, as before;
//   - TiBook's login reaches only the reads TiBook makes, and what comes back
//     has the codes, the address and the guests taken out;
//   - any other role is turned away, so a role added later starts locked out.
//
// 401, not 403, for the CloudFront reason in authenticateJWT.
export const tibookScope = (req: Request, res: Response, next: NextFunction) => {
  const user = (req as any).user;
  if (isManager(user)) return next();
  if (isTiBook(user)) {
    const scrub = tibookReadScrubber(req.method, req.path);
    if (scrub) {
      const send = res.json.bind(res);
      res.json = ((body: any) => send(res.statusCode < 400 ? scrub(body) : body)) as any;
      return next();
    }
  }
  return res.status(401).json({ error: "This is for the host's account only" });
};
