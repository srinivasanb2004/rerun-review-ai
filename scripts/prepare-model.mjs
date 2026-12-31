import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { createHash } from 'node:crypto'
import model from '../model.json' with { type: 'json' }

const root = join('public', 'models', model.id)
const hash = (data) => createHash('sha256').update(data).digest('hex')

for (const file of model.files) {
  const target = join(root, file)
  const expected = model.sha256[file]
  if (!expected) throw Error('Missing digest for ' + file)
  const cached = await readFile(target).catch(() => null)
  if (cached && hash(cached) === expected) {
    console.log('Already cached', file)
    continue
  }
  const url = 'https://huggingface.co/' + model.id + '/resolve/' + model.revision + '/' + file
  const response = await fetch(url, { signal: AbortSignal.timeout(120000) })
  if (!response.ok) throw Error('Failed to download ' + file + ' (' + response.status + ')')
  const bytes = Buffer.from(await response.arrayBuffer())
  if (hash(bytes) !== expected) throw Error('Unexpected content for ' + file)
  if (file.endsWith('.json')) JSON.parse(bytes.toString('utf8'))
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, bytes)
  console.log(file, bytes.length, hash(bytes))
}
await writeFile(join(root, 'revision.txt'), model.revision)
console.log('Model prepared. Restart Vite or rebuild to use it locally.')
