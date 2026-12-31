export type Outcome = 'Passed' | 'Failed' | 'Error' | 'Skipped' | 'Ambiguous'
export interface TestCase {
  id: string
  suite: string
  group: string
  name: string
  result: Outcome
}
export type Report = Map<string, TestCase>
export const LIMIT = 2 * 1024 * 1024
function readField(node: Element, field: string) {
  const text = (node.getAttribute(field) || '').trim()
  if (text.length > 300) throw Error('Suite, class or test name longer than 300 characters.')
  return text
}
// Use a tuple, so a slash or dot in a suite name cannot merge distinct tests.
export function parseReport(xml: string): Report {
  if (new Blob([xml]).size > LIMIT) throw Error('Use a report of 2 MiB or less.')
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('Use XML without DTDs or entity declarations.')
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (
    doc.querySelector('parsererror') ||
    !['testsuite', 'testsuites'].includes(doc.documentElement.localName)
  )
    throw Error('Choose well-formed JUnit XML with a testsuite or testsuites root.')
  const nodes = doc.getElementsByTagNameNS('*', 'testcase')
  if (!nodes.length || nodes.length > 2000)
    throw Error('Expected 1 to 2,000 test cases per report.')
  const report: Report = new Map()
  for (const node of nodes) {
    if (node.parentElement?.localName !== 'testsuite')
      throw Error('Each test must be a direct child of a test suite.')
    const path: string[] = []
    for (let p: Element | null = node.parentElement; p; p = p.parentElement) {
      if (p.localName === 'testsuite') path.unshift(readField(p, 'name'))
      else if (p.localName !== 'testsuites') throw Error('Unexpected wrapper around a test suite.')
      if (path.length > 20) throw Error('More than 20 nested suites.')
    }
    const group = readField(node, 'classname'),
      name = readField(node, 'name')
    if (!name || !path.length) throw Error('Each test needs a name and a parent test suite.')
    const id = JSON.stringify([path, group, name])
    const markers = Array.from(node.children, (c) => c.localName)
    const supported = ['failure', 'error', 'skipped', 'system-out', 'system-err', 'properties']
    const status = (node.getAttribute('status') || '').toLowerCase()
    const flags = markers.filter((k) => ['failure', 'error', 'skipped'].includes(k))
    const uncertain =
      Array.from(node.childNodes).some(
        (child) => (child.nodeType === 3 || child.nodeType === 4) && child.textContent?.trim(),
      ) ||
      report.has(id) ||
      markers.some((k) => !supported.includes(k)) ||
      flags.length > 1 ||
      !['', 'run', 'passed', 'success'].includes(status) ||
      (['passed', 'success'].includes(status) && flags.length > 0) ||
      node.hasAttribute('result') ||
      node.hasAttribute('outcome')
    const result: Outcome = uncertain
      ? 'Ambiguous'
      : flags[0] === 'error'
        ? 'Error'
        : flags[0] === 'failure'
          ? 'Failed'
          : flags[0] === 'skipped'
            ? 'Skipped'
            : 'Passed'
    report.set(id, { id, name, group, suite: path.join(' / '), result })
  }
  return report
}
export async function readReport(file: File) {
  if (file.size > LIMIT) throw Error('Use a report of 2 MiB or less.')
  return parseReport(await file.text())
}