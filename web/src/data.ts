import { useEffect, useState } from 'react';
import { buildIndex, type RegistryIndex } from '../../src/core/mapper';
import type { Decisions } from '../../src/core/registry';
import type { WorkerRequest, WorkerResponse } from './worker';

export const BASE = import.meta.env.BASE_URL;
/** Absolute base URL for the worker: a worker resolves relative paths against its own script, not the page. */
export const BASE_ABS = new URL(BASE, window.location.href).href;
declare const __BUILD_ID__: string;
export const BUILD_ID = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';
export const REPO_URL = 'https://github.com/RobOHt/egoverse-task-registry';
export const FLAG = { live: 1, indexed: 2, single: 4, activity: 8 } as const;

export interface Task {
  id: number;
  key: string;
  name: string;
  category: string;
  episodes: number;
  singleEpisodes: number;
  compoundEpisodes: number;
  indexedEpisodes: number;
  liveOnlyEpisodes: number;
  labels: number[];
}
export type LabelRow = [raw: string, episodes: number, flags: number, taskIds: number[]];

export interface Meta {
  builtAt: string;
  model: string;
  sources: { catalogFetchedAt: string; typeaheadFetchedAt: string; indexFetchedAt: string };
  live: { episodes: number; active: number; frames: number; distinctTasks: number; embodiments: number; labs: number; labelsSeen: number; episodesSeen: number };
  index: { generatedAt: string; model: string; labels: number; episodes: number; ageDays: number };
  freshness: {
    topLabels: number; topMissing: number; topMissingEpisodes: number; topMissingExamples: { label: string; episodes: number }[];
    liveOnlyLabels: number; liveOnlyEpisodes: number; liveOnlyMatchedByNormalization: number; liveOnlyMatchedByNormalizationEpisodes: number;
    liveOnlyMatchedByRegistry: number; liveOnlyMatchedByRegistryEpisodes: number;
  };
  registry: { labels: number; episodes: number; normalizedKeys: number; tasks: number; tasksWithSingleLabels: number; tasksWithSeveralSpellings: number; verbGroups: number; nominals: number; objectSynonymGroups: number };
  contract: {
    catalog: {
      operator: { checkedValues: number; checkedEpisodes: number; placeholder: { values: number; episodes: number }; sourceAsOperator: { values: number; episodes: number } };
      scene: { checkedValues: number; checkedEpisodes: number; placeholder: { values: number; episodes: number }; numeric: { values: number; episodes: number } };
      licensedEpisodes: number;
    };
    taskNames: Record<string, { labels: number; episodes: number }>;
  };
}

export interface EvalRow {
  id: string;
  query: string;
  judged: number;
  relevantLabels: number;
  relevantEpisodes: number;
  workbench: { labels: number; episodes: number; correctEpisodes: number; recall: number; precision: number; judgedShare: number };
  registry: { labels: number; episodes: number; correctEpisodes: number; recall: number; precision: number; judgedShare: number; how: string; tasks: string[] };
  examples: Record<'missedByWorkbench' | 'wrongInWorkbench' | 'missedByRegistry' | 'wrongInRegistry', { label: string; episodes: number; verdict: 'S' | 'C' | 'D' | null }[]>;
}
export interface Evaluation {
  summary: {
    targets: number; judgedLabels: number; relevantEpisodes: number;
    workbench: { recall: number; precision: number; correctEpisodes: number; macroRecall: number; macroPrecision: number };
    registry: { recall: number; precision: number; correctEpisodes: number; macroRecall: number; macroPrecision: number };
  };
  history?: { version: string; rule: string; recall: number; precision: number }[];
  rows: EvalRow[];
}

export interface Data {
  meta: Meta;
  tasks: Task[];
  labels: LabelRow[];
  decisions: Decisions;
  evaluation: Evaluation | null;
  index: RegistryIndex;
  labelByRaw: Map<string, number>;
}

let cache: Promise<Data> | null = null;

export function loadData(): Promise<Data> {
  cache ??= (async () => {
    const [registry, decisions, evaluation] = await Promise.all([
      fetch(`${BASE}data/registry.json?v=${BUILD_ID}`).then((r) => r.json()),
      fetch(`${BASE}data/decisions.json?v=${BUILD_ID}`).then((r) => r.json()),
      fetch(`${BASE}data/eval.json?v=${BUILD_ID}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    const labels = registry.labels as LabelRow[];
    return {
      meta: registry.meta,
      tasks: registry.tasks,
      labels,
      decisions,
      evaluation,
      index: buildIndex(labels, registry.tasks),
      labelByRaw: new Map(labels.map((l, i) => [l[0], i])),
    };
  })();
  return cache;
}

export function useData() {
  const [state, setState] = useState<{ data: Data | null; error: string | null }>({ data: null, error: null });
  useEffect(() => {
    let alive = true;
    loadData().then((data) => alive && setState({ data, error: null })).catch((e) => alive && setState({ data: null, error: String(e) }));
    return () => { alive = false; };
  }, []);
  return state;
}

// One shared worker for the model and both indexes.
let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (r: WorkerResponse) => void; reject: (e: Error) => void; progress?: (m: string) => void }>();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      const p = pending.get(data.id);
      if (!p) return;
      if (data.type === 'progress') { p.progress?.(data.message); return; }
      pending.delete(data.id);
      if (data.type === 'error') p.reject(new Error(data.message)); else p.resolve(data);
    };
  }
  return worker;
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

export function ask<T extends WorkerResponse>(req: DistributiveOmit<WorkerRequest, 'id'>, progress?: (m: string) => void): Promise<T> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve: resolve as (r: WorkerResponse) => void, reject, progress });
    getWorker().postMessage({ ...req, id } as WorkerRequest);
  });
}

export const fmt = (n: number) => n.toLocaleString('en-US');
export const pct = (x: number, digits = 0) => `${(100 * x).toFixed(digits)}%`;
export const day = (iso: string) => new Date(iso).toISOString().slice(0, 10);

export function taskLabels(data: Data, task: Task) {
  return task.labels.map((i) => ({ index: i, raw: data.labels[i][0], episodes: data.labels[i][1], flags: data.labels[i][2], taskIds: data.labels[i][3] }));
}

/** Rules a researcher can paste into the workbench "Custom rules" panel (match any). */
export function workbenchRules(labels: string[]) {
  return labels.map((l) => `task equals ${l}`).join('\n');
}
