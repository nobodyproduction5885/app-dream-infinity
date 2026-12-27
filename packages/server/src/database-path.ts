import { existsSync, mkdirSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PersistenceRecoveryError } from '@infinity/core';

export interface DatabasePathOptions {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  homeDirectory?: string;
  cwd?: string;
  exists?: typeof existsSync;
  mkdir?: typeof mkdirSync;
  stat?: typeof statSync;
}

function defaultDatabasePath(
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform,
  homeDirectory: string,
): string {
  if (platform === 'win32') {
    const localAppData = env.LOCALAPPDATA?.trim();
    if (!localAppData) {
      throw new PersistenceRecoveryError(
        'path-invalid',
        'Local journal storage location is unavailable',
      );
    }
    return path.join(localAppData, 'DreamInfinity', 'dream-infinity.sqlite');
  }

  if (platform === 'darwin') {
    return path.join(
      homeDirectory,
      'Library',
      'Application Support',
      'DreamInfinity',
      'dream-infinity.sqlite',
    );
  }

  const dataHome = env.XDG_DATA_HOME?.trim() || path.join(homeDirectory, '.local', 'share');
  return path.join(dataHome, 'dream-infinity', 'dream-infinity.sqlite');
}

/**
 * Resolves and prepares the local SQLite file location without exposing it in failure messages.
 */
export function resolveDatabasePath(options: DatabasePathOptions = {}): string {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const homeDirectory = options.homeDirectory ?? os.homedir();
  const cwd = options.cwd ?? process.cwd();
  const fileExists = options.exists ?? existsSync;
  const makeDirectory = options.mkdir ?? mkdirSync;
  const getStats = options.stat ?? statSync;

  try {
    const explicit = env.DREAM_DB_PATH;
    if (explicit !== undefined && explicit.trim().length === 0) {
      throw new Error('empty override');
    }

    const candidate =
      explicit === undefined
        ? defaultDatabasePath(env, platform, homeDirectory)
        : path.resolve(cwd, explicit.trim());
    const absolutePath = path.resolve(candidate);

    if (fileExists(absolutePath) && getStats(absolutePath).isDirectory()) {
      throw new Error('target is a directory');
    }

    makeDirectory(path.dirname(absolutePath), { recursive: true });
    return absolutePath;
  } catch (error) {
    if (error instanceof PersistenceRecoveryError) {
      throw error;
    }
    throw new PersistenceRecoveryError(
      'path-invalid',
      'Local journal storage path could not be prepared safely',
    );
  }
}
