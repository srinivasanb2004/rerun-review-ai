import { readFile, writeFile } from 'node:fs/promises'
const html = await readFile('portable/index.html', 'utf8')
const js = html.match(/src="([^"]+\.js)"/)?.[1]
const css = html.match(/href="([^"]+\.css)"/)?.[1]
if (!js || !css) throw new Error('Check the Vite entry points')
const read = (path) => readFile('portable/' + path, 'utf8')
const script = (await read(js)).replace(/<\/script/gi, '<\\/script')
const styles = await read(css)
const notices = await readFile('THIRD-PARTY-NOTICES.txt', 'utf8')
const icon = await readFile('public/favicon.svg', 'utf8')
const combined = html
  .replace(
    /<link[^>]*rel="icon"[^>]*>/,
    () => '<link rel="icon" href="data:image/svg+xml,' + encodeURIComponent(icon) + '">',
  )
  .replace('</head>', () => '<!--\n' + notices.replaceAll('-->', '-- >') + '\n-->\n</head>')
  .replace(/<script[^>]+><\/script>/, '')
  .replace(/<link[^>]+stylesheet[^>]*>/, () => '<style>' + styles + '</style>')
  .replace('</body>', () => '<script type="module">' + script + '</script></body>')
await writeFile('portable/Rerun-Review.html', combined)
