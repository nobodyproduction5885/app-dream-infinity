import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { createDreamModule, SqliteDreamRepository } from '@infinity/core';

import { createServer } from './server';
import { loadConfig, type AppConfig } from './config';
import { resolveDatabasePath } from './database-path';

export { createServer } from './server';
export { loadConfig } from './config';
export { resolveDatabasePath } from './database-path';
export type { AppConfig } from './config';

/**
 * Registers signal handlers that close the HTTP server gracefully and exit the process with an
 * appropriate status code. Centralised here to keep the CLI entry point tidy.
 *
 * @param app - Fastify instance whose lifecycle should be managed.
 */
function setupGracefulShutdown(app: FastifyInstance): void {
  let closing = false;

  const close = async (reason: string, error?: unknown): Promise<void> => {
    if (closing) {
      return;
    }

    closing = true;

    if (error) {
      app.log.error(
        { errorName: error instanceof Error ? error.name : 'UnknownError', reason },
        'Shutting down due to fatal error',
      );
    } else {
      app.log.info({ reason }, 'Received shutdown signal');
    }

    try {
      await app.close();
      app.log.info('HTTP server closed');
    } catch (closeError) {
      app.log.error({ err: closeError }, 'Error while closing HTTP server');
    } finally {
      process.exit(error ? 1 : 0);
    }
  };

  const signals: NodeJS.Signals[] = ['SIGINT', 'SIGTERM'];

  for (const signal of signals) {
    process.once(signal, () => {
      void close(signal);
    });
  }

  process.once('uncaughtException', (error) => {
    void close('uncaughtException', error);
  });

  process.once('unhandledRejection', (error) => {
    void close('unhandledRejection', error);
  });
}

/**
 * Emits the listening address via the configured logger or stdout so operators know where the server
 * is running.
 *
 * @param app - Fastify instance used to access the logger.
 * @param config - Resolved runtime configuration used to construct the address string.
 */
function logServerAddress(app: FastifyInstance, config: AppConfig): void {
  const address = `http://${config.host}:${config.port}`;

  if (app.log?.info) {
    app.log.info({ address }, 'Server listening');
  } else {
    // eslint-disable-next-line no-console
    console.log(`[server] ${address}`);
  }
}

/**
 * Bootstraps and listens on a Fastify server using the supplied configuration. Errors during the
 * listen phase close the instance and bubble up to the caller so CI/test environments can fail fast.
 *
 * @param config - Runtime configuration; defaults to values loaded from environment variables.
 * @returns The live Fastify instance.
 */
export async function startServer(config: AppConfig = loadConfig()): Promise<FastifyInstance> {
  const databasePath = resolveDatabasePath({
    env: config.databasePath === undefined ? process.env : { DREAM_DB_PATH: config.databasePath },
  });
  const repository = new SqliteDreamRepository(databasePath);
  const dreamModule = createDreamModule({ repository });
  const app = createServer({
    logger: config.logger,
    seed: config.seed,
    trustProxy: config.trustProxy,
    dreams: dreamModule.application,
  });
  app.addHook('onClose', async () => {
    repository.close();
  });

  try {
    await app.listen({ port: config.port, host: config.host });
  } catch (error) {
    app.log.error(
      { errorName: error instanceof Error ? error.name : 'UnknownError' },
      'Failed to start server',
    );
    await app.close();
    throw error;
  }

  logServerAddress(app, config);

  return app;
}

export function isEntrypoint(moduleUrl: string, entrypoint = process.argv[1]): boolean {
  if (!entrypoint) {
    return false;
  }

  return pathToFileURL(path.resolve(entrypoint)).href === moduleUrl;
}

if (isEntrypoint(import.meta.url)) {
  void startServer()
    .then((app) => {
      setupGracefulShutdown(app);
    })
    .catch((error) => {
      // eslint-disable-next-line no-console
      console.error(
        '[server] failed to start',
        error instanceof Error ? `${error.name}: ${error.message}` : 'UnknownError',
      );
      process.exit(1);
    });
}
