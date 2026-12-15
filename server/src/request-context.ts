import { AsyncLocalStorage } from 'node:async_hooks';

export type RequestContext = {
  schoolId?: string;
  role?: string;
};

export const requestContext = new AsyncLocalStorage<RequestContext>();
