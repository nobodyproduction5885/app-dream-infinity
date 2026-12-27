import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import BetterSqlite3 from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import {
  EmbeddingTextVectorizer,
  InMemoryDreamRepository,
  PersistenceError,
  PersistenceRecoveryError,
  SQLITE_SCHEMA_VERSION,
  SqliteDreamRepository,
  type DreamRepository,
} from '@infinity/core';
import type { Dream } from '@infinity/shared';

const temporaryRoots: string[] = [];
const vectorizer = new EmbeddingTextVectorizer();

function temporaryDatabase(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), 'dream-infinity-sqlite-test-'));
  temporaryRoots.push(root);
  const parent = path.join(root, 'nested');
  mkdirSync(parent);
  return path.join(parent, 'journal.sqlite');
}

function dream(id: string, overrides: Partial<Dream> = {}): Dream {
  const text = overrides.text ?? `fictional moonlit forest ${id}`;
  return {
    id,
    userId: 'local-user',
    t: '2026-07-27T12:00:00.000Z',
    title: `Fictional dream ${id}`,
    text,
    tags: [' moon ', 'MOON', id],
    privacy: 'private',
    vector: vectorizer.vectorize(text),
    ...overrides,
  };
}

function exerciseRepositoryContract(repository: DreamRepository): void {
  const first = repository.save(dream('first'));
  const second = repository.save(dream('second'));

  first.tags?.push('mutated');
  first.vector.Light = 123;
  expect(repository.findById('first')).not.toEqual(first);

  repository.save({ ...second, title: 'Updated second' });
  expect(repository.list().map((entry) => entry.id)).toEqual(['first', 'second']);
  expect(repository.count()).toBe(2);
  expect(repository.delete('missing')).toBe(false);
  expect(repository.delete('first')).toBe(true);
  expect(repository.count()).toBe(1);
  repository.clear();
  expect(repository.list()).toEqual([]);
  expect(repository.count()).toBe(0);
}

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe('SQLite repository', () => {
  it('creates schema version 1 with the documented runtime policies', () => {
    const databasePath = temporaryDatabase();
    const repository = new SqliteDreamRepository(databasePath);
    repository.close();

    const database = new BetterSqlite3(databasePath, { readonly: true });
    expect(database.pragma('user_version', { simple: true })).toBe(SQLITE_SCHEMA_VERSION);
    expect(database.pragma('journal_mode', { simple: true })).toBe('wal');
    expect(database.pragma('synchronous', { simple: true })).toBe(1);
    expect(database.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(database.pragma('table_info(dreams)')).toEqual([
      expect.objectContaining({ name: 'sequence', type: 'INTEGER', pk: 1 }),
      expect.objectContaining({ name: 'id', type: 'TEXT', notnull: 1 }),
      expect.objectContaining({ name: 'user_id', type: 'TEXT', notnull: 1 }),
      expect.objectContaining({ name: 't', type: 'TEXT', notnull: 1 }),
      expect.objectContaining({ name: 'title', type: 'TEXT', notnull: 1 }),
      expect.objectContaining({ name: 'text', type: 'TEXT', notnull: 1 }),
      expect.objectContaining({ name: 'tags_json', type: 'TEXT' }),
      expect.objectContaining({ name: 'privacy', type: 'TEXT', notnull: 1 }),
      expect.objectContaining({ name: 'vector_json', type: 'TEXT', notnull: 1 }),
    ]);
    database.close();
  });

  it('runs the same repository contract for memory and SQLite', () => {
    exerciseRepositoryContract(new InMemoryDreamRepository());
    const sqlite = new SqliteDreamRepository(temporaryDatabase());
    exerciseRepositoryContract(sqlite);
    sqlite.close();
  });

  it('persists create, update order, delete, clear, and count across reopen', () => {
    const databasePath = temporaryDatabase();
    let repository = new SqliteDreamRepository(databasePath);
    repository.save(dream('first'));
    repository.save(dream('second'));
    repository.close();

    repository = new SqliteDreamRepository(databasePath);
    repository.save(dream('first', { title: 'Updated first' }));
    expect(repository.list().map(({ id, title }) => ({ id, title }))).toEqual([
      { id: 'first', title: 'Updated first' },
      { id: 'second', title: 'Fictional dream second' },
    ]);
    expect(repository.delete('second')).toBe(true);
    repository.close();

    repository = new SqliteDreamRepository(databasePath);
    expect(repository.count()).toBe(1);
    repository.clear();
    repository.close();

    repository = new SqliteDreamRepository(databasePath);
    expect(repository.count()).toBe(0);
    expect(repository.save(dream('after-clear')).id).toBe('after-clear');
    repository.close();
  });

  it('normalizes identically and returns defensive copies', () => {
    const input = dream('parity', {
      title: '  Trimmed title  ',
      tags: ['  portal  ', 'PORTAL', 'shadow'],
    });
    const memory = new InMemoryDreamRepository();
    const sqlite = new SqliteDreamRepository(temporaryDatabase());

    expect(sqlite.save(input)).toEqual(memory.save(input));
    const loaded = sqlite.findById('parity');
    expect(loaded).not.toBeNull();
    loaded?.tags?.push('changed');
    if (loaded) {
      loaded.vector.Portal = 99;
    }
    expect(sqlite.findById('parity')).toEqual(memory.findById('parity'));
    sqlite.close();
  });

  it('reopens an existing supported schema without rewriting records', () => {
    const databasePath = temporaryDatabase();
    const repository = new SqliteDreamRepository(databasePath);
    repository.save(dream('stable'));
    repository.close();
    const before = readFileSync(databasePath);

    const reopened = new SqliteDreamRepository(databasePath);
    expect(reopened.findById('stable')?.title).toBe('Fictional dream stable');
    reopened.close();
    expect(readFileSync(databasePath)).toEqual(before);
  });

  it('rejects a future schema without replacing the file', () => {
    const databasePath = temporaryDatabase();
    const database = new BetterSqlite3(databasePath);
    database.pragma(`user_version = ${SQLITE_SCHEMA_VERSION + 1}`);
    database.close();
    const before = readFileSync(databasePath);

    expect(() => new SqliteDreamRepository(databasePath)).toThrowError(
      expect.objectContaining({
        name: 'PersistenceRecoveryError',
        recoveryCode: 'unsupported-version',
      }),
    );
    expect(readFileSync(databasePath)).toEqual(before);
  });

  it('rejects corrupt storage without deleting or replacing it', () => {
    const databasePath = temporaryDatabase();
    writeFileSync(databasePath, 'fictional-corrupt-sentinel');
    const before = readFileSync(databasePath);

    expect(() => new SqliteDreamRepository(databasePath)).toThrowError(PersistenceRecoveryError);
    expect(readFileSync(databasePath)).toEqual(before);
  });

  it('rolls back a failed migration', () => {
    const databasePath = temporaryDatabase();
    const database = new BetterSqlite3(databasePath);
    database.close();

    expect(
      () =>
        new SqliteDreamRepository(databasePath, {
          migrations: [
            {
              version: 1,
              sql: 'CREATE TABLE migration_probe (id INTEGER); INVALID SQL;',
            },
          ],
        }),
    ).toThrowError(
      expect.objectContaining({
        name: 'PersistenceRecoveryError',
        recoveryCode: 'migration-failed',
      }),
    );

    const inspected = new BetterSqlite3(databasePath);
    expect(inspected.pragma('user_version', { simple: true })).toBe(0);
    expect(
      inspected
        .prepare(
          "SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name = 'migration_probe'",
        )
        .get(),
    ).toEqual({ count: 0 });
    inspected.close();
  });

  it('reports a locked database without replacing it', () => {
    const databasePath = temporaryDatabase();
    const repository = new SqliteDreamRepository(databasePath);
    repository.save(dream('locked-preserved'));
    repository.close();

    const blocker = new BetterSqlite3(databasePath);
    blocker.pragma('journal_mode = DELETE');
    blocker.exec('BEGIN EXCLUSIVE');
    const before = readFileSync(databasePath);
    expect(() => new SqliteDreamRepository(databasePath)).toThrowError(
      expect.objectContaining({
        name: 'PersistenceRecoveryError',
        recoveryCode: 'locked',
        message: 'Local journal storage is locked',
      }),
    );
    blocker.exec('ROLLBACK');
    blocker.close();
    expect(readFileSync(databasePath)).toEqual(before);
  }, 10_000);

  it('propagates forced insert and update failures while preserving valid data', () => {
    const databasePath = temporaryDatabase();
    let repository = new SqliteDreamRepository(databasePath);
    repository.save(dream('preserved'));
    repository.close();

    const database = new BetterSqlite3(databasePath);
    database.exec(`
      CREATE TRIGGER reject_insert BEFORE INSERT ON dreams
      BEGIN SELECT RAISE(ABORT, 'fictional-insert-sentinel'); END;
      CREATE TRIGGER reject_update BEFORE UPDATE ON dreams
      BEGIN SELECT RAISE(ABORT, 'fictional-update-sentinel'); END;
    `);
    database.close();

    repository = new SqliteDreamRepository(databasePath);
    expect(() => repository.save(dream('blocked'))).toThrowError(
      expect.objectContaining({ code: 'write-failed', message: 'Local journal write failed' }),
    );
    expect(() => repository.save(dream('preserved', { title: 'Should roll back' }))).toThrowError(
      PersistenceError,
    );
    expect(repository.findById('preserved')?.title).toBe('Fictional dream preserved');
    expect(repository.findById('blocked')).toBeNull();
    repository.close();
  });

  it('turns malformed stored rows into a controlled content-free error', () => {
    const databasePath = temporaryDatabase();
    const repository = new SqliteDreamRepository(databasePath);
    repository.close();
    const database = new BetterSqlite3(databasePath);
    database
      .prepare(
        `
          INSERT INTO dreams
            (id, user_id, t, title, text, tags_json, privacy, vector_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        'invalid',
        'local-user',
        '2026-07-27T12:00:00.000Z',
        'Fictional invalid row',
        'fictional-invalid-row-sentinel',
        '[]',
        'private',
        '{not-json',
      );
    database.close();

    const reopened = new SqliteDreamRepository(databasePath);
    expect(() => reopened.list()).toThrowError(
      expect.objectContaining({
        code: 'invalid-data',
        message: 'Stored local journal data is invalid',
      }),
    );
    reopened.close();
  });

  it('reports closed-connection operations deterministically', () => {
    const repository = new SqliteDreamRepository(temporaryDatabase());
    repository.close();
    expect(() => repository.count()).toThrowError(
      expect.objectContaining({ code: 'closed', message: 'Local journal storage is closed' }),
    );
  });
});
