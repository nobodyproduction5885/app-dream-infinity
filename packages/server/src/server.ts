import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { v4 as uuid } from 'uuid';
import {
  Dream,
  DreamCreateSchema,
  DreamIdParamsSchema,
  DreamListSchema,
  DreamSchema,
  DreamSearchSchema,
  DreamSearchResponse,
  DreamSearchResponseSchema,
  DreamUpdateSchema,
  type DreamUpdateInput,
  ErrorResponse,
  ErrorSchema,
  FusionRequestSchema,
  HealthResponse,
  HealthSchema,
  SceneRecipe,
  SceneRecipeSchema,
} from '@infinity/shared';
import { createDreamModule, fuseDreams, type DreamApplication } from '@infinity/core';

import { registerCors } from './cors';
import { seedDreams } from './seed';
import { parseOrReply, parseResponse } from './validation';

type TrustProxyOption = FastifyServerOptions['trustProxy'];
type LoggerOption = FastifyServerOptions['logger'];

export interface ServerOptions {
  logger?: LoggerOption;
  seed?: boolean;
  trustProxy?: TrustProxyOption;
  dreams?: DreamApplication;
}

export function createServer({
  logger = false,
  seed = false,
  trustProxy,
  dreams,
}: ServerOptions = {}): FastifyInstance {
  const dreamApp = dreams ?? createDreamModule().application;
  const app = Fastify({ logger, trustProxy });

  registerCors(app);

  app.addHook('onSend', async (request, reply, payload) => {
    if (!request.url.startsWith('/health')) {
      reply.header('Cache-Control', 'no-store, max-age=0');
      reply.header('Pragma', 'no-cache');
    }

    return payload;
  });

  app.setErrorHandler((error, request, reply) => {
    request.log.error(
      {
        method: request.method,
        route: request.routeOptions.url ?? 'unmatched',
        statusCode: reply.statusCode,
        errorName: error instanceof Error ? error.name : 'UnknownError',
      },
      'Unhandled request error',
    );

    if (reply.sent) {
      return;
    }

    const status = reply.statusCode >= 400 ? reply.statusCode : 500;
    const payload: ErrorResponse =
      status >= 500
        ? { error: 'internal server error' }
        : { error: 'request failed' };

    reply.status(status).send(ErrorSchema.parse(payload));
  });

  app.setNotFoundHandler((request, reply) => {
    reply
      .status(404)
      .send(ErrorSchema.parse({ error: `No route for ${request.method} ${request.url}` }));
  });

  app.get('/health', async (): Promise<HealthResponse> => HealthSchema.parse({ ok: true }));

  app.get(
    '/dreams',
    async (): Promise<Dream[]> => parseResponse(DreamListSchema, dreamApp.listDreams()) as Dream[],
  );

  app.get('/dreams/:id', async (request, reply): Promise<Dream | ErrorResponse | void> => {
    const params = parseOrReply(DreamIdParamsSchema, request.params, reply);
    if (!params) {
      return;
    }

    const dream = dreamApp.findDream(params.id);
    if (!dream) {
      reply.status(404);
      return ErrorSchema.parse({ error: 'not found' });
    }

    return parseResponse(DreamSchema, dream) as Dream;
  });

  app.post('/dreams', async (request, reply): Promise<Dream | ErrorResponse | void> => {
    const body = parseOrReply(DreamCreateSchema, request.body, reply);
    if (!body) {
      return;
    }

    const stored = dreamApp.saveDream({
      id: uuid(),
      userId: 'local-user',
      t: new Date().toISOString(),
      title: body.title,
      text: body.text,
      tags: body.tags,
      privacy: 'private',
    });

    reply.status(201);
    return parseResponse(DreamSchema, stored) as Dream;
  });

  app.patch('/dreams/:id', async (request, reply): Promise<Dream | ErrorResponse | void> => {
    const params = parseOrReply(DreamIdParamsSchema, request.params, reply);
    if (!params) {
      return;
    }

    const body = parseOrReply(DreamUpdateSchema, request.body, reply);
    if (!body) {
      return;
    }

    const updated = dreamApp.updateDream(params.id, body as DreamUpdateInput);
    if (!updated) {
      reply.status(404);
      return ErrorSchema.parse({ error: 'not found' });
    }

    return parseResponse(DreamSchema, updated) as Dream;
  });

  app.delete('/dreams/:id', async (request, reply): Promise<void | ErrorResponse> => {
    const params = parseOrReply(DreamIdParamsSchema, request.params, reply);
    if (!params) {
      return;
    }

    const removed = dreamApp.removeDream(params.id);
    if (!removed) {
      reply.status(404);
      return ErrorSchema.parse({ error: 'not found' });
    }

    reply.status(204);
    return undefined;
  });

  app.post('/search', async (request, reply): Promise<DreamSearchResponse | void> => {
    const body = parseOrReply(DreamSearchSchema, request.body, reply);
    if (!body) {
      return;
    }

    const query = body.q ?? '';
    const limit = body.limit ?? 10;
    const results = dreamApp.searchDreams(query, limit);
    const meta = dreamApp.getLastSearchMeta();

    return parseResponse(DreamSearchResponseSchema, {
      query: meta?.query ?? query.trim(),
      results,
      meta: {
        count: results.length,
        limit: meta?.limit ?? limit,
        cacheHit: Boolean(meta?.cachedVector),
        empty: meta?.empty ?? results.length === 0,
      },
    });
  });

  app.post('/fuse', async (request, reply): Promise<SceneRecipe | ErrorResponse | void> => {
    const body = parseOrReply(FusionRequestSchema, request.body, reply);
    if (!body) {
      return;
    }

    const selectedDreams = body.ids
      .map((id: string) => dreamApp.findDream(id))
      .filter((value): value is Dream => value !== null);

    if (selectedDreams.length === 0) {
      reply.status(400);
      return ErrorSchema.parse({ error: 'no valid dream ids' });
    }

    return parseResponse(SceneRecipeSchema, fuseDreams(selectedDreams));
  });

  if (seed) {
    try {
      seedDreams(dreamApp);
    } catch {
      app.log.error('Failed to seed fictional dream dataset');
    }
  }

  return app;
}

export function createSeededServer(): FastifyInstance {
  return createServer({ seed: true });
}

export function createUnseededServer(): FastifyInstance {
  return createServer({ seed: false });
}
