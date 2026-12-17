import { describe, expect, it } from 'vitest';
import { naturalCompare, sortByNaturalName } from './sort.js';

describe('naturalCompare', () => {
  it('orders numbered levels sequentially', () => {
    const names = ['JSS10', 'JSS2', 'JSS1', 'JSS3'];
    expect([...names].sort(naturalCompare)).toEqual(['JSS1', 'JSS2', 'JSS3', 'JSS10']);
  });

  it('ignores case', () => {
    expect(naturalCompare('jss1', 'JSS2')).toBeLessThan(0);
  });
});

describe('sortByNaturalName', () => {
  it('sorts objects by name without mutating the input', () => {
    const rows = [{ name: 'Primary 10' }, { name: 'Primary 2' }, { name: 'Primary 1' }];
    expect(sortByNaturalName(rows).map((row) => row.name)).toEqual([
      'Primary 1',
      'Primary 2',
      'Primary 10',
    ]);
    expect(rows[0].name).toBe('Primary 10');
  });
});
