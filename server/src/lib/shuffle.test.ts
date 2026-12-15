import { describe, expect, it } from 'vitest';
import { seededShuffle } from './shuffle.js';

describe('seededShuffle', () => {
  const items = ['a', 'b', 'c', 'd', 'e'];

  it('is deterministic for the same seed', () => {
    expect(seededShuffle(items, 'attempt-1')).toEqual(seededShuffle(items, 'attempt-1'));
  });

  it('keeps every item', () => {
    expect([...seededShuffle(items, 'attempt-2')].sort()).toEqual([...items].sort());
  });

  it('does not mutate the input', () => {
    const copy = [...items];
    seededShuffle(items, 'attempt-3');
    expect(items).toEqual(copy);
  });

  it('can reorder for different seeds', () => {
    const first = seededShuffle([...Array(20).keys()], 'a');
    const second = seededShuffle([...Array(20).keys()], 'b');
    expect(first).not.toEqual(second);
  });
});
