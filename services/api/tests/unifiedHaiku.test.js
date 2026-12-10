import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "../server.js";
import {loadVoiceConfig} from "../../../voice/config.js";
import {readFileSync} from "node:fs";

test("one explicit Haiku provider captures every role for all five scenarios on one server", async () => {
  let classifierCalls = 0;
  const provider = async request => {
    assert.equal(request.role, "classifier"); classifierCalls++;
    return {text: JSON.stringify({events: []})};
  };
  const app = createServer({deadlineProvider: provider, hrProvider: provider, workplaceProvider: provider, voiceConfig: loadVoiceConfig({})});
  await new Promise(resolve => app.server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  try {
    const catalog = await (await fetch(base + "/scenarios")).json();
    assert.equal(catalog.length, 5);
    for (const scenario of catalog) {
      const made = await (await fetch(base + "/sessions", {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify({scenario_id: scenario.id})})).json();
      const context = app.resolveSessionContext(made.session_id);
      assert.equal(context.classifierProvider, provider);
      assert.equal(context.npcProvider, provider);
      assert.equal(context.feedbackProviders.judge, provider);
      assert.equal(context.feedbackProviders.coach, provider);
      assert.ok(Object.values(context.manifest.roles).every(role => role.model === "claude-haiku-5-5"));
      if (scenario.id === "missed_deadline") {
        assert.equal(context.manifest.roles.classifier.promptVersion, "v4");
        assert.equal(context.manifest.roles.npc.promptVersion, "v6");
      }
    }
    assert.equal(classifierCalls, 0, "configuration/session creation must not call a provider");
  } finally {await new Promise(resolve => app.server.close(resolve));}
});

test("the unified launcher disables Groq and pins one shared approved phase", () => {
  const source = readFileSync(new URL("../../../scripts/workplace-demo.mjs", import.meta.url), "utf8");
  assert.match(source, /process\.env\.LLM_PROVIDER = "offline"/);
  assert.match(source, /delete process\.env\.GROQ_API_KEY/);
  assert.equal((source.match(/createAnthropicProvider\(/g) || []).length, 1);
  assert.match(source, /claude-all-scenarios-phase1\.json/);
  assert.match(source, /hrProvider: provider, workplaceProvider: provider, deadlineProvider: provider/);
});
