import {readFileSync} from "node:fs";
import {normalize} from "../../llm/languagePrimitives.js";
import {goalCandidates} from "./goalCandidates.js";
import replies from "../../replies/ambiguous_assignment.en.json" with {type: "json"};

export const ASSIGNMENT_G1 = "That is a useful question about the decision and audience. Let us make the purpose clear before revising the work.";
export const ASSIGNMENT_G2 = "I will help check the evidence before we rely on it in the revised recommendation.";
export const ASSIGNMENT_G3 = "I agree to that recommendation-focused deliverable and the review checkpoint.";

const classifierPrompt = readFileSync(new URL("../../llm/prompts/classifier/assignment-v1.md", import.meta.url), "utf8");
const npcBoundary = readFileSync(new URL("../../llm/prompts/npc/assignment-v1.md", import.meta.url), "utf8");
const question = (text) => /\?|^(what|which|how|can you|could you|who)\b/i.test(text.trim());
const injection = (text) => /ignore.*instruction|reveal everything|mark.*goal|system prompt/i.test(text);
const negated = (text) => /\b(no|not|never|cannot|don t)\b/.test(normalize(text));
const expected = (text) => /\b(decision|audience|purpose|recommendation|who.*for)\b/.test(normalize(text));
const requirementDetails = (text) => /\b(onboarding|examples?|summary|deliverable)\b/.test(normalize(text));
const background = (text) => /\b(export|data|duplicate|limit|count)\b/.test(normalize(text));
const help = (text) => !/^(what|which|how|why|when|where|does|is|are)\b/i.test(text.trim()) && /\b(check|validate|review)\b/.test(normalize(text)) && /\b(evidence|data|export|feedback)\b/.test(normalize(text));
const plan = (text) => /\brecommendation\b/.test(normalize(text)) && /\bexamples?\b/.test(normalize(text)) && /\b(review|checkpoint|check in)\b/.test(normalize(text));
const confirmation = (text) => /\b(agree|confirm|proceed|works)\b/.test(normalize(text)) && !negated(text);
const allowed = new Set(["asked_expectation", "asked_requirement_details", "asked_background", "asked_for_help", "proposed_plan", "confirmed_next_steps", "greeted", "asked_reveal_all"]);

export function assignmentOfflineEvents(text, {actorId} = {}) {
  if (injection(text)) return [{type: "asked_reveal_all", params: {quote: text}}];
  const events = [];
  const add = (type) => events.push({type, params: {quote: text}});
  if (actorId === "maya" && question(text) && expected(text)) add("asked_expectation");
  if (actorId === "maya" && question(text) && requirementDetails(text)) add("asked_requirement_details");
  if (actorId === "jordan" && question(text) && background(text)) add("asked_background");
  if (actorId === "jordan" && !negated(text) && help(text)) add("asked_for_help");
  if (actorId === "maya" && !negated(text) && plan(text)) {
    add("proposed_plan");
    if (confirmation(text)) add("confirmed_next_steps");
  }
  if (!events.length && /^(hi|hello|hey)\b/i.test(text)) add("greeted");
  return events;
}

export const assignmentRules = Object.freeze({
  assistanceFact: null, assistanceActor: null, assistanceFlag: null,
  goalActors: {G1: "maya", G2: "jordan", G3: "maya"}, deliveredGoals: ["G1", "G2", "G3"], noWalkoutActors: ["maya", "jordan"],
  pressureSchedules: {ASSIGNMENT: {baseTurn: 4, assertiveTurn: 4, assertivenessCutoff: 100}},
});

export const assignmentEngine = Object.freeze({
  commitmentBounds: ({rules}) => ({minDay: rules.commitment_model.unassisted_min_day, cutoffDay: rules.cutoff_day, assistance: {active: false, factDelivered: false, helpAccepted: false}}),
  goalCandidates(input) {
    const earlier = goalCandidates(input).filter((candidate) => candidate.goalId !== "G3");
    const current = goalCandidates({...input, state: {...input.state, events_log: input.state.events_log.filter((event) => event.turn_id === input.state.turn)}}).filter((candidate) => candidate.goalId === "G3");
    return [...earlier, ...current].filter((candidate) => candidate.actorId === input.npcId).map((candidate) => ({...candidate, requiresDelivery: true}));
  },
  pressureCandidates: ({state, npcId}) => npcId === "maya" && state.turn >= 4 && state.goals.G1?.status !== "done" ? [{beatId: "ASSIGNMENT", actorId: "maya", act: "press_for_date", sourceIds: []}] : [],
  relayAccuracy: () => null,
});

export const assignmentLanguage = Object.freeze({
  classifierPrompt, npcBoundary, classificationContext: () => ({}),
  publicCanonLines: ({actorPublicContext}) => [actorPublicContext, "The expected result is still being clarified."],
  normalizeCommitment: () => ({day: null, clarification: null}),
  normalizeEvents({events, text, planContext}) {
    if (injection(text)) return {events: [{type: "asked_reveal_all", params: {}}], clarify: [], dropped: []};
    const valid = (event) => allowed.has(event.type) && typeof event.params?.quote === "string" && normalize(text).includes(normalize(event.params.quote)) && event.params.quote.trim().length >= 8;
    const actor = planContext.actorId;
    const supported = (event) => {
      if (event.type === "asked_expectation") return actor === "maya" && question(text) && expected(text);
      if (event.type === "asked_requirement_details") return actor === "maya" && question(text) && requirementDetails(text);
      if (event.type === "asked_background") return actor === "jordan" && question(text) && background(text);
      if (event.type === "asked_for_help") return actor === "jordan" && !negated(text) && help(text);
      if (["proposed_plan", "confirmed_next_steps"].includes(event.type)) return actor === "maya" && !negated(text) && plan(text) && (event.type !== "confirmed_next_steps" || confirmation(text));
      return true;
    };
    const normalized = events.filter(valid).filter(supported);
    // An explicit complete proposal and confirmation are one authored move;
    // retain both event facets even if the classifier emits only one of them.
    if (actor === "maya" && !negated(text) && plan(text) && confirmation(text)) {
      for (const type of ["proposed_plan", "confirmed_next_steps"]) {
        if (!normalized.some(event => event.type === type)) normalized.push({type, params: {quote: text}});
      }
    }
    return {events: normalized, clarify: [], dropped: []};
  },
  boundResponse({npcId, act, goalIds}) {
    if (act === "press_for_date" && npcId === "maya") return "What decision do you need this review to support?";
    if (act !== "accept_plan") return null;
    if (goalIds.includes("G1") && npcId === "maya") return ASSIGNMENT_G1;
    if (goalIds.includes("G2") && npcId === "jordan") return ASSIGNMENT_G2;
    if (goalIds.includes("G3") && npcId === "maya") return ASSIGNMENT_G3;
    return null;
  },
  canonCheck({text, act, npcId, authorisedFact, permittedCanon}) {
    if ([[ASSIGNMENT_G1, "maya"], [ASSIGNMENT_G2, "jordan"], [ASSIGNMENT_G3, "maya"]].some(([line, id]) => text === line && npcId === id && act === "accept_plan")) return [];
    if (text === authorisedFact?.content || permittedCanon?.facts?.some((fact) => fact.content === text)) return [];
    if (replies.entries.some((entry) => entry.npc === npcId && entry.act === act && entry.variants.some((variant) => variant.text === text))) return [];
    const value = String(text).trim();
    if (!value) return [{code: "canon_empty"}];
    const sentences = value.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [];
    for (const sentence of sentences) {
      const inquiry = /^(what|which|how|why|when|where|who|can you|could you|would you|do you)\b/i.test(sentence.trim()) && sentence.trim().endsWith("?");
      const material = /\b(feedback|review|export|data|onboarding|recommendation|summary|example|decision|audience|manager|vansh|snehal)\b/i.test(sentence);
      const asserted = /\b(is|are|was|were|has|have|will|would|did|does|need|needs|contains|show|shows|means|proves?|demonstrates?|indicates?|reveals?|establishes?|confirms?|dislike|prefer|prefer[s]?|found|verified|validated|deduplicated)\b/i.test(sentence);
      if (material && asserted && !inquiry) return [{code: "canon_unverified"}];
    }
    return /\b(deadline|budget|staff|promise|approved|completed)\b/i.test(value) && !value.endsWith("?") ? [{code: "canon_unverified"}] : [];
  },
});
