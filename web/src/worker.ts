/// <reference lib="webworker" />
// Runs the embedding model and both searches off the main thread.
//  - "workbench": the EgoVerse Research Workbench's own semantic index, fetched from its public URL
//    (served with Access-Control-Allow-Origin: *), searched exactly the way its worker does.
//  - "tasks": this registry's task names, embedded with the same model at build time.

import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';
import { prepareIndex, scoreIndex, WORKBENCH_INDEX_URL, WORKBENCH_VECTORS_URL, workbenchQueryText, type SemanticIndex } from '../../src/core/baseline';
import { cosineAll, table, topK, type VectorTable } from '../../src/core/vectors';

env.allowLocalModels = false;
declare const __BUILD_ID__: string;
const BUILD_ID = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';
const MODEL = 'Xenova/all-MiniLM-L6-v2';

export type WorkerRequest =
  | { id: number; type: 'search'; query: string; threshold: number; base: string; k: number }
  | { id: number; type: 'nearest'; texts: string[]; base: string; k: number };

export type WorkerResponse =
  | { id: number; type: 'progress'; message: string }
  | { id: number; type: 'error'; message: string }
  | { id: number; type: 'search'; workbench: { name: string; count: number; score: number }[]; workbenchGeneratedAt: string; workbenchLabels: number; tasks: { taskId: number; score: number }[]; ms: number }
  | { id: number; type: 'nearest'; results: { taskId: number; score: number }[][] };

let extractor: Promise<FeatureExtractionPipeline> | null = null;
// The pipeline() overloads are too large for the type checker to resolve, so call it through a narrow signature.
const makePipeline = pipeline as unknown as (task: 'feature-extraction', model: string, options: object) => Promise<FeatureExtractionPipeline>;
let workbench: Promise<SemanticIndex> | null = null;
let tasks: Promise<{ t: VectorTable; ids: number[] }> | null = null;

const post = (m: WorkerResponse) => (self as unknown as Worker).postMessage(m);

function model(id: number) {
  extractor ??= (async () => {
    post({ id, type: 'progress', message: 'Loading the embedding model (all-MiniLM-L6-v2, about 23 MB, once per browser)' });
    return makePipeline('feature-extraction', MODEL, { dtype: 'q8', device: 'wasm' });
  })();
  return extractor;
}

function workbenchIndex(id: number) {
  workbench ??= (async () => {
    post({ id, type: 'progress', message: 'Loading the workbench semantic index from egoverse-research-workbench.vercel.app (about 12 MB)' });
    const [file, vectors] = await Promise.all([
      fetch(WORKBENCH_INDEX_URL).then((r) => { if (!r.ok) throw new Error(`workbench index ${r.status}`); return r.json(); }),
      fetch(WORKBENCH_VECTORS_URL).then((r) => { if (!r.ok) throw new Error(`workbench vectors ${r.status}`); return r.arrayBuffer(); }),
    ]);
    return prepareIndex(file, new Int8Array(vectors));
  })();
  workbench.catch(() => { workbench = null; });
  return workbench;
}

function taskVectors(base: string) {
  tasks ??= (async () => {
    const [meta, bin] = await Promise.all([
      fetch(`${base}data/task-vectors.json?v=${BUILD_ID}`).then((r) => r.json()),
      fetch(`${base}data/task-vectors.bin?v=${BUILD_ID}`).then((r) => r.arrayBuffer()),
    ]);
    return { t: table(new Int8Array(bin), meta.dimensions), ids: meta.taskIds as number[] };
  })();
  return tasks;
}

async function embedOne(id: number, text: string): Promise<Float32Array> {
  const m = await model(id);
  const out = await m(text, { pooling: 'mean', normalize: true });
  return out.data as Float32Array;
}

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  try {
    if (data.type === 'search') {
      const started = performance.now();
      const [vec, index, tv] = await Promise.all([embedOne(data.id, workbenchQueryText(data.query)), workbenchIndex(data.id), taskVectors(data.base)]);
      post({ id: data.id, type: 'progress', message: 'Searching' });
      const hits = scoreIndex(index, vec).filter((h) => h.score >= data.threshold);
      const near = topK(cosineAll(tv.t, vec), data.k).map((h) => ({ taskId: tv.ids[h.index], score: h.score }));
      post({ id: data.id, type: 'search', workbench: hits, workbenchGeneratedAt: index.generatedAt, workbenchLabels: index.tasks.length, tasks: near, ms: Math.round(performance.now() - started) });
    } else if (data.type === 'nearest') {
      const tv = await taskVectors(data.base);
      const results: { taskId: number; score: number }[][] = [];
      for (const text of data.texts) {
        const vec = await embedOne(data.id, text);
        results.push(topK(cosineAll(tv.t, vec), data.k).map((h) => ({ taskId: tv.ids[h.index], score: h.score })));
      }
      post({ id: data.id, type: 'nearest', results });
    }
  } catch (e) {
    post({ id: data.id, type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
};
