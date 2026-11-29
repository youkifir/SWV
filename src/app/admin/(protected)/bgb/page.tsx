'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { bgbApi } from '@/lib/bgbAdmin';
import { BGB_STATUS_LABEL, type BgbTournament } from '@/lib/bgbTypes';

export default function AdminBgbPage() {
  const router = useRouter();
  const [items, setItems] = useState<BgbTournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await bgbApi('tournaments', 'GET');
    if (data.ok) setItems(data.tournaments);
    else setError(data.error ?? 'Не удалось загрузить турниры');
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const data = await bgbApi('tournaments', 'POST', { title });
    if (!data.ok) {
      setError(data.error ?? 'Не удалось создать');
      setBusy(false);
      return;
    }
    router.push(`/admin/bgb/${data.item.id}`);
  }

  return (
    <div className="stack" style={{ gap: 24 }}>
      <div>
        <h1 style={{ fontSize: 28 }}>BGB — турниры</h1>
        <p className="muted">Benya Gaming Battle Cup. Создайте турнир и заполните его: описание, команды, составы, сетку.</p>
      </div>

      <form onSubmit={create} className="card row" style={{ flexWrap: 'wrap' }}>
        <input placeholder="Название нового турнира, например BGB Cup #3" value={title} onChange={(e) => setTitle(e.target.value)} style={{ flex: 1, minWidth: 220 }} />
        <button type="submit" disabled={busy || !title.trim()}>{busy ? 'Создаём…' : 'Создать турнир'}</button>
      </form>
      {error && <p className="error-text">{error}</p>}

      {loading ? (
        <p className="muted">Загружаем…</p>
      ) : (
        <div className="stack">
          {items.map((t) => (
            <Link key={t.id} href={`/admin/bgb/${t.id}`} style={{ textDecoration: 'none' }}>
              <div className="card card-link spread" style={{ gap: 12, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                  <p style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{t.title}</p>
                  <p className="muted" style={{ fontSize: 13 }}>{[t.game, t.start_date].filter(Boolean).join(' · ') || 'без даты'}</p>
                </div>
                <div className="row">
                  <span className="pill accent">{BGB_STATUS_LABEL[t.status]}</span>
                  <span className="pill">{t.is_published ? 'на сайте' : 'черновик'}</span>
                </div>
              </div>
            </Link>
          ))}
          {items.length === 0 && <p className="muted">Турниров пока нет.</p>}
        </div>
      )}
    </div>
  );
}
