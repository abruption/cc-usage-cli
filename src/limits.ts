/** A usage ratio must also be representable as a percentage for display. */
export function isUtilization(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && Number.isFinite(value * 100);
}

export function isResetTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
