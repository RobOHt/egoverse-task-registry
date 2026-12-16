// A faithful reproduction of the EgoVerse Research Workbench's semantic task search
// (semantic-worker.mjs on egoverse-research-workbench.vercel.app): the query is embedded with
// Xenova/all-MiniLM-L6-v2 (q8, mean pooling, normalized), every indexed task label is scored as
// dot(query, v) / |v| against its int8 vector, and labels at or above the threshold (0.60 by
// default) are kept. The index files are fetched from the workbench itself, so this always
// reflects the index it serves today.

export const WORKBENCH_INDEX_URL = 'https://egoverse-research-workbench.vercel.app/semantic/tasks.json';
export const WORKBENCH_VECTORS_URL = 'https://egoverse-research-workbench.vercel.app/semantic/vectors.bin';
export const WORKBENCH_THRESHOLD = 0.6;

export interface IndexFile {
  model: string;
  dimensions: number;
  generatedAt: string;
  tasks: { name: string; count: number }[];
}

export interface SemanticIndex extends IndexFile {
  vectors: Int8Array;
  norms: Float32Array;
}

export interface IndexHit {
  name: string;
  /** Episode count recorded in the index when it was generated. */
  count: number;
  score: number;
}

export function prepareIndex(file: IndexFile, vectors: Int8Array): SemanticIndex {
  const { dimensions } = file;
  if (vectors.length !== file.tasks.length * dimensions) {
    throw new Error(`vectors.bin has ${vectors.length} values, expected ${file.tasks.length} x ${dimensions}`);
  }
  const norms = new Float32Array(file.tasks.length);
  for (let n = 0; n < file.tasks.length; n++) {
    let sq = 0;
    for (let c = 0; c < dimensions; c++) { const v = vectors[n * dimensions + c]; sq += v * v; }
    norms[n] = Math.sqrt(sq);
  }
  return { ...file, vectors, norms };
}

/** The workbench lowercases nothing and only swaps underscores for spaces before embedding. */
export function workbenchQueryText(query: string): string {
  return query.replaceAll('_', ' ');
}

/** Score every indexed label against an already embedded query; sorted like the workbench (score, then name). */
export function scoreIndex(index: SemanticIndex, query: ArrayLike<number>): IndexHit[] {
  const { dimensions, tasks, vectors, norms } = index;
  const hits: IndexHit[] = new Array(tasks.length);
  for (let n = 0; n < tasks.length; n++) {
    let dot = 0;
    const base = n * dimensions;
    for (let c = 0; c < dimensions; c++) dot += query[c] * vectors[base + c];
    hits[n] = { name: tasks[n].name, count: tasks[n].count, score: norms[n] ? dot / norms[n] : 0 };
  }
  return hits.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export function searchIndex(index: SemanticIndex, query: ArrayLike<number>, threshold = WORKBENCH_THRESHOLD): IndexHit[] {
  return scoreIndex(index, query).filter((h) => h.score >= threshold);
}
