import { env, pipeline } from '@huggingface/transformers'
import { nearest, simplify } from '../core/rank'
env.allowLocalModels = false
if (env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1
const create = () =>
  pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { device: 'wasm', dtype: 'q8' })
let extractor: ReturnType<typeof create> | undefined
self.onmessage = async ({ data }: { data: { query: string; names: string[] } }) => {
  try {
    const model = await (extractor ??= create())
    const inputs = [data.query, ...data.names.map(simplify)]
    const vectors: number[][] = []
    for (let i = 0; i < inputs.length; i += 8) {
      const out = await model(inputs.slice(i, i + 8), { pooling: 'mean', normalize: true })
      vectors.push(...(out.tolist() as number[][]))
    }
    self.postMessage({ indices: nearest(vectors[0], vectors.slice(1)) })
  } catch {
    extractor = undefined
    self.postMessage({ error: true })
  }
}
