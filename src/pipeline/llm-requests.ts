// Prepare the language model batches. The model never sees raw episodes, only aggregated task text:
//  1. verb groups: for each common object, which verbs name the same task ("clean dish" = "wash dish")
//  2. object synonyms: which object nouns are the same thing for a task ("clothing" = "clothes")
//  3. nominals: what a noun phrase label means ("cup on saucer" → "place cup on saucer", "carpentry" → activity)
// Decisions come back as JSON files in data/llm and are applied by code (see src/core/registry.ts).
//
//   npm run llm:requests

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { analyzeLabel, EMPTY_DECISIONS } from '../core/registry';
import { LLM_DIR, loadSnapshot } from './sources';

const HEADS = 400;
const VERBS_PER_HEAD = 30;
const MIN_VERB_EPISODES = 5;
const NOMINALS = 220;
const CHUNKS = 4;

interface VerbEntry { verb: string; episodes: number; examples: string[] }

export function buildRequests() {
  const { rows } = loadSnapshot();
  const heads = new Map<string, { episodes: number; verbs: Map<string, VerbEntry> }>();
  const nominal = new Map<string, { episodes: number; examples: string[] }>();
  const singleTasks = new Map<string, number>();

  for (const row of rows) {
    const a = analyzeLabel(row.label, EMPTY_DECISIONS);
    if (a.kind === 'single') singleTasks.set(a.steps[0].text, (singleTasks.get(a.steps[0].text) ?? 0) + row.episodes);
    for (const s of a.steps) {
      if (!s.verb) {
        const e = nominal.get(s.text) ?? { episodes: 0, examples: [] };
        e.episodes += row.episodes;
        if (e.examples.length < 3) e.examples.push(row.label);
        nominal.set(s.text, e);
        continue;
      }
      if (!s.head) continue;
      const h = heads.get(s.head) ?? { episodes: 0, verbs: new Map() };
      h.episodes += row.episodes;
      const v = h.verbs.get(s.verb) ?? { verb: s.verb, episodes: 0, examples: [] };
      v.episodes += row.episodes;
      if (v.examples.length < 2 && !v.examples.includes(row.label)) v.examples.push(row.label);
      h.verbs.set(s.verb, v);
      heads.set(s.head, h);
    }
  }

  const topHeads = [...heads.entries()].sort((a, b) => b[1].episodes - a[1].episodes).slice(0, HEADS).map(([head, h]) => ({
    head,
    episodes: h.episodes,
    verbs: [...h.verbs.values()].sort((a, b) => b.episodes - a.episodes)
      .filter((v, i) => i < 8 || v.episodes >= MIN_VERB_EPISODES).slice(0, VERBS_PER_HEAD),
  })).filter((h) => h.verbs.length > 1);

  // Balance chunks by number of verb entries so each batch is a similar amount of work.
  const chunks: typeof topHeads[] = Array.from({ length: CHUNKS }, () => []);
  const load = new Array(CHUNKS).fill(0);
  for (const h of topHeads) {
    const i = load.indexOf(Math.min(...load));
    chunks[i].push(h);
    load[i] += h.verbs.length;
  }
  mkdirSync(join(LLM_DIR, 'requests'), { recursive: true });
  chunks.forEach((c, i) => writeFileSync(join(LLM_DIR, 'requests', `verb-groups-${i + 1}.json`), `${JSON.stringify({ heads: c }, null, 1)}\n`));

  writeFileSync(join(LLM_DIR, 'requests', 'object-synonyms.json'), `${JSON.stringify({
    heads: topHeads.map((h) => ({ head: h.head, episodes: h.episodes, topVerbs: h.verbs.slice(0, 4).map((v) => v.verb) })),
  }, null, 1)}\n`);

  const nominals = [...nominal.entries()].sort((a, b) => b[1].episodes - a[1].episodes).slice(0, NOMINALS)
    .map(([text, e]) => ({ text, episodes: e.episodes, examples: e.examples }));
  const context = [...singleTasks.entries()].sort((a, b) => b[1] - a[1]).slice(0, 150).map(([t]) => t);
  writeFileSync(join(LLM_DIR, 'requests', 'nominals.json'), `${JSON.stringify({ commonTasks: context, items: nominals }, null, 1)}\n`);

  console.log({ heads: topHeads.length, verbEntries: load, nominals: nominals.length });
}

buildRequests();
