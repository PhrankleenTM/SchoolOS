import { describe, expect, it } from 'vitest';
import { schoolDate } from './date.js';

describe('schoolDate', () => {
  it('formats an instant as YYYY-MM-DD', () => {
    expect(schoolDate(new Date('2026-12-17T10:00:00Z'))).toBe('2026-12-17');
  });

  it('uses the Lagos day, not the UTC day, around midnight', () => {
    // 23:30 UTC on the 16th is already 00:30 on the 17th in Lagos (UTC+1).
    expect(schoolDate(new Date('2026-12-16T23:30:00Z'))).toBe('2026-12-17');
    // 22:30 UTC on the 16th is still 23:30 on the 16th in Lagos.
    expect(schoolDate(new Date('2026-12-16T22:30:00Z'))).toBe('2026-12-16');
  });
});
