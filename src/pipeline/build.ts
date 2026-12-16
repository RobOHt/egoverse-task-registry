// Build the task registry from the snapshot and the reviewed language model decisions,
// and export the files the web app reads.
//
//   npm run build:data            registry, decisions and task vectors
//   npm run build:data -- --no-vectors

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { categoryForTask } from '../core/category';
import { analyzeLabel, describeTaskKey, displayName } from '../core/registry';
import { normalizeLabel } from '../core/normalize';
import { quantize } from '../core/vectors';
import { embed, MODEL } from './embed';
import { LLM_DIR, ROOT, loadDecisions, loadSnapshot } from './sources';

export const OUT = join(ROOT, 'web', 'public', 'data');
export const FLAG = { live: 1, indexed: 2, single: 4, activity: 8 } as const;
const VECTOR_MIN_EPISODES = 3;
const DAY = 86_400_000;

interface TaskAcc {
  key: string;
  episodes: number;
  singleEpisodes: number;
  compoundEpisodes: number;
  indexedEpisodes: number;
  liveOnlyEpisodes: number;
  labels: number[];
  bestSingle: { raw: string; episodes: number; tokens: number } | null;
}

export async function build({ vectors = true } = {}) {
  const snap = loadSnapshot();
  const decisions = loadDecisions();
  const tasks = new Map<string, TaskAcc>();
  const labelRows: { raw: string; episodes: number; flags: number; keys: string[]; issues: string[] }[] = [];
  const issueTotals = new Map<string, { labels: number; episodes: number }>();

  snap.rows.forEach((row) => {
    const a = analyzeLabel(row.label, decisions);
    let flags = 0;
    if (row.live !== null) flags |= FLAG.live;
    if (row.indexed !== null) flags |= FLAG.indexed;
    if (a.taskKeys.length === 1) flags |= FLAG.single;
    if (a.kind === 'activity') flags |= FLAG.activity;
    const idx = labelRows.length;
    labelRows.push({ raw: row.label, episodes: row.episodes, flags, keys: a.taskKeys, issues: a.issues.map((i) => i.code) });
    for (const code of new Set(a.issues.map((i) => i.code).concat(a.normalized.tags.length ? ['status_tag'] : []))) {
      const t = issueTotals.get(code) ?? { labels: 0, episodes: 0 };
      t.labels++; t.episodes += row.episodes;
      issueTotals.set(code, t);
    }
    for (const key of a.taskKeys) {
      const t = tasks.get(key) ?? { key, episodes: 0, singleEpisodes: 0, compoundEpisodes: 0, indexedEpisodes: 0, liveOnlyEpisodes: 0, labels: [], bestSingle: null };
      t.episodes += row.episodes;
      if (a.taskKeys.length === 1) {
        t.singleEpisodes += row.episodes;
        // Name the task after its most generic spelling (fewest words), then the most used one.
        const tokens = a.normalized.tokens.length;
        const b = t.bestSingle;
        if (!b || tokens < b.tokens || (tokens === b.tokens && row.episodes > b.episodes)) t.bestSingle = { raw: row.label, episodes: row.episodes, tokens };
      } else t.compoundEpisodes += row.episodes;
      if (row.indexed !== null) t.indexedEpisodes += row.episodes; else t.liveOnlyEpisodes += row.episodes;
      t.labels.push(idx);
      tasks.set(key, t);
    }
  });

  const ordered = [...tasks.values()].sort((a, b) => b.singleEpisodes - a.singleEpisodes || b.episodes - a.episodes || a.key.localeCompare(b.key));
  const taskId = new Map(ordered.map((t, i) => [t.key, i]));
  const taskOut = ordered.map((t, id) => ({
    id,
    key: t.key,
    name: t.bestSingle ? displayName(t.bestSingle.raw) : describeTaskKey(t.key),
    category: categoryForTask(t.key),
    episodes: t.episodes,
    singleEpisodes: t.singleEpisodes,
    compoundEpisodes: t.compoundEpisodes,
    indexedEpisodes: t.indexedEpisodes,
    liveOnlyEpisodes: t.liveOnlyEpisodes,
    labels: t.labels.sort((x, y) => labelRows[y].episodes - labelRows[x].episodes),
  }));

  // Freshness: what the frozen semantic index can and cannot reach.
  const indexNames = new Set(snap.index.labels.map(([n]) => n));
  const indexKeys = new Set(snap.index.labels.map(([n]) => normalizeLabel(n).key));
  const top = snap.catalog.task as [string, number][];
  const topMissing = top.filter(([l]) => !indexNames.has(l));
  const liveOnly = snap.rows.filter((r) => r.live !== null && r.indexed === null);
  const liveOnlyByNorm = liveOnly.filter((r) => indexKeys.has(normalizeLabel(r.label).key));
  const knownTaskKeys = new Set<string>();
  labelRows.forEach((l) => { if (l.flags & FLAG.indexed) l.keys.forEach((k) => knownTaskKeys.add(k)); });
  const rowIndex = new Map(snap.rows.map((r, i) => [r.label, i]));
  const liveOnlyByRegistry = liveOnly.filter((r) => {
    const keys = labelRows[rowIndex.get(r.label)!].keys;
    return keys.length > 0 && keys.every((k) => knownTaskKeys.has(k));
  });
  const sum = (rows: { episodes: number }[]) => rows.reduce((a, r) => a + r.episodes, 0);
  const indexEpisodes = snap.index.labels.reduce((a, [, n]) => a + n, 0);
  const catalogAt = Date.parse(snap.catalog.fetchedAt);

  const singleTasks = taskOut.filter((t) => t.singleEpisodes > 0);
  const multiVariant = taskOut.filter((t) => t.labels.filter((i) => labelRows[i].flags & FLAG.single).length > 1);
  const verbGroupFile = JSON.parse(readFileSync(join(LLM_DIR, 'verb-groups.json'), 'utf8'));
  const llmSummary = JSON.parse(readFileSync(join(LLM_DIR, 'summary.json'), 'utf8'));
  const meta = {
    builtAt: new Date().toISOString(),
    model: MODEL,
    sources: {
      catalogFetchedAt: snap.catalog.fetchedAt,
      typeaheadFetchedAt: snap.facetsFetchedAt,
      indexFetchedAt: snap.index.fetchedAt,
    },
    live: { ...snap.catalog.totals, labelsSeen: snap.rows.filter((r) => r.live !== null).length, episodesSeen: sum(snap.rows.filter((r) => r.live !== null)) },
    index: {
      generatedAt: snap.index.generatedAt,
      model: snap.index.model,
      labels: snap.index.labels.length,
      episodes: indexEpisodes,
      ageDays: Math.floor((catalogAt - Date.parse(snap.index.generatedAt)) / DAY),
    },
    freshness: {
      topLabels: top.length,
      topMissing: topMissing.length,
      topMissingEpisodes: sum(topMissing.map(([, n]) => ({ episodes: n }))),
      topMissingExamples: topMissing.slice(0, 12).map(([l, n]) => ({ label: l, episodes: n })),
      liveOnlyLabels: liveOnly.length,
      liveOnlyEpisodes: sum(liveOnly),
      liveOnlyMatchedByNormalization: liveOnlyByNorm.length,
      liveOnlyMatchedByNormalizationEpisodes: sum(liveOnlyByNorm),
      liveOnlyMatchedByRegistry: liveOnlyByRegistry.length,
      liveOnlyMatchedByRegistryEpisodes: sum(liveOnlyByRegistry),
    },
    registry: {
      labels: labelRows.length,
      episodes: sum(labelRows),
      normalizedKeys: new Set(snap.rows.map((r) => normalizeLabel(r.label).key)).size,
      tasks: taskOut.length,
      tasksWithSingleLabels: singleTasks.length,
      tasksWithSeveralSpellings: multiVariant.length,
      verbGroups: Object.values(verbGroupFile.heads as Record<string, { groups: unknown[] }>).reduce((a, h) => a + h.groups.length, 0),
      nominals: Object.keys(decisions.nominals).length,
      objectSynonymGroups: new Set(Object.values(decisions.objectSynonyms)).size,
      verbGroupObjects: llmSummary.verbGroups.objects,
      verbGroupsProposed: llmSummary.verbGroups.proposed,
    },
    contract: {
      catalog: snap.catalog.audit,
      taskNames: Object.fromEntries([...issueTotals.entries()].sort((a, b) => b[1].episodes - a[1].episodes)),
    },
  };

  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'registry.json'), JSON.stringify({
    meta,
    tasks: taskOut,
    labels: labelRows.map((l) => [l.raw, l.episodes, l.flags, l.keys.map((k) => taskId.get(k)!)]),
  }));
  writeFileSync(join(OUT, 'decisions.json'), JSON.stringify(decisions));

  if (vectors) {
    const embedTasks = taskOut.filter((t) => t.episodes >= VECTOR_MIN_EPISODES);
    console.log(`embedding ${embedTasks.length} task names with ${MODEL}...`);
    const started = Date.now();
    const vecs = await embed(embedTasks.map((t) => t.name));
    writeFileSync(join(OUT, 'task-vectors.bin'), Buffer.from(quantize(vecs, 384).buffer));
    writeFileSync(join(OUT, 'task-vectors.json'), JSON.stringify({ model: MODEL, dimensions: 384, taskIds: embedTasks.map((t) => t.id) }));
    console.log(`embedded in ${((Date.now() - started) / 1000).toFixed(0)} s`);
  }
  console.log(JSON.stringify({ registry: meta.registry, freshness: { ...meta.freshness, topMissingExamples: undefined }, index: meta.index }, null, 1));
  return { meta, tasks: taskOut, labelRows };
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('src/pipeline/build.ts')) {
  await build({ vectors: !process.argv.includes('--no-vectors') });
}
