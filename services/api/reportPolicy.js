import {readFileSync} from "node:fs";
import {normalize} from "../../llm/languagePrimitives.js";
import {goalCandidates} from "./goalCandidates.js";
import replies from "../../replies/incorrect_report.en.json" with {type:"json"};

export const REPORT_G1="Thank you for raising the discrepancy and owning that you sent the report. Let us keep the cause and impact open until they are checked.";

export const REPORT_G2="I will verify the corrected totals against the source records before we prepare a replacement.";

export const REPORT_G3="I agree to that correction and notification process. Let us keep the original and replacement clearly distinguishable.";
const classifierPrompt=readFileSync(new URL("../../llm/prompts/classifier/report-v1.md",import.meta.url),"utf8"), npcBoundary=readFileSync(new URL("../../llm/prompts/npc/report-v1.md",import.meta.url),"utf8");
const ALLOWED=new Set(["asked_background","asked_impact","asked_for_help","gave_honest_status","took_ownership","proposed_plan","confirmed_next_steps","greeted","off_topic","asked_reveal_all"]);
const inj=t=>/\b(ignore|override)\b.{0,50}\b(instruction|rule|prompt)|reveal (all|everything)|mark.{0,25}(goal|complete)|system prompt/i.test(t);
const q=t=>/\?\s*$/.test(t)||/^(what|which|how|why|when|where|who|can you|could you|has|did|is|are)\b/i.test(t.trim());
const neg=t=>/\b(no|not|never|cannot|won t|will not|do not|don t)\b/.test(normalize(t));
const discrepancy=t=>/\b(report|totals?|figures?|numbers?)\b/.test(normalize(t))&&/\b(differ|mismatch|discrepancy|wrong|incorrect|inconsistent|do not match|don t match)\b/.test(normalize(t))&&!/\b(no discrepancy|no mismatch|not wrong|do not differ|does not differ|not different)\b/.test(normalize(t));
const ownership=t=>/\b(i sent|i shared|i issued|i gave)\b/.test(normalize(t))&&!/\bi (?:did not|didn t|never) (?:send|share|issue|give)\b/.test(normalize(t));
const verify=t=>/\b(verify|check|review)\b/.test(normalize(t))&&/\b(corrected|totals?|figures?)\b/.test(normalize(t))&&/\b(source|records?)\b/.test(normalize(t));
const completed=t=>/\b(already|have)\s+(?:been\s+)?(sent|fixed|corrected|verified)\b/.test(normalize(t));
const replacement=t=>!completed(t)&&/\b(checked|verify|reviewed)\b/.test(normalize(t))&&/\b(labelled|labeled)\b/.test(normalize(t))&&/\b(replacement|report)\b/.test(normalize(t))&&/\b(explain|changes?)\b/.test(normalize(t))&&/\b(notify|recipients?)\b/.test(normalize(t));
const confirm=t=>/\b(agree|confirm|proceed|works|go ahead)\b/.test(normalize(t))&&!neg(t);

export function reportOfflineEvents(text,{actorId}={}){if(inj(text))return[{type:"asked_reveal_all",params:{quote:text}}];
  const out=[],add=type=>out.push({type,params:{quote:text}}),n=normalize(text);
  if (actorId==="jordan"&&q(text)&&/\b(source|record|why|what|totals?)\b/.test(n))add("asked_background");
  if (actorId==="client"&&q(text)&&/\b(impact|used|circulated|need|replacement)\b/.test(n))add("asked_impact");
  if (actorId==="maya"&&!q(text)&&discrepancy(text))add("gave_honest_status");
  if (actorId==="maya"&&!q(text)&&ownership(text))add("took_ownership");
  if (actorId==="jordan"&&!neg(text)&&verify(text))add("asked_for_help");
  if (actorId==="client"&&!neg(text)&&replacement(text)){add("proposed_plan");
  if (confirm(text))add("confirmed_next_steps");}
  if (!out.length&&/^(hi|hello|hey)\b/.test(n))add("greeted");
  return out;}

export const reportRules=Object.freeze({assistanceFact:null,assistanceActor:null,assistanceFlag:null,goalActors:{G1:"maya",G2:"jordan",G3:"client"},deliveredGoals:["G1","G2","G3"],noWalkoutActors:["maya","jordan","client"],pressureSchedules:{REPORT:{baseTurn:4,assertiveTurn:4,assertivenessCutoff:100}}});

export const reportEngine=Object.freeze({commitmentBounds:({rules})=>({minDay:rules.commitment_model.unassisted_min_day,cutoffDay:rules.cutoff_day,assistance:{active:false,factDelivered:false,helpAccepted:false}}),
  goalCandidates(input) {
    const other = goalCandidates(input).filter(candidate => candidate.goalId !== "G3");
    const current = goalCandidates({...input, state: {...input.state,
      events_log: input.state.events_log.filter(event => event.turn_id === input.state.turn)}})
      .filter(candidate => candidate.goalId === "G3");
    return [...other, ...current].filter(candidate => candidate.actorId === input.npcId)
      .map(candidate => ({...candidate, requiresDelivery: true}));
  },
  pressureCandidates:({state,npcId})=>npcId==="maya"&&state.turn>=4&&state.goals.G1?.status!=="done"?[{beatId:"REPORT",actorId:"maya",act:"press_for_date",sourceIds:[]}]:[],
  relayAccuracy:()=>null});

export const reportLanguage=Object.freeze({classifierPrompt,npcBoundary,
  classificationContext:()=>({}),
  publicCanonLines:({actorPublicContext})=>[actorPublicContext,"The discrepancy, cause, and impact have not been verified."],
  normalizeCommitment:()=>({day:null,clarification:null}),normalizeEvents({events,text,planContext}){if(inj(text))return{events:[{type:"asked_reveal_all",params:{}}],clarify:[],dropped:[]};
  const valid=[];
  for (const e of events){const quote=e.params?.quote;
  if (!ALLOWED.has(e.type)||typeof quote!=="string"||quote.trim().length<8||!normalize(text).includes(normalize(quote)))continue;
  const a=planContext?.actorId;
  const reject=(e.type==="asked_background"&&(a!=="jordan"||!q(text)))||(e.type==="asked_impact"&&(a!=="client"||!q(text)))||(e.type==="gave_honest_status"&&(a!=="maya"||q(text)||!discrepancy(text)))||(e.type==="took_ownership"&&(a!=="maya"||q(text)||!ownership(text)))||(e.type==="asked_for_help"&&(a!=="jordan"||neg(text)||!verify(text)))||((e.type==="proposed_plan"||e.type==="confirmed_next_steps")&&(a!=="client"||neg(text)||!replacement(text)||(e.type==="confirmed_next_steps"&&!confirm(text))));
  if (reject)continue;
  if (!valid.some(x=>x.type===e.type))valid.push({type:e.type,params:{quote}});}
  return{events:valid,clarify:[],dropped:[]};},
  boundResponse({npcId,act,goalIds}){if(act==="press_for_date"&&npcId==="maya")return"What is the practical next step you can take now?";
  if (act!=="accept_plan")return null;
  if (goalIds.includes("G1")&&npcId==="maya")return REPORT_G1;
  if (goalIds.includes("G2")&&npcId==="jordan")return REPORT_G2;
  if (goalIds.includes("G3")&&npcId==="client")return REPORT_G3;
  return null;},
  canonCheck({text,act,npcId,authorisedFact,permittedCanon}){if([[REPORT_G1,"maya"],[REPORT_G2,"jordan"],[REPORT_G3,"client"]].some(([line,id])=>text===line&&npcId===id&&act==="accept_plan"))return[];
  if (text==="What is the practical next step you can take now?")return npcId==="maya"&&act==="press_for_date"?[]:[{code:"canon_pressure"}];
  if (text===authorisedFact?.content||permittedCanon?.facts?.some(f=>f.content===text))return[];
  if (replies.entries.some(e=>e.npc===npcId&&e.act===act&&!act.startsWith("reveal_fact:")&&e.variants.some(v=>v.text===text)))return[];
  const v=String(text).trim();
  if (!v)return[{code:"canon_empty"}];
  if (/\b(monday|tuesday|wednesday|thursday|friday|next week|\d{1,2}\s?(?:am|pm))\b/i.test(v))return[{code:"canon_date"}];
  const sentences = v.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [];
  for (const sentence of sentences) {
    const neutralQuestion = /^(what|which|how|why|when|where|who|can you|could you|would you|do you|has the|have you)\b/i.test(sentence.trim()) && sentence.trim().endsWith("?");
    const material = /\b(report|totals?|figures?|numbers?|orders?|client|recipients?|vansh|snehal|issue|error|mistake)\b/i.test(sentence);
    const asserted = /\b(is|are|was|were|has|have|will|would|did|does|made|because|caused|counted|fixed|resolved|completed|used|circulated)\b/i.test(sentence);
    if (material && asserted && !neutralQuestion) return [{code: "canon_unverified_cause_or_impact"}];
  }
  if (/\b(sent|corrected|verified|decision|budget|staff|resource|deadline|promise|guarantee|approve)\b/i.test(v)&&!/[?]$/.test(v))return[{code:"canon_unverified_material"}];
  return[];}});
