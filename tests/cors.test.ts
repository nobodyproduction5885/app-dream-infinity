import { afterEach, describe, expect, it } from 'vitest';
import { createServer } from '@infinity/server';

const apps: ReturnType<typeof createServer>[] = [];

async function buildServer() {
  const app = createServer({ seed: false, logger: false });
  await app.ready();
  apps.push(app);
  return app;
}

afterEach(async () => {
  await Promise.all(apps.map((app) => app.close()));
  apps.length = 0;
});

describe('local CORS policy', () => {
  it('allows the configured local UI origin', async () => {
    const app = await buildServer();
    const response = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { origin: 'http://localhost:3400' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:3400');
    expect(response.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('does not authorize an unknown browser origin', async () => {
    const app = await buildServer();
    const response = await app.inject({
      method: 'GET',
      url: '/dreams',
      headers: { origin: 'https://example.com' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('supports local CRUD preflight without reflecting arbitrary headers', async () => {
    const app = await buildServer();
    const response = await app.inject({
      method: 'OPTIONS',
      url: '/dreams/dream-1',
      headers: {
        origin: 'http://127.0.0.1:3400',
        'access-control-request-method': 'PATCH',
        'access-control-request-headers': 'content-type, x-untrusted-header',
      },
    });

    expect(response.statusCode).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe('http://127.0.0.1:3400');
    expect(response.headers['access-control-allow-methods']).toContain('PATCH');
    expect(response.headers['access-control-allow-methods']).toContain('DELETE');
    expect(response.headers['access-control-allow-headers']).toBe('content-type');
  });
});
