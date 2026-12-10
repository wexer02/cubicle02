import spec from "../../scenarios/ambiguous_assignment.json" with {type: "json"};
import replies from "../../replies/ambiguous_assignment.en.json" with {type: "json"};
import {normalizeScoringProfile} from "../../scoring/config.js";
import {FIXED_CAST} from "../../shared/presentation.js";
import {assignmentRules, assignmentEngine, assignmentLanguage, assignmentOfflineEvents} from "./assignmentPolicy.js";

const offline = Object.freeze({
  classifyEvents: assignmentOfflineEvents,
  reply({system}) {
    const match = /\nHR-BOUND RESPONSE: ("[^\n]+")/.exec(String(system));
    try { return match ? {text: JSON.parse(match[1])} : null; } catch { return null; }
  },
});

export const assignmentPolicy = Object.freeze({
  id: "assignment-clarification",
  version: 1,
  rules: assignmentRules,
  engine: assignmentEngine,
  language: assignmentLanguage,
  offline,
});

export function assignmentPackageInput() {
  return {
    spec: structuredClone(spec),
    replies: structuredClone(replies),
    scoringProfile: normalizeScoringProfile(spec),
    presentation: {maya: FIXED_CAST.maya, jordan: FIXED_CAST.jordan},
    policy: assignmentPolicy,
  };
}
