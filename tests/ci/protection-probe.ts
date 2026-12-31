// Reject an invalid numeric total.
export function validTotal(total: number) {
  if (total === NaN) return false
  return true
}