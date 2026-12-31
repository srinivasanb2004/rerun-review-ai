import { env, pipeline } from '@huggingface/transformers'
import { nearest, simplify } from '../core/rank'
import spec from '../../model.json'

const local = import.meta.env.RR_LOCAL_MODEL
env.allowLocalModels = local
env.allowRemoteModels = !local
env.useBrowserCache = !local
env.localModelPath = new URL(
  import.meta.env.DEV ? '/models/' : '../models/',
  self.location.href,
).href

if (env.backends.onnx.wasm) {
  env.backends.onnx.wasm.numThreads = 1
  // Use the runtime shipped with the installed library, including on an offline origin.
  const wasm = new URL(
    '../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm',
    import.meta.url,
  ).href
  env.backends.onnx.wasm.wasmPaths = { wasm }
}
const create = () =>
  pipeline('feature-extraction', spec.id, {
    revision: local ? 'main' : spec.revision,
    device: 'wasm',
    dtype: 'q8',
  })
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
