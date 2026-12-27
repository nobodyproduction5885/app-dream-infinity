import type BetterSqlite3 from 'better-sqlite3';

import { PersistenceRecoveryError } from './persistence-errors';

export interface SqliteMigration {
  readonly version: number;
  readonly sql: string;
}

export const SQLITE_SCHEMA_VERSION = 1;

export const SQLITE_MIGRATIONS: readonly SqliteMigration[] = Object.freeze([
  Object.freeze({
    version: 1,
    sql: `
      CREATE TABLE dreams (
        sequence INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL,
        t TEXT NOT NULL,
        title TEXT NOT NULL,
        text TEXT NOT NULL,
        tags_json TEXT NULL,
        privacy TEXT NOT NULL,
        vector_json TEXT NOT NULL
      );
    `,
  }),
]);

interface IntegrityRow {
  quick_check: string;
}

export function isSqliteLockError(error: unknown): boolean {
  return (
    error instanceof Error &&
    'code' in error &&
    (error.code === 'SQLITE_BUSY' || error.code === 'SQLITE_LOCKED')
  );
}

function assertMigrationOrder(migrations: readonly SqliteMigration[]): void {
  migrations.forEach((migration, index) => {
    if (migration.version !== index + 1) {
      throw new PersistenceRecoveryError(
        'migration-failed',
        'Local journal migration definitions are invalid',
      );
    }
  });
}

export function assertSqliteIntegrity(database: BetterSqlite3.Database): void {
  try {
    const rows = database.pragma('quick_check') as IntegrityRow[];
    if (rows.length !== 1 || rows[0]?.quick_check !== 'ok') {
      throw new Error('integrity check failed');
    }
  } catch (error) {
    if (isSqliteLockError(error)) {
      throw new PersistenceRecoveryError('locked', 'Local journal storage is locked');
    }
    throw new PersistenceRecoveryError(
      'corrupt',
      'Local journal storage failed its integrity check',
    );
  }
}

export function migrateSqliteDatabase(
  database: BetterSqlite3.Database,
  migrations: readonly SqliteMigration[] = SQLITE_MIGRATIONS,
): void {
  assertMigrationOrder(migrations);

  const supportedVersion = migrations.length;
  const currentVersion = database.pragma('user_version', { simple: true }) as number;
  if (currentVersion > supportedVersion) {
    throw new PersistenceRecoveryError(
      'unsupported-version',
      'Local journal storage was created by a newer unsupported version',
    );
  }

  for (const migration of migrations) {
    if (migration.version <= currentVersion) {
      continue;
    }

    try {
      database.transaction(() => {
        database.exec(migration.sql);
        database.pragma(`user_version = ${migration.version}`);
      })();
    } catch {
      throw new PersistenceRecoveryError(
        'migration-failed',
        'Local journal storage could not be migrated safely',
      );
    }
  }
}
