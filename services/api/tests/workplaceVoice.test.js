import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "../server.js";
import {defaultRegistry} from "../scenarioRegistry.js";
import {loadVoiceConfig, DEFAULTS} from "../../../voice/config.js";
import {PHONE_BINDING} from "../../../shared/presentation.js";

for (const scenario_id of ["conflicting_priorities", "incorrect_report", "ambiguous_assignment"]) {
  test(`${scenario_id}: voice drafts and guarded NPC audio use the existing shared routes`, async () => {
    const calls = [];
    const config = loadVoiceConfig({VOICE_ENABLED: "1", VOICE_LOCAL_TOKEN: "mock-local-only"});
    const app = createServer({feedbackProviders: {}, voiceConfig: config, voiceProviders: [{
      health: async () => Object.values(DEFAULTS.voiceMap),
      transcribe: async () => ({text: "Please help me understand the task.", duration_ms: 1000}),
      synthesize: async args => {calls.push(args); return {audio: Buffer.from("RIFF"), mime: "audio/wav", provider: "local"};},
    }]});
    await new Promise(resolve => app.server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${app.server.address().port}`;
    const post = async (path, body) => {
      const response = await fetch(base + path, {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify(body)});
      assert.equal(response.status, 200); return response.json();
    };
    try {
      const {session_id} = await post("/sessions", {scenario_id});
      const path = `/sessions/${encodeURIComponent(session_id)}`;
      const draft = await fetch(base + path + "/voice/stt", {method: "POST", headers: {"content-type": "audio/wav"}, body: Buffer.from("RIFF synthetic audio")});
      assert.equal(draft.status, 200);
      assert.equal((await draft.json()).text, "Please help me understand the task.");
      const actors = defaultRegistry.getScenario(scenario_id).spec.npcs;
      for (const actor of actors) {
        const reply = await post(path + "/turn", {npc_id: actor.id, text: "Hello"});
        assert.equal(reply.turn_id, actors.indexOf(actor) + 1);
        assert.equal(reply.speech.mode, "server");
        const audio = await fetch(base + path + `/turns/${reply.speech.turn_id}/audio`);
        assert.equal(audio.status, 200);
        assert.equal(audio.headers.get("content-type"), "audio/wav");
        assert.equal(calls.at(-1).text, reply.npc_reply);
        assert.equal(calls.at(-1).voice, actor.id === "client" ? PHONE_BINDING.voiceId : DEFAULTS.voiceMap[actor.id]);
        assert.ok(reply.public_state.goals.every(goal => goal.status === "pending"));
      }
    } finally {await new Promise(resolve => app.server.close(resolve));}
  });
}


for (const [scenario_id, text] of [
  ["conflicting_priorities", "Both tasks need me today and I cannot complete both requests in full without a split."],
  ["incorrect_report", "The report totals differ from the source records, and I sent the original report."],
  ["ambiguous_assignment", "What decision should this review support and who is the audience?"],
]) test(`${scenario_id}: bound acknowledgements are authored, unbound dialogue delegates`, async () => {
  const {createOfflineProviders} = await import("../offlineProviders.js");
  const offline = createOfflineProviders(defaultRegistry.getScenario(scenario_id));
  let npcCalls = 0;
  const paid = async request => {
    if (request.role === "classifier") return offline.classifyProviderFor(JSON.parse(request.messages[0].content).message)(request);
    npcCalls++;
    return {text: "What would you like to discuss?"};
  };
  const app = createServer({debug: true, feedbackProviders: {}, workplaceProvider: paid, voiceConfig: loadVoiceConfig({})});
  await new Promise(resolve => app.server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const post = async (path, body) => (await fetch(base + path, {method: "POST", headers: {"content-type": "application/json"}, body: JSON.stringify(body)})).json();
  try {
    const {session_id} = await post("/sessions", {scenario_id});
    const path = `/sessions/${encodeURIComponent(session_id)}/turn`;
    const ack = await post(path, {npc_id: "maya", text});
    assert.equal(ack._debug.source, "authored");
    assert.equal(ack.public_state.goals.find(goal => goal.id === "G1").status, "done");
    assert.equal(npcCalls, 0);
    const free = await post(path, {npc_id: "maya", text: "Hello"});
    assert.equal(free._debug.source, "llm");
    assert.equal(npcCalls, 1);
  } finally {await new Promise(resolve => app.server.close(resolve));}
});

test("a rejected authored acknowledgement cannot grant a goal", async () => {
  const engine = await import("../../../engine/engine.js");
  const {runTurn, createConversation} = await import("../../../llm/pipeline.js");
  const {createOfflineProviders} = await import("../offlineProviders.js");
  const {ASSIGNMENT_G1} = await import("../assignmentPolicy.js");
  const pkg = defaultRegistry.getScenario("ambiguous_assignment");
  const original = pkg.policy.language;
  const runtime = {scenarioId: pkg.spec.id, schemaVersion: pkg.identity.schemaVersion, policyId: pkg.policy.id,
    policyVersion: pkg.policy.version, engine: pkg.policy.engine, rules: pkg.policy.rules, identity: pkg.identity, spec: pkg.spec,
    language: {...original, canonCheck: input => input.text === ASSIGNMENT_G1 ? [{code: "canon_test_reject"}] : original.canonCheck(input)}};
  const session = engine.createSession(pkg.spec, {seed: 7, locale: "en", runtime});
  session.identity = pkg.identity;
  const offline = createOfflineProviders(pkg);
  const text = "What decision should this support and who is the audience?";
  const result = await runTurn({session, scenario: pkg.spec, convo: createConversation(), npcId: "maya", text,
    engine, runtime, store: offline.store, providers: {classify: offline.classifyProviderFor(text), npc: async () => {throw new Error("must not generate a bound acknowledgement");}}});
  assert.equal(result.usedFallback, true);
  assert.equal(session.goals.G1.status, "pending");
  assert.ok(result.trace.guardEvents.some(event => event.codes.includes("canon_test_reject")));
});
