import { describe, expect, it, vi } from 'vitest';
import {
  DreamApplicationImpl,
  type DreamApplicationDependencies,
  type DreamRepository,
  type DreamSearchEngine,
  type TextVectorizer,
  prepareDreamForSave,
  sanitizeSearchQuery,
  createSearchVectorCache,
} from '@infinity/core';
import type { ArchetypeVector, Dream, DreamSearchResult } from '@infinity/shared';

const vectorFixture: ArchetypeVector = {
  Flight: 0,
  Water: 0,
  Fire: 0,
  House: 0,
  Stranger: 0,
  Chase: 0,
  Falling: 0,
  Portal: 0,
  Light: 0,
  Shadow: 0,
  Animal: 0,
  Child: 0,
  Divine: 0,
  Ocean: 0,
  Mountain: 0,
  Forest: 0,
  City: 0,
  Sky: 0,
  Depth: 0,
  Birth: 0,
  Death: 0,
  Love: 0,
};

const baseDream: Dream = {
  id: 'dream-1',
  userId: 'local-user',
  t: new Date('2024-01-01T00:00:00Z').toISOString(),
  title: 'A dream of clarity',
  text: 'a shimmering lake gleams under the night sky',
  vector: vectorFixture,
  privacy: 'private',
};

const createRepositoryMock = (): DreamRepository => ({
  save: vi.fn((dream) => dream),
  list: vi.fn(() => [baseDream]),
  findById: vi.fn((id: string) => (id === baseDream.id ? baseDream : null)),
  delete: vi.fn(() => false),
  clear: vi.fn(),
  count: vi.fn(() => 1),
});

const createSearchEngineMock = (): DreamSearchEngine => ({
  search: vi.fn((): DreamSearchResult[] => []),
});

const createVectorizerMock = (): TextVectorizer => ({
  vectorize: vi.fn(() => vectorFixture),
});

const buildDependencies = (
  overrides: Partial<DreamApplicationDependencies> = {},
): DreamApplicationDependencies => ({
  repository: createRepositoryMock(),
  searchEngine: createSearchEngineMock(),
  vectorizer: createVectorizerMock(),
  ...overrides,
});

describe('SearchVectorCache', () => {
  it('expires entries based on ttl', () => {
    const now = vi.fn(() => 0);
    const cache = createSearchVectorCache({ ttlMs: 1000, now });

    cache.set('ocean', vectorFixture);
    expect(cache.get('ocean')).not.toBeNull();

    now.mockReturnValue(1500);
    expect(cache.get('ocean')).toBeNull();
  });

  it('evicts the oldest entry when exceeding capacity', () => {
    const cache = createSearchVectorCache({ ttlMs: 10_000, maxEntries: 2 });

    cache.set('first', vectorFixture);
    cache.set('second', vectorFixture);
    cache.set('third', vectorFixture);

    expect(cache.get('first')).toBeNull();
    expect(cache.get('second')).not.toBeNull();
    expect(cache.get('third')).not.toBeNull();
  });
});

describe('prepareDreamForSave', () => {
  it('generates a vector when missing and normalises the payload', () => {
    const vectorize = vi.fn(() => ({ ...vectorFixture, Flight: 1 }));
    const normalized = prepareDreamForSave(
      { ...baseDream, vector: undefined, title: '  Trim me  ' },
      { vectorize },
    );

    expect(vectorize).toHaveBeenCalledWith(baseDream.text);
    expect(normalized.title).toBe('Trim me');
    expect(normalized.vector.Flight).toBe(1);
  });
});

describe('sanitizeSearchQuery', () => {
  it('collapses repeated whitespace and trims the edges', () => {
    expect(sanitizeSearchQuery('  drift   through\tclouds  ')).toBe('drift through clouds');
  });

  it('returns null for empty queries', () => {
    expect(sanitizeSearchQuery('    ')).toBeNull();
  });
});

describe('DreamApplicationImpl', () => {
  it('avoids repository access when the search query is empty', () => {
    const dependencies = buildDependencies({});
    const app = new DreamApplicationImpl(dependencies);

    expect(app.searchDreams('   ')).toEqual([]);
    expect(dependencies.repository.list).not.toHaveBeenCalled();
    expect(dependencies.searchEngine.search).not.toHaveBeenCalled();
    expect(dependencies.vectorizer.vectorize).not.toHaveBeenCalled();
  });

  it('delegates search with a sanitised query', () => {
    const search = vi.fn(() => [] as DreamSearchResult[]);
    const list = vi.fn(() => [baseDream]);
    const vectorize = vi.fn(() => vectorFixture);
    const repository = createRepositoryMock();
    repository.list = list;
    const searchEngine = createSearchEngineMock();
    searchEngine.search = search;
    const vectorizer = createVectorizerMock();
    vectorizer.vectorize = vectorize;
    const app = new DreamApplicationImpl(
      buildDependencies({ repository, searchEngine, vectorizer }),
    );

    app.searchDreams('\tfloating  through\nspace  ', 5);

    expect(vectorize).toHaveBeenCalledWith('floating through space');
    expect(search).toHaveBeenCalledWith(vectorFixture, [baseDream], 5);
    expect(app.getLastSearchMeta()).toMatchObject({
      cachedVector: false,
      query: 'floating through space',
      limit: 5,
      resultCount: 0,
      empty: true,
      timestamp: expect.any(String),
    });
  });

  it('vectorises dreams before saving when no vector is provided', () => {
    const vectorize = vi.fn(() => ({ ...vectorFixture, Sky: 0.9 }));
    const save = vi.fn((dream: Dream) => dream);
    const repository = createRepositoryMock();
    repository.save = save;
    const vectorizer = createVectorizerMock();
    vectorizer.vectorize = vectorize;
    const app = new DreamApplicationImpl(buildDependencies({ repository, vectorizer }));

    const saved = app.saveDream({ ...baseDream, id: 'dream-2', vector: undefined });

    expect(vectorize).toHaveBeenCalledWith(baseDream.text);
    expect(save).toHaveBeenCalled();
    expect(saved.vector.Sky).toBeCloseTo(0.9);
  });

  it('re-uses cached vectors for repeated queries', () => {
    const vectorize = vi.fn(() => vectorFixture);
    const vectorizer = createVectorizerMock();
    vectorizer.vectorize = vectorize;
    const searchCache = createSearchVectorCache({ ttlMs: 10_000 });
    const app = new DreamApplicationImpl(buildDependencies({ vectorizer, searchCache }));

    app.searchDreams('\tgliding  over\nwater');
    expect(vectorize).toHaveBeenCalledTimes(1);

    app.searchDreams('gliding over   water');
    expect(vectorize).toHaveBeenCalledTimes(1);
    expect(app.getLastSearchMeta()).toMatchObject({ cachedVector: true });
  });

  it('tracks empty query metadata when skipping search', () => {
    const app = new DreamApplicationImpl(buildDependencies({}));

    expect(app.searchDreams('   ')).toEqual([]);
    expect(app.getLastSearchMeta()).toMatchObject({
      reason: 'empty-query',
      resultCount: 0,
      cachedVector: false,
      empty: true,
      timestamp: expect.any(String),
    });
  });

  it('updates dreams and regenerates vectors when text changes', () => {
    const repository = createRepositoryMock();
    const save = vi.fn((dream: Dream) => dream);
    repository.save = save;
    const vectorize = vi.fn(() => ({ ...vectorFixture, Light: 0.42 }));
    const vectorizer = createVectorizerMock();
    vectorizer.vectorize = vectorize;
    const app = new DreamApplicationImpl(buildDependencies({ repository, vectorizer }));

    const updated = app.updateDream(baseDream.id, { text: 'walking through luminous caverns' });

    expect(updated).not.toBeNull();
    expect(vectorize).toHaveBeenCalledWith('walking through luminous caverns');
    expect(save).toHaveBeenCalled();
    const lastCall = save.mock.calls.at(-1);
    expect(lastCall?.[0]).toMatchObject({
      id: baseDream.id,
      text: 'walking through luminous caverns',
    });
    expect(updated?.vector.Light).toBeCloseTo(0.42);
  });

  it('returns null when attempting to update a missing dream', () => {
    const repository = createRepositoryMock();
    repository.findById = vi.fn(() => null);
    const app = new DreamApplicationImpl(buildDependencies({ repository }));

    expect(app.updateDream('missing', { title: 'Lost dream' })).toBeNull();
  });

  it('removes dreams from the repository', () => {
    const repository = createRepositoryMock();
    const remove = vi.fn(() => true);
    repository.delete = remove;
    const app = new DreamApplicationImpl(buildDependencies({ repository }));

    expect(app.removeDream('dream-1')).toBe(true);
    expect(remove).toHaveBeenCalledWith('dream-1');
  });

  it('clears the repository without maintaining operational counters', () => {
    const repository = createRepositoryMock();
    const app = new DreamApplicationImpl(buildDependencies({ repository }));

    app.clearDreams();

    expect(repository.clear).toHaveBeenCalledOnce();
  });
});
