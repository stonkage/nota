/** Returns true if value is a positive integer string. */
export function isPositiveInt(value: unknown): value is string {
  return typeof value === "string" && /^\d+$/.test(value) && parseInt(value, 10) > 0;
}
