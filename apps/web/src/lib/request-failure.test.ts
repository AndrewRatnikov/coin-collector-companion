/**
 * Tests for: lib/request-failure
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → src/lib/request-failure.ts, Approach 3
 * Covers criteria: #14, #18 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api-client';
import { requestFailure } from '@/lib/request-failure';

describe('requestFailure', () => {
  it('reads a failed or aborted fetch as no response', () => {
    expect(requestFailure(new TypeError('Failed to fetch'))).toBe('no-response');
    expect(requestFailure(new DOMException('aborted', 'AbortError'))).toBe('no-response');
  });

  it.each([500, 502, 503])('reads an ApiError %i as a server failure', (status) => {
    expect(requestFailure(new ApiError(status, 'x'))).toBe('server');
  });

  it.each([400, 401, 403, 404])('reads an ApiError %i as a client failure', (status) => {
    expect(requestFailure(new ApiError(status, 'x'))).toBe('client');
  });

  it('reads a 429 as a server failure, so a list stays on screen', () => {
    expect(requestFailure(new ApiError(429, 'Too many requests'))).toBe('server');
  });

  it('treats anything else, including undefined, as a client failure', () => {
    expect(requestFailure(undefined)).toBe('client');
    expect(requestFailure(null)).toBe('client');
    expect(requestFailure(new Error('boom'))).toBe('client');
  });
});
