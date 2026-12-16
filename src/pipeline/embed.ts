// Node embedder with the same model and settings as the workbench and the browser app.
import { pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';

export const MODEL = 'Xenova/all-MiniLM-L6-v2';
let extractor: Promise<FeatureExtractionPipeline> | null = null;

// The pipeline() overloads are too large for the type checker to resolve, so call it through a narrow signature.
const makePipeline = pipeline as unknown as (task: 'feature-extraction', model: string, options: object) => Promise<FeatureExtractionPipeline>;

function load() {
  extractor ??= makePipeline('feature-extraction', MODEL, { dtype: 'q8', device: 'cpu' });
  return extractor;
}

/** Embed texts in batches; returns unit vectors (mean pooling, normalized). */
export async function embed(texts: string[], batch = 64): Promise<Float32Array[]> {
  const model = await load();
  const out: Float32Array[] = [];
  for (let i = 0; i < texts.length; i += batch) {
    const chunk = texts.slice(i, i + batch);
    const tensor = await model(chunk, { pooling: 'mean', normalize: true });
    const dims = tensor.dims[1];
    const data = tensor.data as Float32Array;
    for (let r = 0; r < chunk.length; r++) out.push(data.slice(r * dims, (r + 1) * dims));
  }
  return out;
}
