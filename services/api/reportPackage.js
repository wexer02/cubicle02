import spec from "../../scenarios/incorrect_report.json" with {type:"json"};
import replies from "../../replies/incorrect_report.en.json" with {type:"json"};
import {normalizeScoringProfile} from "../../scoring/config.js";
import {FIXED_CAST, PHONE_BINDING} from "../../shared/presentation.js";
import {reportRules,reportEngine,reportLanguage,reportOfflineEvents} from "./reportPolicy.js";
const offline=Object.freeze({classifyEvents:reportOfflineEvents,reply({system}){const m=/\nHR-BOUND RESPONSE: ("[^\n]+")/.exec(String(system));try{return m?{text:JSON.parse(m[1])}:null;}catch{return null;}}});

export const reportPolicy=Object.freeze({id:"report-correction",version:1,rules:reportRules,engine:reportEngine,language:reportLanguage,offline});

export function reportPackageInput(){return {spec:structuredClone(spec),replies:structuredClone(replies),scoringProfile:normalizeScoringProfile(spec),presentation:{maya:FIXED_CAST.maya,jordan:FIXED_CAST.jordan,client:PHONE_BINDING},policy:reportPolicy};}
