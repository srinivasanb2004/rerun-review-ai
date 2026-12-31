import originalXml from '../../samples/original.xml?raw'
import retryXml from '../../samples/retry.xml?raw'
import mixedXml from '../../samples/mixed-retry.xml?raw'
import criteria from '../../samples/criteria.txt?raw'
import { parseReport } from './junit'
import { criteriaFrom, type Review } from './review'
export function sample(mixed = false): Review {
  const original = parseReport(originalXml)
  return {
    sample: true,
    title: 'Checkout flow',
    criteria: criteriaFrom(criteria),
    original,
    retry: parseReport(mixed ? mixedXml : retryXml),
    files: ['original.xml', mixed ? 'mixed-retry.xml' : 'retry.xml'],
    links: [...original.keys()],
  }
}
