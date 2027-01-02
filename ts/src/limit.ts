export function createLimit(most: number, periodMs: number): (key: string) => boolean {
  let until = 0
  let counts = new Map<string, number>()
  return (key: string): boolean => {
    const now = Date.now()
    if (now >= until) {
      until = now + periodMs
      counts = new Map<string, number>()
    }
    const next = (counts.get(key) ?? 0) + 1
    counts.set(key, next)
    return next <= most
  }
}
