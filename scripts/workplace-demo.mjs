// Explicit Haiku-only preview. All five scenarios share one approved persistent phase.
import {fileURLToPath} from "node:url";
import {createAnthropicProvider} from "../llm/providers/anthropic.js";

if (process.env.RUN_LIVE !== "1" || !process.env.ANTHROPIC_API_KEY?.trim()) {
  console.error("Workplace preview requires RUN_LIVE=1 and a server-side ANTHROPIC_API_KEY.");
  process.exit(1);
}
const key = process.env.ANTHROPIC_API_KEY;
// Never activate an inherited Groq connection in this Haiku-only preview.
process.env.LLM_PROVIDER = "offline";
delete process.env.GROQ_API_KEY;
delete process.env.ANTHROPIC_API_KEY;
const provider = createAnthropicProvider({apiKey: key,
  budgetPath: fileURLToPath(new URL("../out/claude-all-scenarios-phase1.json", import.meta.url)), maxUsd: 0.10, usageMode: "human-demo"});
const {createServer} = await import("../services/api/server.js");
const {createStaticHandler} = await import("../services/static.js");
const {server} = createServer({hrProvider: provider, workplaceProvider: provider, deadlineProvider: provider,
  staticHandler: createStaticHandler(fileURLToPath(new URL("../dist/", import.meta.url)))});
const port = Number(process.env.PORT || 5192);
server.on("error", () => {console.error("Workplace preview could not start on its local port."); process.exitCode = 1;});
server.listen(port, "127.0.0.1", () => console.log(`Workplace preview: http://127.0.0.1:${port}/ (all five scenarios: Haiku only; one shared persistent $0.10 cap)`));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.close(() => process.exit()));
