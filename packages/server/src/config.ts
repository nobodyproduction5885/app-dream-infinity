import { z } from 'zod';

const DEFAULT_PORT = 9191;
const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_SEED = false;

const BOOLEAN_TRUE = new Set(['true', '1', 'yes', 'on']);
const BOOLEAN_FALSE = new Set(['false', '0', 'no', 'off']);
const PINO_LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

interface EnvValue {
  key: string;
  value: string;
}

const AppConfigSchema = z.object({
  port: z.number().int().min(1).max(65_535),
  host: z.string().trim().min(1),
  databasePath: z.string().trim().min(1).optional(),
  seed: z.boolean(),
  logger: z.union([z.boolean(), z.object({ level: z.enum(PINO_LOG_LEVELS) })]),
  trustProxy: z
    .union([z.boolean(), z.string().trim().min(1), z.array(z.string().trim().min(1))])
    .optional(),
});

const ENV_KEYS = {
  port: ['SERVER_PORT', 'PORT'],
  host: ['SERVER_HOST', 'HOST'],
  databasePath: ['DREAM_DB_PATH'],
  logger: ['SERVER_LOGGER', 'ENABLE_LOGGER'],
  logLevel: ['SERVER_LOG_LEVEL', 'LOG_LEVEL'],
  seed: ['SERVER_SEED', 'ENABLE_SEED'],
  disableSeed: ['SERVER_DISABLE_SEED', 'DISABLE_SEED'],
  trustProxy: ['SERVER_TRUST_PROXY', 'TRUST_PROXY'],
} as const satisfies Record<string, readonly string[]>;

export type AppConfig = z.infer<typeof AppConfigSchema>;

function pickEnvValue(env: NodeJS.ProcessEnv, keys: readonly string[]): EnvValue | undefined {
  for (const key of keys) {
    const value = env[key];
    if (value !== undefined) {
      return { key, value };
    }
  }

  return undefined;
}

function normalizeValue(value: string): string {
  return value.trim();
}

function parseBoolean(entry: EnvValue): boolean {
  const normalized = normalizeValue(entry.value).toLowerCase();

  if (BOOLEAN_TRUE.has(normalized)) {
    return true;
  }
  if (BOOLEAN_FALSE.has(normalized)) {
    return false;
  }

  throw new Error(
    `[config] ${entry.key} must be a boolean value (true, false, yes, no, on, off, 1, 0)`,
  );
}

function resolveBoolean(entry: EnvValue | undefined, fallback: boolean): boolean {
  return entry ? parseBoolean(entry) : fallback;
}

function parsePort(entry: EnvValue): number {
  const trimmed = normalizeValue(entry.value);
  const numeric = Number(trimmed);

  if (trimmed === '' || !Number.isInteger(numeric) || numeric < 1 || numeric > 65_535) {
    throw new Error(`[config] ${entry.key} must be an integer between 1 and 65535`);
  }

  return numeric;
}

function parseLogLevel(entry: EnvValue): (typeof PINO_LOG_LEVELS)[number] {
  const trimmed = normalizeValue(entry.value).toLowerCase();

  if (!PINO_LOG_LEVELS.includes(trimmed as (typeof PINO_LOG_LEVELS)[number])) {
    throw new Error(`[config] ${entry.key} must be one of: ${PINO_LOG_LEVELS.join(', ')}`);
  }

  return trimmed as (typeof PINO_LOG_LEVELS)[number];
}

function parseTrustProxy(entry: EnvValue | undefined): AppConfig['trustProxy'] {
  if (!entry) {
    return undefined;
  }

  const trimmed = normalizeValue(entry.value);
  if (trimmed === '') {
    throw new Error(`[config] ${entry.key} must not be empty`);
  }

  const normalized = trimmed.toLowerCase();
  if (BOOLEAN_TRUE.has(normalized)) {
    return true;
  }
  if (BOOLEAN_FALSE.has(normalized)) {
    return false;
  }

  const entries = trimmed
    .split(',')
    .map((value) => value.trim())
    .filter((value) => value.length > 0);

  return entries.length > 1 ? entries : (entries[0] ?? trimmed);
}

function buildLogger(
  loggerValue: EnvValue | undefined,
  levelValue: EnvValue | undefined,
): AppConfig['logger'] {
  const level = levelValue ? parseLogLevel(levelValue) : undefined;
  const enabled = resolveBoolean(loggerValue, Boolean(level));

  if (!enabled) {
    if (levelValue) {
      throw new Error(
        `[config] ${levelValue.key} requires logging to be enabled via ${loggerValue?.key ?? 'SERVER_LOGGER'}`,
      );
    }
    return false;
  }

  return level ? { level } : true;
}

function buildSeed(enableValue: EnvValue | undefined, disableValue: EnvValue | undefined): boolean {
  const enabled = resolveBoolean(enableValue, DEFAULT_SEED);
  const disabled = resolveBoolean(disableValue, false);
  return disabled ? false : enabled;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const portValue = pickEnvValue(env, ENV_KEYS.port);
  const hostValue = pickEnvValue(env, ENV_KEYS.host);
  const databasePathValue = pickEnvValue(env, ENV_KEYS.databasePath);
  const loggerValue = pickEnvValue(env, ENV_KEYS.logger);
  const logLevelValue = pickEnvValue(env, ENV_KEYS.logLevel);
  const seedValue = pickEnvValue(env, ENV_KEYS.seed);
  const disableSeedValue = pickEnvValue(env, ENV_KEYS.disableSeed);
  const trustProxyValue = pickEnvValue(env, ENV_KEYS.trustProxy);

  const config = AppConfigSchema.parse({
    port: portValue ? parsePort(portValue) : DEFAULT_PORT,
    host: normalizeValue(hostValue?.value ?? DEFAULT_HOST) || DEFAULT_HOST,
    databasePath: databasePathValue ? normalizeValue(databasePathValue.value) : undefined,
    logger: buildLogger(loggerValue, logLevelValue),
    seed: buildSeed(seedValue, disableSeedValue),
    trustProxy: parseTrustProxy(trustProxyValue),
  });

  return Object.freeze(config);
}
