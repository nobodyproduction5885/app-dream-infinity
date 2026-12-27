import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import BetterSqlite3 from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { createDreamModule, PersistenceRecoveryError, SqliteDreamRepository } from '@infinity/core';
import { createServer, startServer, type AppConfig } from '@infinity/server';
import type { Dream } from '@infinity/shared';

const temporaryRoots: string[] = [];

function runtimeConfig(databasePath: string): AppConfig {
  return Object.freeze({
    port: 0,
    host: '127.0.0.1',
    databasePath,
    logger: false,
    seed: false,
    trustProxy: undefined,
  });
}

function temporaryDatabase(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), 'dream-infinity-runtime-test-'));
  temporaryRoots.push(root);
  return path.join(root, 'journal.sqlite');
}

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe('SQLite server runtime', () => {
  it('preserves owned fields, edits, regenerated vectors, search, fusion, and deletion across restarts', async () => {
    const databasePath = temporaryDatabase();
    const config = runtimeConfig(databasePath);
    let app = await startServer(config);
    expect((await app.inject({ method: 'GET', url: '/dreams' })).json()).toEqual([]);

    const createdResponse = await app.inject({
      method: 'POST',
      url: '/dreams',
      payload: {
        title: 'Fictional silver orchard',
        text: 'A fictional moon hangs above a silver forest',
        tags: ['fictional', 'moon'],
      },
    });
    expect(createdResponse.statusCode).toBe(201);
    const created = createdResponse.json<Dream>();
    expect(created).toMatchObject({ userId: 'local-user', privacy: 'private' });
    expect(created.id).toEqual(expect.any(String));
    expect(created.t).toEqual(expect.any(String));
    const originalVector = created.vector;

    const metadataEdit = await app.inject({
      method: 'PATCH',
      url: `/dreams/${created.id}`,
      payload: { title: 'Fictional edited orchard', tags: ['edited', 'fictional'] },
    });
    expect(metadataEdit.statusCode).toBe(200);
    await app.close();

    app = await startServer(config);
    const afterFirstRestart = (
      await app.inject({ method: 'GET', url: `/dreams/${created.id}` })
    ).json<Dream>();
    expect(afterFirstRestart).toMatchObject({
      id: created.id,
      userId: created.userId,
      t: created.t,
      title: 'Fictional edited orchard',
      tags: ['edited', 'fictional'],
      privacy: 'private',
      vector: originalVector,
    });

    const narrativeEdit = await app.inject({
      method: 'PATCH',
      url: `/dreams/${created.id}`,
      payload: { text: 'A fictional river runs through a city of fire and light' },
    });
    const narrative = narrativeEdit.json<Dream>();
    expect(narrative.vector).not.toEqual(originalVector);
    await app.close();

    app = await startServer(config);
    const afterSecondRestart = (
      await app.inject({ method: 'GET', url: `/dreams/${created.id}` })
    ).json<Dream>();
    expect(afterSecondRestart.text).toBe('A fictional river runs through a city of fire and light');
    expect(afterSecondRestart.vector).toEqual(narrative.vector);

    const search = await app.inject({
      method: 'POST',
      url: '/search',
      payload: { q: 'fictional fire city' },
    });
    expect(search.statusCode).toBe(200);
    expect(search.headers['cache-control']).toContain('no-store');
    expect(search.json<{ results: unknown[] }>().results).toHaveLength(1);

    const fusion = await app.inject({
      method: 'POST',
      url: '/fuse',
      payload: { ids: [created.id] },
    });
    expect(fusion.statusCode).toBe(200);
    expect(fusion.headers['cache-control']).toContain('no-store');
    expect((await app.inject({ method: 'GET', url: '/metrics' })).statusCode).toBe(404);

    expect(
      (
        await app.inject({
          method: 'DELETE',
          url: `/dreams/${created.id}`,
        })
      ).statusCode,
    ).toBe(204);
    await app.close();

    app = await startServer(config);
    expect((await app.inject({ method: 'GET', url: '/dreams' })).json()).toEqual([]);
    await app.close();
  });

  it('does not expose journal/search sentinels in error logs or success responses', async () => {
    const databasePath = temporaryDatabase();
    const repository = new SqliteDreamRepository(databasePath);
    const dreamModule = createDreamModule({ repository });
    let logs = '';
    const app = createServer({
      dreams: dreamModule.application,
      logger: {
        level: 'error',
        stream: {
          write(message: string) {
            logs += message;
          },
        },
      },
    });
    app.addHook('onClose', async () => repository.close());
    await app.ready();

    const narrativeSentinel = 'FICTIONAL_JOURNAL_SENTINEL_4A7C';
    const searchSentinel = 'FICTIONAL_SEARCH_SENTINEL_9B2D';
    const created = (
      await app.inject({
        method: 'POST',
        url: '/dreams',
        payload: {
          title: 'Fictional log-redaction entry',
          text: narrativeSentinel,
        },
      })
    ).json<Dream>();
    await app.inject({
      method: 'POST',
      url: '/search',
      payload: { q: searchSentinel },
    });

    const database = new BetterSqlite3(databasePath);
    database.exec(`
      CREATE TRIGGER reject_logged_update BEFORE UPDATE ON dreams
      BEGIN SELECT RAISE(ABORT, 'FICTIONAL_DATABASE_SENTINEL_6C1E'); END;
    `);
    database.close();

    const failed = await app.inject({
      method: 'PATCH',
      url: `/dreams/${created.id}`,
      payload: { text: `${narrativeSentinel} changed` },
    });
    expect(failed.statusCode).toBe(500);
    expect(failed.json()).toEqual({ error: 'internal server error' });
    expect(logs).not.toContain(narrativeSentinel);
    expect(logs).not.toContain(searchSentinel);
    expect(logs).not.toContain('FICTIONAL_DATABASE_SENTINEL_6C1E');
    await app.close();
  });

  it('sanitizes startup failures for invalid targets', async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'dream-infinity-invalid-target-'));
    temporaryRoots.push(root);
    let failure: unknown;
    try {
      await startServer(runtimeConfig(root));
    } catch (error) {
      failure = error;
    }

    expect(failure).toBeInstanceOf(PersistenceRecoveryError);
    expect((failure as Error).message).toBe(
      'Local journal storage path could not be prepared safely',
    );
    expect((failure as Error).message).not.toContain(root);
  });
});
