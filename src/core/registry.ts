import { checkTaskName, type Issue } from './contract';
import { PREPOSITIONS } from './lexicon';
import { normalizeLabel, type NormalizedLabel } from './normalize';
import { parseSteps, type Step } from './steps';

/**
 * Verb groups decided per object: for "dish", wash = clean = do = scrub, while dry and put away stay apart.
 * head → verb → canonical verb. Verbs not listed keep their own meaning.
 */
export type VerbGroups = Record<string, Record<string, string>>;

/** How a noun phrase label (no verb) maps: to a verb phrase that is parsed again, or to an activity domain. */
export type NominalMap = Record<string, { phrase?: string; activity?: string }>;

/** Object nouns that name the same thing for a task: noun → canonical noun ("clothing" → "clothes"). */
export type ObjectSynonyms = Record<string, string>;

export interface Decisions {
  verbGroups: VerbGroups;
  nominals: NominalMap;
  objectSynonyms: ObjectSynonyms;
}

export const EMPTY_DECISIONS: Decisions = { verbGroups: {}, nominals: {}, objectSynonyms: {} };

/**
 * Verbs that move an object somewhere. For these the destination is part of the task:
 * "put card into holder" and "put card on table" are different tasks, "wash dish in sink" and "wash dish" are not.
 */
export const TRANSFER_VERBS = new Set([
  'put', 'place', 'insert', 'take', 'take out', 'remove', 'hang', 'load', 'unload', 'move', 'transfer', 'throw', 'throw away',
  'pack', 'unpack', 'sort', 'stack', 'arrange', 'organize', 'store', 'return', 'put away', 'put back', 'pick up', 'set', 'lay',
  'attach', 'detach', 'plug', 'unplug', 'fill', 'empty', 'pour', 'drop', 'clip', 'pin', 'mount', 'shelve', 'stock', 'restock',
  'tuck', 'slide', 'push', 'pull', 'lift', 'carry', 'bring', 'get', 'grab', 'retrieve', 'collect', 'gather', 'distribute', 'spread',
]);

/** Prepositions that introduce a place. "by color" or "with a cloth" say how, not where. */
const SPATIAL = new Set(['in', 'into', 'on', 'onto', 'to', 'from', 'inside', 'under', 'over', 'out', 'off', 'at', 'beside', 'behind', 'between', 'near', 'onto', 'atop', 'above', 'below', 'within', 'across', 'along', 'around', 'through', 'toward', 'towards', 'up', 'down', 'back', 'away']);

/** Head noun of the first place phrase: "into card holder" → "holder", "out of canvas bag" → "bag", "by color" → null. */
export function destinationHead(complement: string): string | null {
  const tokens = complement.split(' ').filter(Boolean);
  if (!tokens.length || !SPATIAL.has(tokens[0])) return null;
  let i = 0;
  while (i < tokens.length && PREPOSITIONS.has(tokens[i])) i++;
  const phrase: string[] = [];
  while (i < tokens.length && !PREPOSITIONS.has(tokens[i])) phrase.push(tokens[i++]);
  return phrase.length ? phrase[phrase.length - 1] : null;
}

export function canonicalVerb(verb: string, head: string | null, decisions: Decisions): string {
  if (head && decisions.verbGroups[head]?.[verb]) return decisions.verbGroups[head][verb];
  return verb;
}

/** Stable identity of the task a step performs. */
export function taskKeyForStep(step: Step, decisions: Decisions): string {
  if (!step.verb) {
    return `activity|${step.text}`;
  }
  const verb = canonicalVerb(step.verb, step.head, decisions);
  const head = step.head ? (decisions.objectSynonyms[step.head] ?? step.head) : '';
  if (TRANSFER_VERBS.has(verb) || TRANSFER_VERBS.has(step.verb)) {
    const dest = destinationHead(step.complement);
    if (dest) return `${verb}|${head}|${decisions.objectSynonyms[dest] ?? dest}`;
  }
  return `${verb}|${head}`;
}

export type LabelKind = 'single' | 'compound' | 'activity' | 'empty';

export interface LabelAnalysis {
  normalized: NormalizedLabel;
  steps: Step[];
  /** Task keys, one per step, in label order. */
  taskKeys: string[];
  kind: LabelKind;
  issues: Issue[];
  /** Noun phrase steps resolved through the nominal map, for explanations. */
  resolved: { from: string; to: string }[];
}

/** Read a raw label the same way in the pipeline and in the browser. */
export function analyzeLabel(raw: string, decisions: Decisions = EMPTY_DECISIONS): LabelAnalysis {
  const normalized = normalizeLabel(raw);
  const issues = checkTaskName(raw);
  const resolved: { from: string; to: string }[] = [];
  let steps: Step[] = [];
  for (const step of parseSteps(normalized.key)) {
    const nominal = !step.verb ? decisions.nominals[step.text] : undefined;
    if (nominal?.phrase) {
      const again = parseSteps(normalizeLabel(nominal.phrase).key);
      if (again.length) {
        resolved.push({ from: step.text, to: nominal.phrase });
        steps.push(...again);
        continue;
      }
    }
    if (nominal?.activity) {
      resolved.push({ from: step.text, to: nominal.activity });
      steps.push({ ...step, text: nominal.activity, object: nominal.activity, head: nominal.activity });
      continue;
    }
    steps.push(step);
  }
  const seen = new Set<string>();
  steps = steps.filter((s) => (seen.has(s.text) ? false : (seen.add(s.text), true)));
  const taskKeys = [...new Set(steps.map((s) => taskKeyForStep(s, decisions)))];
  const kind: LabelKind = !steps.length ? 'empty' : steps.length > 1 ? 'compound' : steps[0].verb ? 'single' : 'activity';
  return { normalized, steps, taskKeys, kind, issues, resolved };
}

/** Readable text for a task key, used until a member label gives a better name. */
export function describeTaskKey(key: string): string {
  const [verb, head, dest] = key.split('|');
  const text = verb === 'activity' ? head : [verb, head, dest ? `(${dest})` : ''].filter(Boolean).join(' ');
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

/** Display name from the most used raw label: "wash_dishes" → "Wash dishes". */
export function displayName(raw: string): string {
  const text = raw.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

/**
 * Task ids a query should return. A destination narrows a task, but a label that names no
 * destination never conflicts with one: "sort stationery" is compatible with "sort stationery into
 * containers", and "hang laundry" includes "hang laundry on a drying rack".
 */
export function compatibleTaskIds(queryKeys: string[], taskIds: Map<string, number>): number[] {
  const out = new Set<number>();
  for (const key of queryKeys) {
    const exact = taskIds.get(key);
    if (exact !== undefined) out.add(exact);
    const [verb, head, dest] = key.split('|');
    if (verb === 'activity' || head === undefined) continue;
    if (dest) {
      const general = taskIds.get(`${verb}|${head}`);
      if (general !== undefined) out.add(general);
    } else {
      const prefix = `${verb}|${head}|`;
      for (const [k, id] of taskIds) if (k.startsWith(prefix)) out.add(id);
    }
  }
  return [...out];
}
