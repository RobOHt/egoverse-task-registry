// Ingest mapper: what INTERNAL_DATA.md §3 step 2 does by hand ("map each vendor-proposed
// task_name to an existing task, or add a new task name if none fits"), as code.

import type { Issue } from './contract';
import { analyzeLabel, describeTaskKey, type Decisions } from './registry';
import { normalizeLabel } from './normalize';

export type Decision =
  | 'known'        // the exact string is already in the dataset
  | 'respelled'    // a different spelling of a label already in the dataset
  | 'rules'        // the same task through the reviewed verb groups, synonyms or noun phrase map
  | 'partial'      // a compound label where some steps are known tasks and some are new
  | 'new'          // no known task; the nearest task names are offered for review
  | 'rejected';    // fails a rule the EgoVerse validator enforces (placeholder, whitespace, non printable)

export interface RegistryIndex {
  /** Raw label → task ids. */
  labelTasks: Map<string, number[]>;
  /** Normalized key → raw labels with that key. */
  keyLabels: Map<string, string[]>;
  /** Task key → task id. */
  taskIds: Map<string, number>;
}

export interface MapResult {
  raw: string;
  key: string;
  decision: Decision;
  taskIds: number[];
  /** Task keys that are not in the registry yet. */
  newTaskKeys: string[];
  /** Why the decision was made, readable. */
  reasons: string[];
  issues: Issue[];
  /** A known label with the same normalized form, when there is one. */
  sameAs: string | null;
}

export function buildIndex(labels: [string, number, number, number[]][], tasks: { id: number; key: string }[]): RegistryIndex {
  const labelTasks = new Map<string, number[]>();
  const keyLabels = new Map<string, string[]>();
  for (const [raw, , , ids] of labels) {
    labelTasks.set(raw, ids);
    const k = normalizeLabel(raw).key;
    const list = keyLabels.get(k);
    if (list) list.push(raw); else keyLabels.set(k, [raw]);
  }
  return { labelTasks, keyLabels, taskIds: new Map(tasks.map((t) => [t.key, t.id])) };
}

export function mapLabel(raw: string, index: RegistryIndex, decisions: Decisions): MapResult {
  const a = analyzeLabel(raw, decisions);
  const key = a.normalized.key;
  const reasons: string[] = [];
  const known = index.labelTasks.get(raw);
  const sameAs = index.keyLabels.get(key)?.find((l) => l !== raw) ?? null;
  // A known task at a destination the registry has not seen is still that task ("hang laundry on radiator").
  const atNewDestination: string[] = [];
  const ids = a.taskKeys.map((k) => {
    const exact = index.taskIds.get(k);
    if (exact !== undefined) return exact;
    const [verb, head, dest] = k.split('|');
    const general = dest ? index.taskIds.get(`${verb}|${head}`) : undefined;
    if (general !== undefined) atNewDestination.push(`${describeTaskKey(`${verb}|${head}`)} at a new destination (${dest})`);
    return general;
  });
  const taskIds = [...new Set(ids.filter((x): x is number => x !== undefined))];
  const newTaskKeys = a.taskKeys.filter((_, i) => ids[i] === undefined);

  if (a.normalized.steps.length) reasons.push(`normalized: ${a.normalized.steps.join('; ')}`);
  atNewDestination.forEach((x) => reasons.push(`known task ${x}`));
  for (const r of a.resolved) reasons.push(`"${r.from}" read as "${r.to}"`);
  a.steps.forEach((s) => {
    if (!s.verb || !s.head) return;
    const group = decisions.verbGroups[s.head]?.[s.verb];
    if (group && group !== s.verb) reasons.push(`"${s.verb} ${s.head}" is the same task as "${group} ${s.head}" (reviewed verb group)`);
    const syn = decisions.objectSynonyms[s.head];
    if (syn && syn !== s.head) reasons.push(`"${s.head}" is the same object as "${syn}"`);
  });

  let decision: Decision;
  const blocking = a.issues.filter((i) => i.severity === 'error');
  if (blocking.length && !known) {
    decision = 'rejected';
    reasons.unshift(`rejected at ingest: ${blocking.map((i) => i.message).join(' ')}`);
  } else if (known) {
    decision = 'known';
    reasons.unshift('this exact label is already in the dataset');
  } else if (!a.taskKeys.length) {
    decision = 'new';
    reasons.unshift('nothing left to map after normalization');
  } else if (sameAs && newTaskKeys.length === 0) {
    decision = 'respelled';
    reasons.unshift(`same normalized form as "${sameAs}"`);
  } else if (newTaskKeys.length === 0) {
    decision = 'rules';
    reasons.unshift(a.taskKeys.length > 1 ? `compound label: ${a.taskKeys.length} known tasks` : 'maps to a known task');
  } else if (taskIds.length) {
    decision = 'partial';
    reasons.unshift(`compound label: ${taskIds.length} known, ${newTaskKeys.length} new (${newTaskKeys.map(describeTaskKey).join(', ')})`);
  } else {
    decision = 'new';
    reasons.unshift(`no known task for ${newTaskKeys.map(describeTaskKey).join(', ')}`);
  }
  return { raw, key, decision, taskIds: known ?? taskIds, newTaskKeys: known ? [] : newTaskKeys, reasons, issues: a.issues, sameAs };
}

/** Parse pasted input: one label per line, optionally followed by a tab or comma and an episode count. */
export function parsePasted(text: string): { label: string; episodes: number | null }[] {
  return text.split(/\r?\n/).map((line) => line.replace(/\s+$/, '')).filter((line) => line.trim()).map((line) => {
    const m = line.match(/^(.*?)[\t,]\s*(\d+)\s*$/);
    return m ? { label: m[1], episodes: Number(m[2]) } : { label: line, episodes: null };
  });
}
