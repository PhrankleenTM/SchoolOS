export const SCHOOL_TIMEZONE = 'Africa/Lagos';

/**
 * The school's calendar date as YYYY-MM-DD. Using a fixed timezone keeps the
 * server (often UTC on a host) and the school on the same day.
 */
export function schoolDate(value: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SCHOOL_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value);
}
