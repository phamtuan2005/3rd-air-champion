import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { SMILES, type MoleculeLookup } from "@tilearn/shared";
import { englishName } from "./germanNames.js";

// Turning a name a student typed ("3-methylhexan-2-one") into a structure.
//
// This is done by OPSIN, the name parser from Cambridge: it reads IUPAC names
// by the nomenclature rules and refuses a name it cannot read, rather than
// guessing. It is never asked of Claude. A structure drawn wrong under a
// correct name teaches the wrong chemistry, and a language model can give a
// plausible wrong one.
//
// OPSIN is Java, and running it here would mean every computer running
// TiLearn needs Java, so the server uses OPSIN's public web service. Only the
// name goes there, nothing about the student. Common names ("aspirin",
// "caffeine") are not IUPAC, so OPSIN turns them down; for those, PubChem's
// name lookup is asked next, and its IUPAC name is passed on, so the student
// sees the systematic name too. In between, a German name OPSIN can't read is
// tried again in English (germanNames.ts), since OPSIN reads only English.
//
// Each name is looked up once and saved (data/molecules/), so a molecule a
// class keeps drawing costs the services nothing after the first time, and
// still draws if they are down.

const OPSIN = "https://www.ebi.ac.uk/opsin/ws/";
const PUBCHEM = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/";
const TIMEOUT_MS = 10_000;
export const MAX_MOLECULE_NAME = 300;

export type Fetch = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;

/** No such molecule: neither service could read the name. */
export class UnknownMolecule extends Error {}
/** Neither service answered, so whether the name is right is not known. */
export class LookupUnavailable extends Error {}

// "propan-2-ol " and "propan-2-ol" are the same molecule, so spacing is
// tidied. Case is NOT folded: in a stereo name a lower-case r or s
// (pseudo-asymmetric centre) is a different molecule from R or S.
const keyOf = (name: string) => name.trim().replace(/\s+/g, " ");

export class MoleculeNames {
  private inFlight = new Map<string, Promise<MoleculeLookup>>();

  constructor(
    private dataDir: string,
    private fetchImpl: Fetch = fetch as unknown as Fetch,
  ) {}

  async lookup(name: string): Promise<MoleculeLookup> {
    const key = keyOf(name);
    const saved = await this.read(key);
    if (saved) return saved;
    // Two students drawing the same new molecule at once ask the services once.
    const running = this.inFlight.get(key);
    if (running) return running;
    const work = this.ask(key)
      .then(async (found) => {
        await this.save(key, found);
        return found;
      })
      .finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, work);
    return work;
  }

  private async ask(name: string): Promise<MoleculeLookup> {
    let reached = false;
    const opsin = async (asked: string): Promise<string | null> => {
      try {
        const res = await this.fetchImpl(`${OPSIN}${encodeURIComponent(asked)}.smi`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        reached = true;
        // OPSIN answers a name it can't read with 404 and a sentence saying why.
        if (!res.ok) return null;
        const smiles = (await res.text()).trim();
        return SMILES.test(smiles) ? smiles : null;
      } catch {
        // Down or slow: PubChem may still know the name.
        return null;
      }
    };
    const asTyped = await opsin(name);
    if (asTyped) return { smiles: asTyped, source: "opsin", readAs: null };
    // Second, as German: tried only after the name as typed, so a name that
    // is already English is never changed (see germanNames.ts).
    const english = englishName(name);
    if (english) {
      const translated = await opsin(english);
      if (translated) return { smiles: translated, source: "opsin", readAs: english };
    }
    try {
      const res = await this.fetchImpl(`${PUBCHEM}${encodeURIComponent(name)}/property/SMILES,IUPACName/JSON`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      reached = true;
      if (res.ok) {
        const body = JSON.parse(await res.text()) as { PropertyTable?: { Properties?: { SMILES?: string; IUPACName?: string }[] } };
        const first = body.PropertyTable?.Properties?.[0];
        if (first?.SMILES && SMILES.test(first.SMILES)) {
          return { smiles: first.SMILES, source: "pubchem", readAs: first.IUPACName?.slice(0, MAX_MOLECULE_NAME) ?? null };
        }
      }
    } catch {
      // Handled below with the rest.
    }
    if (!reached) throw new LookupUnavailable();
    throw new UnknownMolecule();
  }

  private file(key: string) {
    // Hashed: a name holds commas, brackets and primes no file system wants.
    return path.join(this.dataDir, "molecules", `${crypto.createHash("sha256").update(key).digest("hex").slice(0, 32)}.json`);
  }

  private async read(key: string): Promise<MoleculeLookup | null> {
    try {
      const saved = JSON.parse(await fs.readFile(this.file(key), "utf8")) as MoleculeLookup & { name?: string };
      return SMILES.test(saved.smiles) ? { smiles: saved.smiles, source: saved.source, readAs: saved.readAs ?? null } : null;
    } catch {
      return null;
    }
  }

  private async save(key: string, found: MoleculeLookup) {
    try {
      const file = this.file(key);
      await fs.mkdir(path.dirname(file), { recursive: true });
      // The name is kept beside the answer so a person reading the folder knows what each file is.
      await fs.writeFile(file, JSON.stringify({ name: key, ...found }, null, 2), "utf8");
    } catch {
      // Not saved: the next ask for this name goes to the services again.
    }
  }
}
