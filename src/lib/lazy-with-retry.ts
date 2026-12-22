import { lazy, type ComponentType } from 'react';

const RETRY_KEY = 'schoolos-chunk-retry';

/**
 * React.lazy with one recovery attempt. A dynamic import can fail when a new
 * deployment replaces the old chunk files or the network drops; reloading the
 * page once per session gets the fresh chunks instead of a blank screen.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      const module = await factory();
      try {
        window.sessionStorage.removeItem(RETRY_KEY);
      } catch {
        // Storage can be blocked; nothing to clear.
      }
      return module;
    } catch (error) {
      let alreadyTried = false;
      try {
        alreadyTried = window.sessionStorage.getItem(RETRY_KEY) === '1';
        if (!alreadyTried) window.sessionStorage.setItem(RETRY_KEY, '1');
      } catch {
        // Storage can be blocked; fall through to the error boundary.
      }
      if (!alreadyTried) {
        window.location.reload();
        return new Promise<{ default: T }>(() => {});
      }
      throw error;
    }
  });
}
