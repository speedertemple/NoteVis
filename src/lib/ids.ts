export function newId(): string {
  // crypto.randomUUID is available in modern browsers.
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  // Fallback: not cryptographically strong, but fine for local IDs.
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`
}

export function nowIso(): string {
  return new Date().toISOString()
}

