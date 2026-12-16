// Snapshot the public metadata that the EgoVerse Research Workbench serves to every visitor.
// Only task label strings and aggregate counts are kept. Operator values are reduced to counts
// by check, so no collector identifiers end up in this repository.
//
//   npm run fetch                 all sources
//   npm run fetch -- --catalog    only the catalog (what the freshness report needs)
//
// Requests run one at a time with a pause between them, like a person using the typeahead.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkOperator, checkScene, isPlaceholder } from '../core/contract';

export const WORKBENCH = 'https://egoverse-research-workbench.vercel.app';
const OUT = join(process.cwd(), 'data', 'sources');
const HEADERS = { 'User-Agent': 'egoverse-task-registry/0.1', 'Content-Type': 'application/json' };
const PAUSE_MS = 1500;

/** Substring queries for the task typeahead: the eval tasks' key words plus the most common verbs. */
export const FACET_TERMS = [
  'dish', 'fold', 'laundry', 'iron', 'vegetable', 'food', 'pepper', 'onion', 'kitchen', 'stationery', 'stationary', 'earbud',
  'credit card', 'hanger', 'vacuum', 'dishwasher', 'clothes', 'whiteboard', 'lego', 'cable', 'key', 'tie', 'sweep', 'saucer',
  'container', 'grocer', 'suitcase', 'luggage', 'coffee', 'bed', 'towel', 'shirt', 'table', 'shelf', 'prepare', 'wash', 'clean',
  'put', 'place', 'take', 'remove', 'pack', 'sort', 'hang', 'load', 'organi', 'wipe', 'cook',
];

type Pair = [string, number];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson(path: string, body?: unknown): Promise<any> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(WORKBENCH + path, body === undefined
      ? { headers: HEADERS }
      : { method: 'POST', headers: HEADERS, body: JSON.stringify(body) });
    if (res.ok) return res.json();
    if (attempt === 3 || res.status < 500) throw new Error(`${path} returned ${res.status}`);
    await sleep(PAUSE_MS * attempt * 2);
  }
}

const pairs = (values: { value: string; count: number }[] = []): Pair[] => values.map((v) => [v.value, v.count]);

function save(name: string, data: unknown) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, name), `${JSON.stringify(data, null, 1)}\n`);
  console.log(`wrote data/sources/${name}`);
}

export async function fetchCatalog() {
  const fetchedAt = new Date().toISOString();
  const catalog = await getJson('/api/catalog');
  await sleep(PAUSE_MS);
  const totals = await getJson('/api/episodes', { filters: {}, page: 0, limit: 1 });
  const facets = catalog.facets ?? {};
  const labs: string[] = (facets.lab ?? []).map((l: { value: string }) => l.value);

  // Operator values are summarised by check only; the values themselves are not stored.
  const operatorAudit = { checkedValues: 0, checkedEpisodes: 0, placeholder: { values: 0, episodes: 0 }, sourceAsOperator: { values: 0, episodes: 0 } };
  for (const { value, count } of facets.operator ?? []) {
    operatorAudit.checkedValues++;
    operatorAudit.checkedEpisodes += count;
    if (isPlaceholder(value)) { operatorAudit.placeholder.values++; operatorAudit.placeholder.episodes += count; }
    else if (checkOperator(value, labs).some((i) => i.code === 'source_as_operator')) {
      operatorAudit.sourceAsOperator.values++;
      operatorAudit.sourceAsOperator.episodes += count;
    }
  }
  const sceneAudit = { checkedValues: 0, checkedEpisodes: 0, placeholder: { values: 0, episodes: 0 }, numeric: { values: 0, episodes: 0 } };
  for (const { value, count } of facets.scene ?? []) {
    sceneAudit.checkedValues++;
    sceneAudit.checkedEpisodes += count;
    const codes = checkScene(value).map((i) => i.code);
    if (codes.includes('placeholder')) { sceneAudit.placeholder.values++; sceneAudit.placeholder.episodes += count; }
    if (codes.includes('numeric')) { sceneAudit.numeric.values++; sceneAudit.numeric.episodes += count; }
  }
  const license = pairs(facets.license);
  save('catalog.json', {
    source: `${WORKBENCH}/api/catalog and /api/episodes`,
    fetchedAt,
    totals: {
      episodes: catalog.total, active: catalog.active, frames: totals.frames, distinctTasks: totals.tasks, embodiments: totals.embodiments,
      labs: labs.length,
    },
    task: pairs(facets.task),
    scene: pairs(facets.scene),
    embodiment: pairs(facets.embodiment),
    license,
    audit: {
      operator: operatorAudit,
      scene: sceneAudit,
      licensedEpisodes: license.reduce((a, [, c]) => a + c, 0),
    },
  });
}

export async function fetchSemanticIndex() {
  const index = await getJson('/semantic/tasks.json');
  save('semantic-index.json', {
    source: `${WORKBENCH}/semantic/tasks.json`,
    fetchedAt: new Date().toISOString(),
    generatedAt: index.generatedAt,
    model: index.model,
    dimensions: index.dimensions,
    labels: index.tasks.map((t: { name: string; count: number }) => [t.name, t.count]),
  });
}

export async function fetchFacets(terms = FACET_TERMS) {
  const queries: Record<string, Pair[]> = {};
  for (const term of terms) {
    const res = await getJson('/api/facets', { filters: {}, keys: ['task'], queries: { task: term } });
    queries[term] = pairs(res.facets?.task);
    console.log(`  ${term}: ${queries[term].length} labels`);
    await sleep(PAUSE_MS);
  }
  save('facets.json', { source: `${WORKBENCH}/api/facets (task typeahead)`, fetchedAt: new Date().toISOString(), queries });
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('fetch.ts')) {
  const only = process.argv.slice(2);
  if (!only.length || only.includes('--catalog')) await fetchCatalog();
  if (!only.length || only.includes('--index')) await fetchSemanticIndex();
  if (!only.length || only.includes('--facets')) await fetchFacets();
}
