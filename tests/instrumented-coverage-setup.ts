import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterAll } from 'vitest';

import { snapshotCoverage } from '../ops/instrumented-coverage/runtime';

afterAll(async () => {
  const outputDirectory = process.env.COVERAGE_OUTPUT_DIR;
  if (!outputDirectory) {
    return;
  }

  await mkdir(outputDirectory, { recursive: true });
  const outputPath = path.join(outputDirectory, `coverage-${randomUUID()}.json`);
  const payload = { files: snapshotCoverage() };
  await writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
});
