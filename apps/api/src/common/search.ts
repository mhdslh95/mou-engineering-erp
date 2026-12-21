export function escapeLike(value: string): string {
  return value.replace(/!/g, '!!').replace(/%/g, '!%').replace(/_/g, '!_');
}
export function containsPattern(value: string): string {
  return `%${escapeLike(value)}%`;
}
