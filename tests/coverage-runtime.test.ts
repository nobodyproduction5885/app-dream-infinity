import { describe, expect, it } from 'vitest';

import { createCoverageRegistry } from '../ops/instrumented-coverage/runtime';

describe('coverage runtime', () => {
  it('records unique function hits and keeps the largest function count', () => {
    const registry = createCoverageRegistry();
    const file = registry.registerFile('packages/core/src/example.ts', 2);
    registry.registerFile(file, 3);
    registry.recordFunctionHit(file, 1);
    registry.recordFunctionHit(file, 1);
    registry.recordFunctionHit(file, 2);

    expect(registry.snapshot()).toEqual([
      {
        file: 'packages/core/src/example.ts',
        functionCount: 3,
        hits: [1, 2],
      },
    ]);
  });

  it('normalizes Windows paths for deterministic reports', () => {
    const registry = createCoverageRegistry();

    expect(registry.registerFile('packages\\server\\src\\server.ts', 1)).toBe(
      'packages/server/src/server.ts',
    );
  });
});
