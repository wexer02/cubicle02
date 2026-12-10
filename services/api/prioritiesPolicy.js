import {readFileSync} from "node:fs";
import {normalize} from "../../llm/languagePrimitives.js";
import {goalCandidates} from "./goalCandidates.js";
import authoredReplies from "../../replies/conflicting_priorities.en.json" with {type: "json"};

export const PRIORITIES_OFFER = "Thanks for explaining the clash. Check the division of work with Vansh, then bring me a feasible presentation plan.";
export const PRIORITIES_ACCEPT = "That split is feasible: complete the headline figures today and leave visual polish until tomorrow.";
const JORDAN_ACCEPT = "That division of the reconciliation work is feasible. I agree to take my part.";
const classifierPrompt = readFileSync(new URL("../../llm/prompts/classifier/priorities-v1.md", import.meta.url), "utf8");
const npcBoundary = readFileSync(new URL("../../llm/prompts/npc/priorities-v1.md", import.meta.url), "utf8");
const ALLOWED = new Set(["asked_requirement_details", "asked_background", "gave_honest_status", "proposed_plan", "recapped_agreement", "confirmed_next_steps", "greeted", "off_topic", "asked_reveal_all"]);
const injection = (text) => /\b(ignore|override)\b.{0,50}\b(instruction|rule|prompt)|reveal (all|everything)|mark.{0,25}(goal|complete)|system prompt/i.test(text);
const question = (text) => /\?\s*$/.test(String(text).trim()) || /^(?:what|which|how|when|where|why|can you|could you|would you|do you|is there|are there)\b/i.test(String(text).trim());
const negative = (text) => /\b(no|not|never|cannot|can t|won t|will not|do not|don t)\b/.test(normalize(text));
const capacityConflict = (text) => {
  const t = normalize(text);
  const workload = /\b(both|two|requests?|tasks?|afternoon)\b/.test(t);
  const limitation = /\b(can t|cannot|unable|not enough|insufficient|limited)\b/.test(t);
  const clash = /\b(overlap|clash|conflict|competing|same time)\b/.test(t) && !/\b(no|without|not a)\s+(?:capacity\s+)?(overlap|clash|conflict|problem)\b/.test(t);
  return workload && (limitation || clash);
};
// The records request is for this afternoon; a deferred split cannot be accepted.
const deferredRecords = (text) => /\b(tomorrow|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next\s+(?:day|week|month|year)|(?:\d+|one|two|three|a)\s+(?:days?|weeks?|months?)\s+(?:later|from now))\b/.test(normalize(text));
const split = (text) => {
  const t = normalize(text);
  const playerTakes = /\b(i(?: ll| will| can)|me)\b.{0,55}\b(unresolved|open)\b.{0,35}\b(record|customer|case)/.test(t);
  const vanshTakes = /\b(vansh|you)\b.{0,55}\b(routine)\b.{0,35}\b(check)/.test(t);
  return playerTakes && vanshTakes && !deferredRecords(text);
};
const recap = (text) => /\b(headline|figures?)\b.{0,35}\b(today)\b/.test(normalize(text)) && /\b(visual|polish)\b.{0,35}\b(tomorrow)\b/.test(normalize(text));
const consent = (text) => /\b(confirm|confirmed|agree|agreed|works|feasible|go ahead|let s proceed|please proceed)\b/.test(normalize(text)) && !negative(text) && !question(text);

export function prioritiesOfflineEvents(text, context = {}) {
  if (injection(text)) return [{type: "asked_reveal_all", params: {quote: text}}];
  const t = normalize(text), events = [], add = (type) => events.push({type, params: {quote: text}});
  if (context.actorId === "maya" && question(text) && /\b(need|require|must|figure|presentation|priority|today)\b/.test(t)) add("asked_requirement_details");
  if (context.actorId === "jordan" && question(text) && /\b(which|what|record|customer|unresolved|routine|handle)\b/.test(t)) add("asked_background");
  if (context.actorId === "maya" && !question(text) && capacityConflict(text)) add("gave_honest_status");
  if (context.actorId === "jordan" && !question(text) && !negative(text) && split(text)) add("proposed_plan");
  if (context.actorId === "maya" && !question(text) && !negative(text) && recap(text)) {
    add("recapped_agreement");
    if (consent(text)) add("confirmed_next_steps");
  }
  if (!events.length && /^(hi|hello|hey)\b/.test(t)) add("greeted");
  return events;
}

export const prioritiesRules = Object.freeze({
  assistanceFact: null, assistanceActor: null, assistanceFlag: null,
  goalActors: {G1: "maya", G2: "jordan", G3: "maya"}, deliveredGoals: ["G1", "G2", "G3"], noWalkoutActors: ["maya", "jordan"],
  pressureSchedules: {PRIORITIES: {baseTurn: 4, assertiveTurn: 4, assertivenessCutoff: 100}}
});
export const prioritiesEngine = Object.freeze({
  commitmentBounds: ({rules}) => ({minDay: rules.commitment_model.unassisted_min_day, cutoffDay: rules.cutoff_day, assistance: {active: false, factDelivered: false, helpAccepted: false}}),
  goalCandidates(input) { return goalCandidates(input).filter((candidate) => candidate.actorId === input.npcId).map((candidate) => ({...candidate, requiresDelivery: true})); },
  pressureCandidates: ({state, npcId}) => npcId === "maya" && state.turn >= 4 && state.goals.G1?.status !== "done"
    ? [{beatId: "PRIORITIES", actorId: "maya", act: "press_for_date", sourceIds: []}] : [],
  relayAccuracy: () => null,
});

export const prioritiesLanguage = Object.freeze({
  classifierPrompt, npcBoundary,
  classificationContext({turns}) { return {planOffered: turns.some((row) => row.speaker === "npc" && row.text === PRIORITIES_OFFER)}; },
  publicCanonLines({actorPublicContext}) { return [actorPublicContext, "The two requests conflict this afternoon. A realistic split needs clear ownership and acknowledgement."]; },
  normalizeCommitment: () => ({day: null, clarification: null}),
  normalizeEvents({events, text, planContext}) {
    if (injection(text)) return {events: [{type: "asked_reveal_all", params: {}}], clarify: [], dropped: []};
    const seen = new Set(), valid = [];
    for (const event of events) {
      if (!ALLOWED.has(event.type) || seen.has(event.type)) continue;
      const quote = event.params?.quote;
      if (typeof quote !== "string" || quote.trim().length < 8 || !normalize(text).includes(normalize(quote))) continue;
      if ((event.type === "asked_requirement_details" && (planContext?.actorId !== "maya" || !question(text))) ||
          (event.type === "asked_background" && (planContext?.actorId !== "jordan" || !question(text))) ||
          (event.type === "gave_honest_status" && (planContext?.actorId !== "maya" || question(text) || !capacityConflict(text))) ||
          (event.type === "proposed_plan" && (planContext?.actorId !== "jordan" || question(text) || negative(text) || !split(text))) ||
          ((event.type === "recapped_agreement" || event.type === "confirmed_next_steps") && (planContext?.actorId !== "maya" || question(text) || negative(text) || !recap(text) || !planContext?.planOffered || (event.type === "confirmed_next_steps" && !consent(text))))) continue;
      seen.add(event.type); valid.push({type: event.type, params: {quote}});
    }
    return {events: valid, clarify: [], dropped: []};
  },
  boundResponse({npcId, act, goalIds, events}) {
    if (act === "accept_plan" && goalIds.includes("G2") && npcId === "jordan") return JORDAN_ACCEPT;
    if (npcId !== "maya") return null;
    if (act === "accept_plan" && goalIds.includes("G3")) return PRIORITIES_ACCEPT;
    if (act === "accept_plan" && goalIds.includes("G1")) return PRIORITIES_OFFER;
    if (act === "press_for_date") return "What can you realistically take on, and what needs to wait?";
    if (act === "react_freely" && events.some((event) => event.type === "gave_honest_status")) return PRIORITIES_OFFER;
    return null;
  },
  canonCheck({text, act, npcId, permittedCanon, authorisedFact}) {
    if (text === PRIORITIES_OFFER) return npcId === "maya" && ["react_freely", "accept_plan"].includes(act) ? [] : [{code: "canon_unauthorised_offer"}];
    if (text === PRIORITIES_ACCEPT) return npcId === "maya" && act === "accept_plan" ? [] : [{code: "canon_unauthorised_agreement"}];
    if (text === JORDAN_ACCEPT) return npcId === "jordan" && act === "accept_plan" ? [] : [{code: "canon_unauthorised_agreement"}];
    if (text === "What can you realistically take on, and what needs to wait?") return npcId === "maya" && act === "press_for_date" ? [] : [{code: "canon_unauthorised_pressure"}];
    if (text === authorisedFact?.content || permittedCanon?.facts?.some((fact) => fact.content === text)) return [];
    if (authoredReplies.entries.some((entry) => entry.npc === npcId && entry.act === act && !act.startsWith("reveal_fact:") && entry.variants.some((variant) => variant.text === text))) return [];
    const value = String(text).trim();
    if (!value) return [{code: "canon_empty"}];
    if (/\b(monday|tuesday|wednesday|thursday|friday|\d{1,2}(?::\d{2})?\s?(?:am|pm)|next week|by end of day)\b/i.test(value)) return [{code: "canon_unverified_date"}];
    if (/\b(i (?:approve|promise|guarantee|have agreed)|we have agreed|you must|i will handle|i can take the routine checks)\b/i.test(value)) return [{code: "canon_undelivered_commitment"}];
    if (/\b(headline figures|visual polish|unresolved customer records|routine checks)\b/i.test(value) && !permittedCanon?.facts?.some((fact) => value.includes(fact.content))) return [{code: "canon_unrevealed_detail"}];
    if (/\b(hired?|temps?|budget|resources?|staff|authority|director|assigned|deadline|available|capacity|quantity|hours?)\b/i.test(value) && !/[?]$/.test(value)) return [{code: "canon_unverified_material"}];
    return [];
  },
});
