export type PersistenceErrorCode =
  | 'closed'
  | 'invalid-data'
  | 'open-failed'
  | 'read-failed'
  | 'write-failed';

export type PersistenceRecoveryCode =
  | 'corrupt'
  | 'locked'
  | 'migration-failed'
  | 'path-invalid'
  | 'unsupported-version';

/**
 * Stable, content-free persistence failure exposed to application and transport boundaries.
 */
export class PersistenceError extends Error {
  readonly code: PersistenceErrorCode;

  constructor(code: PersistenceErrorCode, message: string) {
    super(message);
    this.name = 'PersistenceError';
    this.code = code;
  }
}

/**
 * Storage state that requires explicit operator recovery rather than automatic replacement.
 */
export class PersistenceRecoveryError extends PersistenceError {
  readonly recoveryCode: PersistenceRecoveryCode;

  constructor(recoveryCode: PersistenceRecoveryCode, message: string) {
    super('open-failed', message);
    this.name = 'PersistenceRecoveryError';
    this.recoveryCode = recoveryCode;
  }
}
