import { existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import BetterSqlite3 from 'better-sqlite3';
import { DreamSchema, type ArchetypeVector, type Dream, type UUID } from '@infinity/shared';

import { normalizeDream } from '../../domain/entities/dream';
import type { DreamRepository } from '../../domain/ports/dream-repository';
import {
  assertSqliteIntegrity,
  isSqliteLockError,
  migrateSqliteDatabase,
  SQLITE_MIGRATIONS,
  type SqliteMigration,
} from './migrations';
import { PersistenceError, PersistenceRecoveryError } from './persistence-errors';

const BUSY_TIMEOUT_MS = 5_000;

interface DreamRow {
  id: string;
  user_id: string;
  t: string;
  title: string;
  text: string;
  tags_json: string | null;
  privacy: string;
  vector_json: string;
}

export interface SqliteDreamRepositoryOptions {
  migrations?: readonly SqliteMigration[];
}

function cloneDream(dream: Dream): Dream {
  return {
    ...dream,
    tags: dream.tags ? [...dream.tags] : undefined,
    vector: { ...dream.vector },
  };
}

function serializeVector(vector: ArchetypeVector): string {
  const ordered = Object.fromEntries(
    Object.entries(vector).sort(([left], [right]) => left.localeCompare(right)),
  );
  return JSON.stringify(ordered);
}

function decodeRow(row: DreamRow): Dream {
  try {
    const tags = row.tags_json === null ? undefined : JSON.parse(row.tags_json);
    const vector = JSON.parse(row.vector_json);
    const normalized = normalizeDream({
      id: row.id,
      userId: row.user_id,
      t: row.t,
      title: row.title,
      text: row.text,
      tags,
      privacy: row.privacy,
      vector,
    } as Dream);
    return DreamSchema.parse(normalized) as Dream;
  } catch {
    throw new PersistenceError('invalid-data', 'Stored local journal data is invalid');
  }
}

function prepareDatabasePath(databasePath: string): { absolutePath: string; existed: boolean } {
  if (!path.isAbsolute(databasePath)) {
    throw new PersistenceRecoveryError(
      'path-invalid',
      'Local journal storage path must be absolute',
    );
  }

  try {
    if (existsSync(databasePath) && statSync(databasePath).isDirectory()) {
      throw new Error('target is a directory');
    }
    mkdirSync(path.dirname(databasePath), { recursive: true });
    return { absolutePath: databasePath, existed: existsSync(databasePath) };
  } catch {
    throw new PersistenceRecoveryError(
      'path-invalid',
      'Local journal storage path could not be prepared safely',
    );
  }
}

function openDatabase(
  databasePath: string,
  migrations: readonly SqliteMigration[],
): BetterSqlite3.Database {
  const { absolutePath, existed } = prepareDatabasePath(databasePath);
  let database: BetterSqlite3.Database | undefined;

  try {
    database = new BetterSqlite3(absolutePath, { fileMustExist: existed });
    database.pragma('foreign_keys = ON');
    database.pragma(`busy_timeout = ${BUSY_TIMEOUT_MS}`);

    if (existed) {
      assertSqliteIntegrity(database);
    }

    migrateSqliteDatabase(database, migrations);
    database.pragma('journal_mode = WAL');
    database.pragma('synchronous = NORMAL');
    assertSqliteIntegrity(database);
    return database;
  } catch (error) {
    if (database?.open) {
      database.close();
    }
    if (error instanceof PersistenceError) {
      throw error;
    }
    if (isSqliteLockError(error)) {
      throw new PersistenceRecoveryError('locked', 'Local journal storage is locked');
    }
    throw new PersistenceRecoveryError(
      'corrupt',
      'Local journal storage could not be opened safely',
    );
  }
}

/**
 * Synchronous SQLite implementation preserving the existing repository contract and insertion order.
 */
export class SqliteDreamRepository implements DreamRepository {
  readonly #database: BetterSqlite3.Database;

  constructor(databasePath: string, options: SqliteDreamRepositoryOptions = {}) {
    this.#database = openDatabase(databasePath, options.migrations ?? SQLITE_MIGRATIONS);
  }

  save(dream: Dream): Dream {
    this.#assertOpen();
    let normalized: Dream;
    try {
      normalized = DreamSchema.parse(normalizeDream(dream)) as Dream;
    } catch {
      throw new PersistenceError('invalid-data', 'Local journal data is invalid');
    }

    try {
      this.#database
        .prepare(
          `
            INSERT INTO dreams (id, user_id, t, title, text, tags_json, privacy, vector_json)
            VALUES (@id, @userId, @t, @title, @text, @tagsJson, @privacy, @vectorJson)
            ON CONFLICT(id) DO UPDATE SET
              user_id = excluded.user_id,
              t = excluded.t,
              title = excluded.title,
              text = excluded.text,
              tags_json = excluded.tags_json,
              privacy = excluded.privacy,
              vector_json = excluded.vector_json
          `,
        )
        .run({
          id: normalized.id,
          userId: normalized.userId,
          t: normalized.t,
          title: normalized.title,
          text: normalized.text,
          tagsJson: normalized.tags ? JSON.stringify(normalized.tags) : null,
          privacy: normalized.privacy,
          vectorJson: serializeVector(normalized.vector),
        });
      return cloneDream(normalized);
    } catch {
      throw new PersistenceError('write-failed', 'Local journal write failed');
    }
  }

  list(): Dream[] {
    this.#assertOpen();
    try {
      const rows = this.#database
        .prepare(
          `
            SELECT id, user_id, t, title, text, tags_json, privacy, vector_json
            FROM dreams
            ORDER BY sequence ASC
          `,
        )
        .all() as DreamRow[];
      return rows.map(decodeRow).map(cloneDream);
    } catch (error) {
      if (error instanceof PersistenceError) {
        throw error;
      }
      throw new PersistenceError('read-failed', 'Local journal read failed');
    }
  }

  findById(id: UUID): Dream | null {
    this.#assertOpen();
    try {
      const row = this.#database
        .prepare(
          `
            SELECT id, user_id, t, title, text, tags_json, privacy, vector_json
            FROM dreams
            WHERE id = ?
          `,
        )
        .get(id) as DreamRow | undefined;
      return row ? cloneDream(decodeRow(row)) : null;
    } catch (error) {
      if (error instanceof PersistenceError) {
        throw error;
      }
      throw new PersistenceError('read-failed', 'Local journal read failed');
    }
  }

  delete(id: UUID): boolean {
    this.#assertOpen();
    try {
      return this.#database.prepare('DELETE FROM dreams WHERE id = ?').run(id).changes === 1;
    } catch {
      throw new PersistenceError('write-failed', 'Local journal delete failed');
    }
  }

  clear(): void {
    this.#assertOpen();
    try {
      this.#database.transaction(() => {
        this.#database.prepare('DELETE FROM dreams').run();
      })();
    } catch {
      throw new PersistenceError('write-failed', 'Local journal clear failed');
    }
  }

  count(): number {
    this.#assertOpen();
    try {
      const row = this.#database.prepare('SELECT COUNT(*) AS count FROM dreams').get() as {
        count: number;
      };
      return row.count;
    } catch {
      throw new PersistenceError('read-failed', 'Local journal count failed');
    }
  }

  close(): void {
    if (this.#database.open) {
      this.#database.close();
    }
  }

  #assertOpen(): void {
    if (!this.#database.open) {
      throw new PersistenceError('closed', 'Local journal storage is closed');
    }
  }
}
