import { createApp } from "./app.js";
import { config } from "./config.js";
import { ClaudeGenerator } from "./generate.js";
import { MaterialStore } from "./store.js";

const app = createApp({ store: new MaterialStore(config.dataDir), generator: new ClaudeGenerator() });

app.listen(config.port, () => {
  console.log(`TiLearn server on http://localhost:${config.port} (data in ${config.dataDir})`);
  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn(
      "ANTHROPIC_API_KEY is not set. Unless you signed in with `ant auth login`, uploads will work but summaries, quizzes and exams will not.",
    );
  }
});
