'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import TournamentForm from '@/components/admin/bgb/TournamentForm';
import TeamsEditor from '@/components/admin/bgb/TeamsEditor';
import BracketEditor from '@/components/admin/bgb/BracketEditor';
import { bgbApi } from '@/lib/bgbAdmin';
import type { BgbFull } from '@/lib/bgbTypes';

export default function AdminBgbTournamentPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [full, setFull] = useState<BgbFull | null>(null);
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
  }, [load]);

  return (
    <div className="stack" style={{ gap: 28 }}>
      <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <h1 style={{ fontSize: 28 }}>{full?.tournament.title ?? 'Турнир'}</h1>
        <div className="row">
          {full?.tournament.is_published && (
            <Link href={`/bgb?t=${id}`} target="_blank" style={{ textDecoration: 'underline' }}>Открыть на сайте</Link>
          )}
          <Link href="/admin/bgb" style={{ textDecoration: 'underline' }}>Все турниры</Link>
        </div>
      </div>

      {error && <p className="error-text">{error}</p>}
      {!full && !error && <p className="muted">Загружаем…</p>}

      {full && (
        <>
          <TournamentForm
            key={JSON.stringify(full.tournament)}
            t={full.tournament}
            onSaved={load}
            onDeleted={() => router.push('/admin/bgb')}
          />
          <TeamsEditor tournamentId={id} teams={full.teams} onChanged={load} />
          <BracketEditor tournamentId={id} rounds={full.rounds} teams={full.teams} onChanged={load} />
        </>
      )}
    </div>
  );
}
