/** Sorts names the way people read them: JSS1, JSS2, JSS10, not JSS1, JSS10, JSS2. */
export function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

export function sortByNaturalName<T extends { name: string }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => naturalCompare(a.name, b.name));
}
