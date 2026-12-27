import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

const ALLOWED_METHODS = ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'];
const ALLOWED_HEADERS = ['content-type'];
const LOCAL_UI_ORIGINS = new Set([
  'http://localhost:3400',
  'http://127.0.0.1:3400',
  'http://[::1]:3400',
]);

/**
 * Applies a narrow CORS policy for the local UI. Requests without an Origin header are treated as
 * same-origin or non-browser requests. Unknown browser origins receive no allow-origin header and
 * are therefore blocked by the browser.
 */
function applyCorsHeaders(request: FastifyRequest, reply: FastifyReply): void {
  const origin = typeof request.headers.origin === 'string' ? request.headers.origin : undefined;

  if (origin && LOCAL_UI_ORIGINS.has(origin)) {
    reply.header('Access-Control-Allow-Origin', origin);
    reply.header('Vary', 'Origin');
  }

  reply.header('Access-Control-Allow-Methods', ALLOWED_METHODS.join(', '));
  reply.header('Access-Control-Allow-Headers', ALLOWED_HEADERS.join(', '));
}

/**
 * Registers local-only CORS headers and handles browser preflight requests.
 */
export function registerCors(instance: FastifyInstance): void {
  instance.addHook('onRequest', (request, reply, done) => {
    applyCorsHeaders(request, reply);

    if (request.method === 'OPTIONS') {
      reply.status(204).send();
      return;
    }

    done();
  });

  instance.options('*', async (request, reply) => {
    applyCorsHeaders(request, reply);
    reply.status(204);
    return reply.send();
  });
}
