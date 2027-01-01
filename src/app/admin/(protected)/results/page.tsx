'use client';

import { useEffect, useState } from 'react';
import { adminFetch } from '@/lib/adminFetch';
import type { NominationResult, Season } from '@/lib/types';

export default function AdminResultsPage() {
  const [season, setSeason] = useState<Season | null>(null);
  const [results, setResults] = useState<NominationResult[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const [seasonsData, resultsData] = await Promise.all([adminFetch('/api/admin/seasons', 'GET'), adminFetch('/api/admin/results', 'GET')]);
    setSeason((seasonsData.seasons as Season[] | undefined)?.find((s) => s.is_current) ?? null);
    setResults((resultsData.results as NominationResult[] | undefined) ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  // Публикует/скрывает результаты выбранных номинаций (или всех). Страница не перезагружается.
  async function publish(ids: string[] | 'all', published: boolean) {
    if (!season) return;
    setBusy(true);
    setError(null);
    const data = await adminFetch('/api/admin/nominations/publish', 'POST', {
      seasonId: season.id,
      published,
      ...(ids === 'all' ? { all: true } : { ids }),
    });
    if (!data.ok) setError(data.error ?? 'Не удалось изменить публикацию');
    else {
      setResults((prev) =>
        prev.map((r) => (ids === 'all' || ids.includes(r.nomination.id) ? { ...r, nomination: { ...r.nomination, results_published: published } } : r))
      );
      setSeason((s) => (s ? { ...s, results_published: data.anyPublished } : s));
      setSelected(new Set());
    }
    setBusy(false);
  }

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (loading) return <p className="muted">Загружаем…</p>;
  if (!season) {
    return (
      <div className="card">
        <p>Сначала нужно открыть сезон в разделе «Сезоны».</p>
      </div>
    );
  }

  const publishedCount = results.filter((r) => r.nomination.results_published).length;
  const selectedIds = [...selected];

  return (
    <div className="stack" style={{ gap: 24 }}>
      <div>
        <p className="pill accent">{season.label}</p>
        <h1 style={{ fontSize: 28, marginTop: 8 }}>Результаты</h1>
        <p className="muted" style={{ marginTop: 6 }}>
          Опубликовано номинаций: {publishedCount} из {results.length}. Публикуйте по одной, несколько или все сразу: на странице
          /awards/results видно только опубликованные. Здесь вы всегда видите полную раскладку голосов.
        </p>
      </div>

      <div className="card stack" style={{ gap: 10 }}>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button disabled={busy || results.length === 0} onClick={() => publish('all', true)}>Опубликовать все</button>
          <button className="secondary" disabled={busy || publishedCount === 0} onClick={() => publish('all', false)}>Скрыть все</button>
          <button className="secondary" onClick={() => setSelected(selected.size === results.length ? new Set() : new Set(results.map((r) => r.nomination.id)))}>
            {selected.size === results.length && results.length > 0 ? 'Снять выбор' : 'Выбрать все'}
          </button>
        </div>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <button disabled={busy || selectedIds.length === 0} onClick={() => publish(selectedIds, true)}>Опубликовать выбранные ({selectedIds.length})</button>
          <button className="secondary" disabled={busy || selectedIds.length === 0} onClick={() => publish(selectedIds, false)}>Скрыть выбранные</button>
        </div>
        {error && <p className="error-text">{error}</p>}
      </div>

      <div className="stack">
        {results.map((result) => {
          const n = result.nomination;
          return (
            <div key={n.id} className="card stack">
              <div className="spread" style={{ gap: 12, flexWrap: 'wrap' }}>
                <label className="row" style={{ gap: 10, cursor: 'pointer' }}>
                  <input type="checkbox" checked={selected.has(n.id)} onChange={() => toggle(n.id)} style={{ width: 'auto' }} />
                  <h2 style={{ fontSize: 18, overflowWrap: 'anywhere' }}>{n.title}</h2>
                </label>
                <div className="row">
                  {!n.is_active && <span className="pill">скрыта из голосования</span>}
                  <span className={`pill ${n.results_published ? 'accent' : ''}`}>{n.results_published ? 'на сайте' : 'скрыто'}</span>
                  <button
                    className={n.results_published ? 'secondary' : ''}
                    disabled={busy}
                    style={{ padding: '6px 12px', fontSize: 12 }}
                    onClick={() => publish([n.id], !n.results_published)}
                  >
                    {n.results_published ? 'Скрыть' : 'Опубликовать'}
                  </button>
                </div>
              </div>
              <div className="stack" style={{ gap: 6 }}>
                {result.standings.map((entry, i) => (
                  <div key={entry.nominee.id} className="spread" style={{ fontSize: 14 }}>
                    <span style={{ overflowWrap: 'anywhere' }}>{`${i + 1}. `}{entry.nominee.name}</span>
                    <span className="muted">{entry.voteCount} голосов</span>
                  </div>
                ))}
                {result.standings.length === 0 && <p className="muted">Номинантов нет</p>}
              </div>
            </div>
          );
        })}
        {results.length === 0 && <p className="muted">Номинаций в этом сезоне пока нет.</p>}
      </div>
    </div>
  );
}
