import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PersistenceRecoveryError } from '@infinity/core';
import { resolveDatabasePath } from '@infinity/server';

const temporaryRoots: string[] = [];

function temporaryRoot(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), 'dream-infinity-path-test-'));
  temporaryRoots.push(root);
  return root;
}

afterEach(() => {
  for (const root of temporaryRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe('database path resolution', () => {
  it('uses an explicit absolute path and creates its parent', () => {
    const root = temporaryRoot();
    const databasePath = path.join(root, 'missing', 'journal.sqlite');
    expect(resolveDatabasePath({ env: { DREAM_DB_PATH: databasePath }, cwd: root })).toBe(
      databasePath,
    );
    expect(existsSync(path.dirname(databasePath))).toBe(true);
  });

  it('resolves an explicit relative path against the injected working directory', () => {
    const root = temporaryRoot();
    expect(
      resolveDatabasePath({
        env: { DREAM_DB_PATH: 'state/journal.sqlite' },
        cwd: root,
      }),
    ).toBe(path.join(root, 'state', 'journal.sqlite'));
  });

  it('uses the Windows LOCALAPPDATA default', () => {
    const root = temporaryRoot();
    expect(
      resolveDatabasePath({
        env: { LOCALAPPDATA: root },
        platform: 'win32',
        homeDirectory: 'C:\\ignored-home',
      }),
    ).toBe(path.join(root, 'DreamInfinity', 'dream-infinity.sqlite'));
  });

  it('uses the macOS application-support default', () => {
    const root = temporaryRoot();
    expect(
      resolveDatabasePath({
        env: {},
        platform: 'darwin',
        homeDirectory: root,
      }),
    ).toBe(
      path.join(root, 'Library', 'Application Support', 'DreamInfinity', 'dream-infinity.sqlite'),
    );
  });

  it('uses XDG_DATA_HOME and the Linux home fallback', () => {
    const root = temporaryRoot();
    const xdg = path.join(root, 'xdg');
    expect(
      resolveDatabasePath({
        env: { XDG_DATA_HOME: xdg },
        platform: 'linux',
        homeDirectory: root,
      }),
    ).toBe(path.join(xdg, 'dream-infinity', 'dream-infinity.sqlite'));
    expect(
      resolveDatabasePath({
        env: {},
        platform: 'linux',
        homeDirectory: root,
      }),
    ).toBe(path.join(root, '.local', 'share', 'dream-infinity', 'dream-infinity.sqlite'));
  });

  it('rejects a directory supplied as the database file', () => {
    const root = temporaryRoot();
    expect(() => resolveDatabasePath({ env: { DREAM_DB_PATH: root } })).toThrowError(
      expect.objectContaining({
        name: 'PersistenceRecoveryError',
        recoveryCode: 'path-invalid',
      }),
    );
  });

  it('sanitizes parent-creation failures', () => {
    const sensitivePath = path.join(temporaryRoot(), 'fictional-sensitive', 'journal.sqlite');
    const mkdir = vi.fn(() => {
      throw new Error(`permission denied: ${sensitivePath}`);
    });

    let failure: unknown;
    try {
      resolveDatabasePath({
        env: { DREAM_DB_PATH: sensitivePath },
        mkdir: mkdir as never,
      });
    } catch (error) {
      failure = error;
    }

    expect(failure).toBeInstanceOf(PersistenceRecoveryError);
    expect((failure as Error).message).toBe(
      'Local journal storage path could not be prepared safely',
    );
    expect((failure as Error).message).not.toContain(sensitivePath);
  });
});
