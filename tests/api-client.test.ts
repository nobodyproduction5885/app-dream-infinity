import { describe, expect, it } from 'vitest';

import { buildRequestHeaders } from '../packages/ui/lib/api-client';

describe('UI API client headers', () => {
  it('does not declare JSON for a bodyless DELETE request', () => {
    expect(buildRequestHeaders({ method: 'DELETE' })).toBeUndefined();
  });

  it('declares JSON when a request includes a serialized body', () => {
    expect(buildRequestHeaders({ method: 'POST', body: '{}' })).toEqual({
      'Content-Type': 'application/json',
    });
  });
});
