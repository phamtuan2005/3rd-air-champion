import { createApp } from "./app.js";
import { config } from "./config.js";
import { ClaudeGenerator } from "./generate.js";
import { MoleculeNames } from "./molecules.js";
import { MaterialStore } from "./store.js";

const app = createApp({
  store: new MaterialStore(config.dataDir),
  generator: new ClaudeGenerator(),
  molecules: new MoleculeNames(config.dataDir),
});

app.listen(config.port, config.host, () => {
  const reach = config.host === "127.0.0.1" || config.host === "localhost" ? "this computer only" : "open to other devices, with no sign-in";
  console.log(`TiLearn server on http://${config.host}:${config.port} (${reach}; data in ${config.dataDir})`);
  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn(
      "ANTHROPIC_API_KEY is not set. Unless you signed in with `ant auth login`, uploads will work but summaries, quizzes and exams will not.",
    );
  }
});
