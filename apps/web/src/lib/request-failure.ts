import { ApiError } from '@/lib/api-client';

/** 'no-response': the server was never reached. 'server': it answered with a 5xx. 'client': anything else. */
export type RequestFailure = 'no-response' | 'server' | 'client';

export function requestFailure(error: unknown): RequestFailure {
  if (error instanceof TypeError) return 'no-response';
  if (error instanceof DOMException && error.name === 'AbortError') return 'no-response';
  if (error instanceof ApiError && error.status >= 500) return 'server';
  return 'client';
}
