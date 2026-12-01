/** Missing optional expiry is unbounded; malformed supplied values deny access. */
export function timestampMillis(value: unknown): number | undefined {
  try {
    const parsed = typeof value === 'string'
      ? Date.parse(value)
      : value && typeof value === 'object' && 'toMillis' in value && typeof value.toMillis === 'function'
        ? value.toMillis()
        : undefined;
    return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export function expiredOrInvalid(value: unknown, now: number): boolean {
  if (value === null || value === undefined) return false;
  const expiry = timestampMillis(value);
  return expiry === undefined || !Number.isFinite(now) || now >= expiry;
}

export function activeWindow(from: unknown, to: unknown, now: number): boolean {
  const start = timestampMillis(from);
  return Number.isFinite(now) && start !== undefined && start <= now && !expiredOrInvalid(to, now);
}
