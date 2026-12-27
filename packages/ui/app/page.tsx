'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Dream, DreamSearchResult, DreamSearchResponse, SceneRecipe } from '@infinity/shared';

import { ApiError, dreamApi } from '../lib/api-client';
import { removeSearchResult } from '../lib/search-state';

type DreamSummary = Pick<Dream, 'id' | 'title' | 'text' | 't' | 'tags'>;
type StatusMessage = { type: 'success' | 'error'; message: string };
type FormState = { title: string; text: string; tags: string };
type FormSubmitEvent = { preventDefault: () => void };
type InputChangeEvent = { target: { value: string } };

const EMPTY_FORM: FormState = { title: '', text: '', tags: '' };
const SPATIAL_KEYS = ['sky', 'water', 'ground'] as const;

function toSummary(dream: Dream): DreamSummary {
  return {
    id: dream.id,
    title: dream.title,
    text: dream.text,
    t: dream.t,
    tags: dream.tags,
  };
}

function parseTags(value: string): string[] | undefined {
  const tags = value
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  return tags.length > 0 ? tags : undefined;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatSpatial(spatial: SceneRecipe['spatial'] | undefined): string {
  const segments = SPATIAL_KEYS.map((key) => {
    const value = spatial?.[key];
    return value === undefined ? null : `${key} ${Math.round(value * 100)}%`;
  }).filter((segment): segment is string => Boolean(segment));

  return segments.length > 0 ? segments.join(' · ') : '—';
}

export default function Page() {
  const [dreams, setDreams] = useState<DreamSummary[]>([]);
  const [loadingDreams, setLoadingDreams] = useState(true);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<DreamSearchResult[]>([]);
  const [searchMeta, setSearchMeta] = useState<DreamSearchResponse['meta'] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [fused, setFused] = useState<SceneRecipe | null>(null);
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isFusing, setIsFusing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleError = useCallback((error: unknown, fallback: string) => {
    if (error instanceof ApiError) {
      setStatus({ type: 'error', message: error.message || fallback });
      return;
    }

    if (error instanceof Error) {
      setStatus({ type: 'error', message: error.message });
      return;
    }

    setStatus({ type: 'error', message: fallback });
  }, []);

  const refreshDreams = useCallback(async () => {
    setLoadingDreams(true);
    try {
      const response = await dreamApi.listDreams();
      setDreams(response.map(toSummary));
    } catch (error) {
      handleError(error, 'Unable to load dreams');
    } finally {
      setLoadingDreams(false);
    }
  }, [handleError]);

  useEffect(() => {
    void refreshDreams();
  }, [refreshDreams]);

  useEffect(() => {
    if (!status) {
      return;
    }

    const timeout = setTimeout(() => setStatus(null), 5000);
    return () => clearTimeout(timeout);
  }, [status]);

  function updateForm(field: keyof FormState, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function resetForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  async function handleSubmit(event: FormSubmitEvent) {
    event.preventDefault();

    const payload = {
      title: form.title.trim(),
      text: form.text.trim(),
      tags: parseTags(form.tags),
    };

    if (!payload.title || !payload.text) {
      setStatus({ type: 'error', message: 'Both title and dream text are required.' });
      return;
    }

    setIsSaving(true);
    try {
      if (editingId) {
        const updated = await dreamApi.updateDream(editingId, payload);
        setDreams((current) =>
          current.map((dream) => (dream.id === editingId ? toSummary(updated) : dream)),
        );
        setStatus({ type: 'success', message: 'Dream updated' });
      } else {
        const created = await dreamApi.createDream(payload);
        setDreams((current) => [...current, toSummary(created)]);
        setStatus({ type: 'success', message: 'Dream recorded privately' });
      }

      resetForm();
    } catch (error) {
      handleError(error, editingId ? 'Unable to update dream' : 'Unable to create dream');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSearch(event: FormSubmitEvent) {
    event.preventDefault();
    setIsSearching(true);

    try {
      const response = await dreamApi.searchDreams({ q: query });
      setResults(response.results);
      setSearchMeta(response.meta);
    } catch (error) {
      handleError(error, 'Search request failed');
    } finally {
      setIsSearching(false);
    }
  }

  async function handleFuse() {
    setIsFusing(true);
    try {
      const recipe = await dreamApi.fuseDreams(selected);
      setFused(recipe);
      setStatus({ type: 'success', message: 'Creative fusion generated' });
    } catch (error) {
      handleError(error, 'Unable to fuse selected dreams');
    } finally {
      setIsFusing(false);
    }
  }

  function toggleSelection(id: string) {
    setSelected((current) => {
      const next = current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id];

      if (next.length === 0) {
        setFused(null);
      }

      return next;
    });
  }

  function startEditing(dream: DreamSummary) {
    setEditingId(dream.id);
    setForm({
      title: dream.title,
      text: dream.text,
      tags: dream.tags?.join(', ') ?? '',
    });
  }

  async function removeDream(id: string) {
    setDeletingId(id);
    try {
      await dreamApi.deleteDream(id);
      const nextSearchState = removeSearchResult(results, searchMeta, id);
      setDreams((current) => current.filter((dream) => dream.id !== id));
      setResults(nextSearchState.results);
      setSearchMeta(nextSearchState.meta);
      setSelected((current) => current.filter((value) => value !== id));
      setFused(null);
      if (editingId === id) {
        resetForm();
      }
      setStatus({ type: 'success', message: 'Dream removed from the local journal' });
    } catch (error) {
      handleError(error, 'Unable to delete dream');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="app-content">
      <header className="app-header">
        <h1>Dream Infinity</h1>
        <p>A private local dream journal with transparent symbolic exploration.</p>
        <p className="text-muted">
          Prototype warning: entries are stored locally on this device. Backup/restore and
          encryption at rest are not implemented; do not use irreplaceable data until the project is
          complete.
        </p>
      </header>

      {status && (
        <div className={`status-banner ${status.type}`} role="status">
          <strong>{status.type === 'error' ? 'Attention' : 'Success'}:</strong>
          <span>{status.message}</span>
        </div>
      )}

      <div className="panel-grid">
        <section className="card" aria-labelledby="dreambook-heading">
          <div className="card-header">
            <h2 id="dreambook-heading" className="card-title">
              Dream journal — {editingId ? 'Edit entry' : 'New entry'}
            </h2>
            <p className="card-subtitle">
              Entries remain private and persist in the local application across server restarts.
            </p>
          </div>

          <form className="form-grid" onSubmit={handleSubmit} noValidate>
            <label>
              Title
              <input
                value={form.title}
                onChange={(event: InputChangeEvent) => updateForm('title', event.target.value)}
                placeholder="Give this dream a short title"
              />
            </label>

            <label>
              Dream narrative
              <textarea
                value={form.text}
                onChange={(event: InputChangeEvent) => updateForm('text', event.target.value)}
                placeholder="Describe what you remember..."
              />
            </label>

            <label>
              Tags
              <input
                value={form.tags}
                onChange={(event: InputChangeEvent) => updateForm('tags', event.target.value)}
                placeholder="people, places, emotions, symbols"
              />
              <span className="text-muted">Optional comma-separated terms you define.</span>
            </label>

            <div className="form-actions">
              <button type="submit" disabled={isSaving}>
                {isSaving ? 'Saving…' : editingId ? 'Update entry' : 'Record dream'}
              </button>
              {editingId ? (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={resetForm}
                  disabled={isSaving}
                >
                  Cancel edit
                </button>
              ) : (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={refreshDreams}
                  disabled={loadingDreams}
                >
                  Refresh journal
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="card" aria-labelledby="search-heading">
          <div className="card-header">
            <h2 id="search-heading" className="card-title">
              Explore related motifs
            </h2>
            <p className="card-subtitle">
              This local keyword heuristic compares configured terms. Scores are not psychological
              interpretations, diagnoses, or predictions.
            </p>
          </div>

          <form className="form-grid" onSubmit={handleSearch} noValidate>
            <label>
              Search terms
              <input
                value={query}
                onChange={(event: InputChangeEvent) => setQuery(event.target.value)}
                placeholder="e.g., water, flight, house"
              />
            </label>
            <div className="form-actions">
              <button type="submit" disabled={isSearching}>
                {isSearching ? 'Searching…' : 'Search motifs'}
              </button>
            </div>
          </form>

          <div>
            <div
              className="text-muted"
              style={{ display: 'flex', justifyContent: 'space-between' }}
            >
              <span>Results</span>
              {searchMeta && <span>{searchMeta.count} matches</span>}
            </div>
            <ul className="search-results">
              {results.map((result) => (
                <li key={result.id} className="search-result">
                  <label>
                    <input
                      type="checkbox"
                      checked={selected.includes(result.id)}
                      onChange={() => toggleSelection(result.id)}
                    />
                    <span className="search-result-title">{result.title}</span>
                    <span className="search-meta">{formatDate(result.t)}</span>
                    <span className="search-meta">
                      heuristic similarity {result.score.toFixed(2)}
                    </span>
                  </label>
                </li>
              ))}
              {!results.length && (
                <li className="text-muted">Run a search to see related entries.</li>
              )}
            </ul>
          </div>
        </section>
      </div>

      <section className="card" aria-labelledby="fusion-heading">
        <div className="card-header">
          <h2 id="fusion-heading" className="card-title">
            Creative dream fusion
          </h2>
          <p className="card-subtitle">
            Generates a deterministic creative recipe from selected motifs. It is generated content,
            not recovered memory or authoritative interpretation.
          </p>
        </div>

        <div className="fusion-grid">
          <div>
            <button onClick={handleFuse} disabled={!selected.length || isFusing}>
              {isFusing ? 'Generating…' : `Generate fusion (${selected.length})`}
            </button>

            {fused && (
              <div
                style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}
              >
                <strong>Generated creative content</strong>
                <div>
                  <strong>Title:</strong> {fused.title}
                </div>
                <div>
                  <strong>Motifs:</strong> {fused.motifs?.join(', ') || '—'}
                </div>
                <div>
                  <strong>Palette:</strong>{' '}
                  {fused.palette?.map((value) => Math.round(value * 255)).join(', ') || '—'}
                </div>
                <div>
                  <strong>Spatial:</strong> {formatSpatial(fused.spatial)}
                </div>
              </div>
            )}
          </div>

          <div>
            <h3 style={{ marginTop: 0 }}>Journal entries</h3>
            {loadingDreams ? (
              <p className="text-muted">Loading dreams…</p>
            ) : dreams.length === 0 ? (
              <p className="text-muted">No dreams yet — record one to begin.</p>
            ) : (
              <div className="dream-collection">
                {dreams.map((dream) => (
                  <article
                    key={dream.id}
                    className={`dream-card ${selected.includes(dream.id) ? 'selected' : ''}`}
                  >
                    <header>
                      <div>
                        <h4 className="dream-card-title">{dream.title}</h4>
                        <div className="dream-card-time">{formatDate(dream.t)}</div>
                      </div>
                    </header>

                    <p className="dream-card-body">{dream.text.slice(0, 120)}…</p>

                    <div className="tag-list">
                      {dream.tags && dream.tags.length > 0 ? (
                        dream.tags.map((tag) => (
                          <span key={tag} className="tag">
                            {tag}
                          </span>
                        ))
                      ) : (
                        <span className="text-muted">No tags</span>
                      )}
                    </div>

                    <div className="card-footer">
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => toggleSelection(dream.id)}
                      >
                        {selected.includes(dream.id) ? 'Deselect' : 'Select'}
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        onClick={() => startEditing(dream)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="danger-button"
                        onClick={() => removeDream(dream.id)}
                        disabled={deletingId === dream.id}
                      >
                        {deletingId === dream.id ? 'Deleting…' : 'Delete'}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
