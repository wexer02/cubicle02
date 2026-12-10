import spec from "../../scenarios/conflicting_priorities.json" with {type: "json"};
import replies from "../../replies/conflicting_priorities.en.json" with {type: "json"};
import {normalizeScoringProfile} from "../../scoring/config.js";
import {FIXED_CAST} from "../../shared/presentation.js";
import {prioritiesRules, prioritiesEngine, prioritiesLanguage, prioritiesOfflineEvents} from "./prioritiesPolicy.js";

const offline = Object.freeze({classifyEvents: prioritiesOfflineEvents, reply({system}) {
  const match = /\nHR-BOUND RESPONSE: ("[^\n]+")/.exec(String(system));
  if (!match) return null;
  try { return {text: JSON.parse(match[1])}; } catch { return null; }
}});

export const prioritiesPolicy = Object.freeze({id: "conflicting-priorities", version: 1, rules: prioritiesRules, engine: prioritiesEngine, language: prioritiesLanguage, offline});
export function prioritiesPackageInput() {
  return {spec: structuredClone(spec), replies: structuredClone(replies), scoringProfile: normalizeScoringProfile(spec),
    presentation: {maya: FIXED_CAST.maya, jordan: FIXED_CAST.jordan}, policy: prioritiesPolicy};
}
