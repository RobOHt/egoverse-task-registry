// Evaluate the workbench's semantic task search against the registry on thirty common tasks.
//
//   npm run eval -- --requests    pool candidate labels per task and write judge batches
//   npm run eval                  score both systems against the judgments
//
// Pooling (standard in retrieval evaluation): the candidates for a task are everything either
// system returns plus near misses (workbench scores down to 0.45, labels sharing the task's
// object noun). An independent judge labels each candidate SAME, CONTAINS or DIFFERENT from the
// label text and a written definition, without seeing either system's answer. Metrics are
// weighted by episodes, because a researcher cares about how much data a filter returns.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { prepareIndex, scoreIndex, WORKBENCH_THRESHOLD, WORKBENCH_VECTORS_URL, workbenchQueryText, type SemanticIndex } from '../core/baseline';
import { analyzeLabel, compatibleTaskIds } from '../core/registry';
import { cosineAll, table, topK } from '../core/vectors';
import { embed } from './embed';
import { FLAG, OUT } from './build';
import { ROOT, loadDecisions, loadSnapshot } from './sources';

const EVAL = join(ROOT, 'data', 'eval');
const CACHE = join(ROOT, '.cache');
const POOL_THRESHOLD = 0.45;
const EXTRA_POOL = 160;
const MIN_JUDGED_EPISODES = 3;
const JUDGE_BATCHES = 5;

type Verdict = 'S' | 'C' | 'D';
interface Target { id: string; query: string; definition: string }

async function workbenchIndex(): Promise<SemanticIndex> {
  const snap = loadSnapshot();
  mkdirSync(CACHE, { recursive: true });
  const path = join(CACHE, 'workbench-vectors.bin');
  if (!existsSync(path)) {
    const res = await fetch(WORKBENCH_VECTORS_URL, { headers: { 'User-Agent': 'egoverse-task-registry/0.1' } });
    if (!res.ok) throw new Error(`vectors.bin ${res.status}`);
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  }
  const buf = readFileSync(path);
  const vectors = new Int8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  return prepareIndex({
    model: snap.index.model, dimensions: snap.index.dimensions, generatedAt: snap.index.generatedAt,
    tasks: snap.index.labels.map(([name, count]) => ({ name, count })),
  }, vectors);
}

function loadRegistry() {
  const reg = JSON.parse(readFileSync(join(OUT, 'registry.json'), 'utf8'));
  const tv = JSON.parse(readFileSync(join(OUT, 'task-vectors.json'), 'utf8'));
  const buf = readFileSync(join(OUT, 'task-vectors.bin'));
  const vt = table(new Int8Array(buf.buffer, buf.byteOffset, buf.byteLength), tv.dimensions);
  const keyToTask = new Map<string, number>(reg.tasks.map((t: { key: string; id: number }) => [t.key, t.id]));
  return { reg, vt, vectorTaskIds: tv.taskIds as number[], keyToTask };
}

/** What a researcher gets from the registry for a query: the single task labels of the task(s) the query names. */
export function registryRetrieve(query: string, queryVec: Float32Array, ctx: ReturnType<typeof loadRegistry>, decisions = loadDecisions()) {
  const a = analyzeLabel(query, decisions);
  let taskIds = compatibleTaskIds(a.taskKeys, ctx.keyToTask);
  let how = 'parsed';
  if (!taskIds.length) {
    const best = topK(cosineAll(ctx.vt, queryVec), 1)[0];
    taskIds = best ? [ctx.vectorTaskIds[best.index]] : [];
    how = 'nearest task name';
  }
  const labels = new Set<string>();
  for (const id of taskIds) {
    for (const li of ctx.reg.tasks[id].labels as number[]) {
      const [raw, , flags] = ctx.reg.labels[li];
      if (flags & FLAG.single) labels.add(raw);
    }
  }
  return { taskIds, how, labels };
}

async function requests() {
  const { targets } = JSON.parse(readFileSync(join(EVAL, 'targets.json'), 'utf8')) as { targets: Target[] };
  const snap = loadSnapshot();
  const episodes = new Map(snap.rows.map((r) => [r.label, r.episodes]));
  const index = await workbenchIndex();
  const ctx = loadRegistry();
  const decisions = loadDecisions();
  const qVecs = await embed(targets.map((t) => workbenchQueryText(t.query)));
  const batches: { id: string; query: string; definition: string; candidates: string[] }[][] = Array.from({ length: JUDGE_BATCHES }, () => []);
  const load = new Array(JUDGE_BATCHES).fill(0);
  const rowHeads = snap.rows.map((r) => ({ label: r.label, heads: analyzeLabel(r.label, decisions).steps.map((s) => s.head) }));
  targets.forEach((t, i) => {
    const scored = scoreIndex(index, qVecs[i]);
    const must = new Set<string>(scored.filter((h) => h.score >= WORKBENCH_THRESHOLD).map((h) => h.name));
    const reg = registryRetrieve(t.query, qVecs[i], ctx, decisions);
    reg.labels.forEach((l) => must.add(l));
    // Near misses: lower workbench scores, labels of the nearest registry tasks, and labels sharing the object noun.
    const extra = new Set<string>();
    scored.filter((h) => h.score >= POOL_THRESHOLD).forEach((h) => extra.add(h.name));
    for (const { index: vi } of topK(cosineAll(ctx.vt, qVecs[i]), 5)) {
      for (const li of ctx.reg.tasks[ctx.vectorTaskIds[vi]].labels as number[]) extra.add(ctx.reg.labels[li][0]);
    }
    const heads = analyzeLabel(t.query, decisions).steps.map((s) => s.head).filter(Boolean) as string[];
    for (const r of rowHeads) if (r.heads.some((h) => h && heads.includes(h))) extra.add(r.label);
    const extras = [...extra].filter((l) => !must.has(l) && (episodes.get(l) ?? 0) >= MIN_JUDGED_EPISODES)
      .sort((a, b) => (episodes.get(b) ?? 0) - (episodes.get(a) ?? 0)).slice(0, EXTRA_POOL);
    const candidates = [...must].filter((l) => (episodes.get(l) ?? 0) >= MIN_JUDGED_EPISODES).concat(extras).sort();
    const b = load.indexOf(Math.min(...load));
    batches[b].push({ id: t.id, query: t.query, definition: t.definition, candidates });
    load[b] += candidates.length;
  });
  mkdirSync(join(EVAL, 'requests'), { recursive: true });
  batches.forEach((b, i) => writeFileSync(join(EVAL, 'requests', `gold-${i + 1}.json`), `${JSON.stringify({ targets: b }, null, 1)}\n`));
  console.log({ batches: load });
}

interface Score { labels: number; episodes: number; correctEpisodes: number; recall: number; precision: number; judgedShare: number }

function score(retrieved: Set<string>, verdicts: Record<string, Verdict>, episodes: Map<string, number>, relevantEpisodes: number): Score {
  let ep = 0, judgedEp = 0, correct = 0;
  for (const l of retrieved) {
    const e = episodes.get(l) ?? 0;
    ep += e;
    if (verdicts[l]) { judgedEp += e; if (verdicts[l] === 'S') correct += e; }
  }
  return {
    labels: retrieved.size,
    episodes: ep,
    correctEpisodes: correct,
    recall: relevantEpisodes ? correct / relevantEpisodes : 0,
    precision: judgedEp ? correct / judgedEp : 0,
    judgedShare: ep ? judgedEp / ep : 1,
  };
}

async function evaluate() {
  const { targets } = JSON.parse(readFileSync(join(EVAL, 'targets.json'), 'utf8')) as { targets: Target[] };
  // Judgments list the SAME and CONTAINS labels per task; every other pooled candidate is DIFFERENT.
  const verdicts: Record<string, Record<string, Verdict>> = {};
  for (const f of readdirSync(join(EVAL, 'requests')).filter((f) => f.startsWith('gold-'))) {
    const req = JSON.parse(readFileSync(join(EVAL, 'requests', f), 'utf8')) as { targets: { id: string; candidates: string[] }[] };
    const judged = join(EVAL, 'judgments', f);
    if (!existsSync(judged)) throw new Error(`missing judgments ${f}`);
    const j = JSON.parse(readFileSync(judged, 'utf8')) as { targets: Record<string, { S: string[]; C: string[] }> };
    for (const t of req.targets) {
      const ans = j.targets[t.id];
      if (!ans) throw new Error(`${f}: no judgment for ${t.id}`);
      const pool = new Set(t.candidates);
      const unknown = [...ans.S, ...ans.C].filter((l) => !pool.has(l));
      if (unknown.length) throw new Error(`${f}: ${t.id} judged labels outside its pool: ${unknown.slice(0, 3).join(', ')}`);
      const v: Record<string, Verdict> = {};
      for (const l of t.candidates) v[l] = 'D';
      for (const l of ans.C) v[l] = 'C';
      for (const l of ans.S) v[l] = 'S';
      verdicts[t.id] = v;
    }
  }
  const snap = loadSnapshot();
  const episodes = new Map(snap.rows.map((r) => [r.label, r.episodes]));
  const index = await workbenchIndex();
  const ctx = loadRegistry();
  const decisions = loadDecisions();
  const qVecs = await embed(targets.map((t) => workbenchQueryText(t.query)));
  const rows = targets.map((t, i) => {
    const v = verdicts[t.id] ?? {};
    const relevant = Object.entries(v).filter(([, x]) => x === 'S').map(([l]) => l);
    const relevantEpisodes = relevant.reduce((a, l) => a + (episodes.get(l) ?? 0), 0);
    const wb = new Set(scoreIndex(index, qVecs[i]).filter((h) => h.score >= WORKBENCH_THRESHOLD).map((h) => h.name));
    const reg = registryRetrieve(t.query, qVecs[i], ctx, decisions);
    const missedByWorkbench = relevant.filter((l) => !wb.has(l)).sort((a, b) => (episodes.get(b) ?? 0) - (episodes.get(a) ?? 0));
    const wrongInWorkbench = [...wb].filter((l) => v[l] && v[l] !== 'S').sort((a, b) => (episodes.get(b) ?? 0) - (episodes.get(a) ?? 0));
    const missedByRegistry = relevant.filter((l) => !reg.labels.has(l)).sort((a, b) => (episodes.get(b) ?? 0) - (episodes.get(a) ?? 0));
    const wrongInRegistry = [...reg.labels].filter((l) => v[l] && v[l] !== 'S').sort((a, b) => (episodes.get(b) ?? 0) - (episodes.get(a) ?? 0));
    const top = (ls: string[]) => ls.slice(0, 6).map((l) => ({ label: l, episodes: episodes.get(l) ?? 0, verdict: v[l] ?? null }));
    return {
      id: t.id, query: t.query, judged: Object.keys(v).length, relevantLabels: relevant.length, relevantEpisodes,
      workbench: score(wb, v, episodes, relevantEpisodes),
      registry: { ...score(reg.labels, v, episodes, relevantEpisodes), how: reg.how, tasks: reg.taskIds.map((id) => ctx.reg.tasks[id].name) },
      examples: { missedByWorkbench: top(missedByWorkbench), wrongInWorkbench: top(wrongInWorkbench), missedByRegistry: top(missedByRegistry), wrongInRegistry: top(wrongInRegistry) },
    };
  });
  const totalRelevant = rows.reduce((a, r) => a + r.relevantEpisodes, 0);
  const micro = (k: 'workbench' | 'registry') => {
    const correct = rows.reduce((a, r) => a + r[k].correctEpisodes, 0);
    const judgedRetrieved = rows.reduce((a, r) => a + r[k].episodes * r[k].judgedShare, 0);
    return { recall: correct / totalRelevant, precision: correct / judgedRetrieved, correctEpisodes: correct };
  };
  const macro = (k: 'workbench' | 'registry', m: 'recall' | 'precision') => rows.reduce((a, r) => a + r[k][m], 0) / rows.length;
  const summary = {
    targets: rows.length,
    judgedLabels: rows.reduce((a, r) => a + r.judged, 0),
    relevantEpisodes: totalRelevant,
    workbench: { ...micro('workbench'), macroRecall: macro('workbench', 'recall'), macroPrecision: macro('workbench', 'precision') },
    registry: { ...micro('registry'), macroRecall: macro('registry', 'recall'), macroPrecision: macro('registry', 'precision') },
  };
  // Earlier runs stay in the record, so an improvement made after looking at misses is visible as such.
  const history: { version: string; rule: string; recall: number; precision: number }[] = [];
  const v1 = join(EVAL, 'results-v1-exact-keys.json');
  if (existsSync(v1)) {
    const prev = JSON.parse(readFileSync(v1, 'utf8')).summary;
    history.push({ version: 'v1', rule: 'exact task keys', recall: prev.registry.recall, precision: prev.registry.precision });
  }
  history.push({ version: 'v2', rule: 'a missing destination never conflicts with one; generic heads such as "area" defer to the noun before them', recall: summary.registry.recall, precision: summary.registry.precision });
  mkdirSync(join(EVAL), { recursive: true });
  writeFileSync(join(EVAL, 'results.json'), `${JSON.stringify({ evaluatedAt: new Date().toISOString(), summary, history, rows }, null, 1)}\n`);
  writeFileSync(join(OUT, 'eval.json'), JSON.stringify({ summary, history, rows }));
  const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
  console.log(JSON.stringify(summary, null, 1));
  for (const r of rows) console.log(`${r.id.padEnd(22)} wb R ${pct(r.workbench.recall).padStart(6)} P ${pct(r.workbench.precision).padStart(6)} | reg R ${pct(r.registry.recall).padStart(6)} P ${pct(r.registry.precision).padStart(6)} (${r.registry.how})`);
}

if (process.argv.includes('--requests')) await requests(); else await evaluate();
