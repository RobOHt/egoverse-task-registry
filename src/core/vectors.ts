// Int8 vector storage for task names, scored the same way as the workbench index.

export interface VectorTable {
  dimensions: number;
  vectors: Int8Array;
  norms: Float32Array;
}

/** Quantize unit vectors to int8 with a fixed scale of 127, the same layout the workbench uses. */
export function quantize(rows: ArrayLike<number>[], dimensions: number): Int8Array {
  const out = new Int8Array(rows.length * dimensions);
  rows.forEach((row, n) => {
    for (let c = 0; c < dimensions; c++) out[n * dimensions + c] = Math.max(-127, Math.min(127, Math.round(row[c] * 127)));
  });
  return out;
}

export function table(vectors: Int8Array, dimensions: number): VectorTable {
  const count = vectors.length / dimensions;
  const norms = new Float32Array(count);
  for (let n = 0; n < count; n++) {
    let sq = 0;
    for (let c = 0; c < dimensions; c++) { const v = vectors[n * dimensions + c]; sq += v * v; }
    norms[n] = Math.sqrt(sq);
  }
  return { dimensions, vectors, norms };
}

/** Cosine similarity between a unit query and every stored row. */
export function cosineAll(t: VectorTable, query: ArrayLike<number>): Float32Array {
  const count = t.norms.length;
  const out = new Float32Array(count);
  for (let n = 0; n < count; n++) {
    let dot = 0;
    const base = n * t.dimensions;
    for (let c = 0; c < t.dimensions; c++) dot += query[c] * t.vectors[base + c];
    out[n] = t.norms[n] ? dot / t.norms[n] : 0;
  }
  return out;
}

export function topK(scores: Float32Array, k: number, minScore = -1): { index: number; score: number }[] {
  const out: { index: number; score: number }[] = [];
  for (let i = 0; i < scores.length; i++) if (scores[i] >= minScore) out.push({ index: i, score: scores[i] });
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, k);
}
