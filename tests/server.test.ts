/**
 * End-to-end coverage for the Fastify application using the injection API.
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createServer, isEntrypoint } from '@infinity/server';
import { createDreamModule, type DreamApplication } from '@infinity/core';
import type { Dream, DreamSearchResponse } from '@infinity/shared';

type TestServer = ReturnType<typeof createServer>;

let baseDream: Dream;

describe('server entrypoint', () => {
  it('recognizes a resolved filesystem entrypoint URL', () => {
    const entrypoint = path.resolve('packages/server/src/index.ts');

    expect(isEntrypoint(pathToFileURL(entrypoint).href, entrypoint)).toBe(true);
  });
});

describe('server routes', () => {
  const apps: TestServer[] = [];
  let dreams: DreamApplication;

  beforeEach(() => {
    dreams = createDreamModule().application;
    baseDream = {
      id: 'dream-1',
      userId: 'local-user',
      t: new Date('2024-02-02T00:00:00Z').toISOString(),
      title: 'Ocean flight',
      text: 'I flew over a shimmering ocean portal.',
      vector: dreams.vectorize('flew over a shimmering ocean portal'),
      privacy: 'private',
      tags: ['ocean', 'flight'],
    };
  });

  afterEach(async () => {
    await Promise.all(apps.map((app) => app.close()));
    apps.length = 0;
    dreams.clearDreams();
  });

  async function buildServer(options: { seed?: boolean } = {}): Promise<TestServer> {
    const app = createServer({ seed: options.seed, logger: false, dreams });
    await app.ready();
    apps.push(app);
    return app;
  }

  it('starts without fictional seed data by default', async () => {
    const app = await buildServer();
    const response = await app.inject({ method: 'GET', url: '/dreams' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([]);
  });

  it('keeps health responses cache-neutral', async () => {
    const app = await buildServer();
    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBeUndefined();
  });

  it('marks journal responses as non-cacheable', async () => {
    const app = await buildServer();
    const response = await app.inject({ method: 'GET', url: '/dreams' });

    expect(response.headers['cache-control']).toBe('no-store, max-age=0');
    expect(response.headers.pragma).toBe('no-cache');
  });

  it('does not expose the removed metrics endpoint', async () => {
    const app = await buildServer();
    const response = await app.inject({ method: 'GET', url: '/metrics' });

    expect(response.statusCode).toBe(404);
    expect(response.headers['cache-control']).toBe('no-store, max-age=0');
  });

  it('rejects invalid dream creation payloads', async () => {
    const app = await buildServer();
    const response = await app.inject({
      method: 'POST',
      url: '/dreams',
      payload: { title: '', text: '' },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: expect.any(String) });
  });

  it('creates sanitized entries with the private local identity', async () => {
    const app = await buildServer();
    const response = await app.inject({
      method: 'POST',
      url: '/dreams',
      payload: {
        title: '  Shimmering Portal  ',
        text: '  A portal opened over the water.  ',
        tags: ['  gateway  '],
      },
    });

    expect(response.statusCode).toBe(201);
    expect(response.headers['cache-control']).toBe('no-store, max-age=0');

    const created = response.json() as Dream;
    expect(created).toMatchObject({
      userId: 'local-user',
      title: 'Shimmering Portal',
      text: 'A portal opened over the water.',
      tags: ['gateway'],
      privacy: 'private',
    });

    const fetched = await app.inject({ method: 'GET', url: `/dreams/${created.id}` });
    expect(fetched.statusCode).toBe(200);
    expect((fetched.json() as Dream).id).toBe(created.id);
  });

  it('rejects caller-controlled identity, privacy, and vector fields', async () => {
    dreams.saveDream(baseDream);
    const app = await buildServer();

    const createResponse = await app.inject({
      method: 'POST',
      url: '/dreams',
      payload: {
        title: 'Attempted override',
        text: 'Caller tries to control server-owned fields.',
        userId: 'remote-caller',
        privacy: 'public',
      },
    });
    expect(createResponse.statusCode).toBe(400);

    const updateResponse = await app.inject({
      method: 'PATCH',
      url: `/dreams/${baseDream.id}`,
      payload: {
        title: 'Attempted override',
        privacy: 'shared',
        vector: { Flight: 999 },
      },
    });
    expect(updateResponse.statusCode).toBe(400);
  });

  it('normalizes an edited historical entry back to private', async () => {
    dreams.saveDream({ ...baseDream, privacy: 'public' });
    const app = await buildServer();

    const response = await app.inject({
      method: 'PATCH',
      url: `/dreams/${baseDream.id}`,
      payload: { title: 'Ocean flight revised' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      title: 'Ocean flight revised',
      privacy: 'private',
    });
  });

  it('regenerates derived vectors when narrative text changes', async () => {
    dreams.saveDream(baseDream);
    const previousVector = baseDream.vector;
    const app = await buildServer();

    const response = await app.inject({
      method: 'PATCH',
      url: `/dreams/${baseDream.id}`,
      payload: { text: 'I walked through a forest beside a fire.' },
    });

    expect(response.statusCode).toBe(200);
    const updated = response.json() as Dream;
    expect(updated.vector).not.toEqual(previousVector);
    expect(updated.vector.Forest).toBeGreaterThan(previousVector.Forest);
  });

  it('rejects empty updates and missing records', async () => {
    dreams.saveDream(baseDream);
    const app = await buildServer();

    const empty = await app.inject({
      method: 'PATCH',
      url: `/dreams/${baseDream.id}`,
      payload: {},
    });
    expect(empty.statusCode).toBe(400);

    const missing = await app.inject({
      method: 'PATCH',
      url: '/dreams/missing',
      payload: { title: 'Missing dream' },
    });
    expect(missing.statusCode).toBe(404);
  });

  it('deletes entries and reports unknown identifiers', async () => {
    dreams.saveDream(baseDream);
    const app = await buildServer();

    const removed = await app.inject({ method: 'DELETE', url: `/dreams/${baseDream.id}` });
    expect(removed.statusCode).toBe(204);
    expect(removed.headers['cache-control']).toBe('no-store, max-age=0');

    const fetched = await app.inject({ method: 'GET', url: `/dreams/${baseDream.id}` });
    expect(fetched.statusCode).toBe(404);

    const missing = await app.inject({ method: 'DELETE', url: '/dreams/missing' });
    expect(missing.statusCode).toBe(404);
  });

  it('rejects malformed identifiers before storage lookup', async () => {
    const app = await buildServer();
    const response = await app.inject({ method: 'GET', url: '/dreams/%20%20' });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({ error: expect.stringContaining('id') });
  });

  it('searches stored dreams with bounded results and no-store headers', async () => {
    dreams.saveDream(baseDream);
    dreams.saveDream({
      ...baseDream,
      id: 'dream-2',
      title: 'Forest ascent',
      text: 'Climbing through luminous trees.',
      vector: dreams.vectorize('Climbing through luminous trees'),
      tags: ['forest'],
    });

    const app = await buildServer();
    const response = await app.inject({
      method: 'POST',
      url: '/search',
      payload: { q: '  ocean  ', limit: 1 },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store, max-age=0');

    const payload = response.json() as DreamSearchResponse;
    expect(payload.query).toBe('ocean');
    expect(payload.results).toHaveLength(1);
    expect(payload.meta).toMatchObject({ count: 1, limit: 1, empty: false });
  });

  it('handles empty and invalid search requests explicitly', async () => {
    const app = await buildServer();

    const empty = await app.inject({
      method: 'POST',
      url: '/search',
      payload: { q: '   ' },
    });
    expect(empty.statusCode).toBe(200);
    expect(empty.json()).toMatchObject({
      query: '',
      results: [],
      meta: { empty: true, count: 0 },
    });

    const invalid = await app.inject({
      method: 'POST',
      url: '/search',
      payload: { q: 'anything', limit: 100 },
    });
    expect(invalid.statusCode).toBe(400);
  });

  it('returns deterministic generated fusion content', async () => {
    dreams.saveDream(baseDream);
    dreams.saveDream({
      ...baseDream,
      id: 'dream-2',
      title: 'Forest chase',
      text: 'Running through a forest chased by shadows.',
      vector: dreams.vectorize('Running through a forest chased by shadows'),
      tags: ['forest', 'shadow'],
    });

    const app = await buildServer();
    const response = await app.inject({
      method: 'POST',
      url: '/fuse',
      payload: { ids: ['dream-1', 'dream-2'] },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store, max-age=0');
    expect(response.json()).toMatchObject({
      title: 'Fused Dreamscape',
      motifs: expect.any(Array),
      palette: expect.any(Array),
    });
  });

  it('rejects invalid fusion selections', async () => {
    const app = await buildServer();

    const empty = await app.inject({ method: 'POST', url: '/fuse', payload: { ids: [] } });
    expect(empty.statusCode).toBe(400);

    const missing = await app.inject({
      method: 'POST',
      url: '/fuse',
      payload: { ids: ['missing'] },
    });
    expect(missing.statusCode).toBe(400);
    expect(missing.json()).toMatchObject({ error: 'no valid dream ids' });
  });
});
