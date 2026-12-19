'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import TournamentForm from '@/components/admin/bgb/TournamentForm';
import TeamsEditor from '@/components/admin/bgb/TeamsEditor';
import BracketEditor from '@/components/admin/bgb/BracketEditor';
import { adminFetch } from '@/lib/adminFetch';
import { bgbApi } from '@/lib/bgbAdmin';
import { BGB_STATUS_LABEL, type BgbFull, type DotaOption } from '@/lib/bgbTypes';

type Tab = 'main' | 'teams' | 'bracket';

export default function AdminBgbTournamentPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [full, setFull] = useState<BgbFull | null>(null);
  const [dotaPlayers, setDotaPlayers] = useState<DotaOption[]>([]);
  const [tab, setTab] = useState<Tab>('main');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await bgbApi(`tournaments?id=${id}`, 'GET');
    if (data.ok) {
      setFull(data.full);
      setError(null);
    } else setError(data.error ?? 'Не удалось загрузить турнир');
  }, [id]);

  useEffect(() => {
    load();
    adminFetch('/api/admin/dota', 'GET').then((d) => d.ok && setDotaPlayers(d.players));
  }, [load]);

  const t = full?.tournament;
  const matchCount = full ? full.rounds.reduce((n, r) => n + r.matches.length, 0) : 0;
  const tabs: { id: Tab; label: string }[] = [
    { id: 'main', label: 'Основное' },
    { id: 'teams', label: `Команды${full ? ` (${full.teams.length})` : ''}` },
    { id: 'bracket', label: `Сетка${matchCount ? ` (${matchCount})` : ''}` },
  ];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <div>
        <Link href="/admin/bgb" className="muted" style={{ fontSize: 13, textDecoration: 'underline' }}>← Все турниры</Link>
        <div className="spread" style={{ flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
          <h1 style={{ fontSize: 28, overflowWrap: 'anywhere' }}>{t?.title ?? 'Турнир'}</h1>
          {t && (
            <div className="row" style={{ flexWrap: 'wrap' }}>
              <span className="pill accent">{BGB_STATUS_LABEL[t.status]}</span>
              <span className="pill">{t.is_published ? 'на сайте' : 'черновик'}</span>
              {t.is_published && <Link href={`/bgb?t=${id}`} target="_blank" style={{ textDecoration: 'underline', fontSize: 14 }}>Открыть на сайте</Link>}
            </div>
          )}
        </div>
      </div>

      <div className="row" style={{ flexWrap: 'wrap', borderBottom: '1px solid var(--border)', paddingBottom: 12 }}>
        {tabs.map((x) => (
          <button key={x.id} className={tab === x.id ? '' : 'secondary'} style={{ padding: '8px 16px' }} onClick={() => setTab(x.id)}>
            {x.label}
          </button>
        ))}
      </div>

      {error && <p className="error-text">{error}</p>}
      {!full && !error && <p className="muted">Загружаем…</p>}

      {full && tab === 'main' && (
        <TournamentForm key={JSON.stringify(full.tournament)} t={full.tournament} onSaved={load} onDeleted={() => router.push('/admin/bgb')} />
      )}
      {full && tab === 'teams' && <TeamsEditor tournamentId={id} teams={full.teams} dotaPlayers={dotaPlayers} onChanged={load} />}
      {full && tab === 'bracket' && <BracketEditor tournamentId={id} rounds={full.rounds} teams={full.teams} onChanged={load} />}
    </div>
  );
}
