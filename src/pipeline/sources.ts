import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Decisions } from '../core/registry';

export const ROOT = process.cwd();
export const SOURCES = join(ROOT, 'data', 'sources');
export const LLM_DIR = join(ROOT, 'data', 'llm');

export interface LabelRow {
  label: string;
  /** Live episode count from the catalog or typeahead snapshot, when the label was seen there. */
  live: number | null;
  /** Episode count recorded in the workbench semantic index, when the label is in it. */
  indexed: number | null;
  /** Best known count: live when available, otherwise the index count. */
  episodes: number;
}

export interface Snapshot {
  rows: LabelRow[];
  catalog: any;
  index: { generatedAt: string; model: string; dimensions: number; labels: [string, number][]; fetchedAt: string };
  facetsFetchedAt: string;
}

const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));

export function loadSnapshot(): Snapshot {
  const index = readJson(join(SOURCES, 'semantic-index.json'));
  const catalog = readJson(join(SOURCES, 'catalog.json'));
  const facets = readJson(join(SOURCES, 'facets.json'));
  const indexed = new Map<string, number>(index.labels);
  const live = new Map<string, number>();
  for (const [l, n] of catalog.task as [string, number][]) live.set(l, n);
  for (const list of Object.values(facets.queries) as [string, number][][]) for (const [l, n] of list) live.set(l, n);
  const labels = new Set([...indexed.keys(), ...live.keys()]);
  const rows: LabelRow[] = [...labels].map((label) => {
    const l = live.get(label) ?? null;
    const i = indexed.get(label) ?? null;
    return { label, live: l, indexed: i, episodes: l ?? i ?? 0 };
  });
  rows.sort((a, b) => b.episodes - a.episodes || a.label.localeCompare(b.label));
  return { rows, catalog, index, facetsFetchedAt: facets.fetchedAt };
}

/** Language model decisions recorded in data/llm (empty until the batches have run). */
export function loadDecisions(): Decisions {
  const vg = join(LLM_DIR, 'verb-groups.json');
  const nm = join(LLM_DIR, 'nominals.json');
  const decisions: Decisions = { verbGroups: {}, nominals: {}, objectSynonyms: {} };
  const os = join(LLM_DIR, 'object-synonyms.json');
  if (existsSync(os)) {
    const data = readJson(os) as { groups: { canonical: string; nouns: string[] }[] };
    for (const g of data.groups) for (const n of g.nouns) decisions.objectSynonyms[n] = g.canonical;
  }
  if (existsSync(vg)) {
    const data = readJson(vg) as { heads: Record<string, { groups: { canonical: string; verbs: string[] }[] }> };
    for (const [head, entry] of Object.entries(data.heads)) {
      const map: Record<string, string> = {};
      for (const g of entry.groups) for (const v of g.verbs) map[v] = g.canonical;
      decisions.verbGroups[head] = map;
    }
  }
  if (existsSync(nm)) {
    const data = readJson(nm) as { items: Record<string, { phrase?: string; activity?: string }> };
    decisions.nominals = data.items;
  }
  return decisions;
}
