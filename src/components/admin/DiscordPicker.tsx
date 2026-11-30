'use client';

import { useState } from 'react';
import { adminFetch } from '@/lib/adminFetch';

type DiscordUser = { id: string; name: string; username: string; avatarUrl: string | null };

type Props = {
  onPick: (picked: { name: string; avatarUrl: string | null }) => void;
};

// Поиск участника в Discord по нику или ID. Выбранный человек подставляет
// ник и аватар в форму (их всё равно можно поправить руками).
export default function DiscordPicker({ onPick }: Props) {
  const [q, setQ] = useState('');
  const [users, setUsers] = useState<DiscordUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function search() {
    if (!q.trim()) return;
    setLoading(true);
    setError(null);
    setNote(null);
    const data = await adminFetch(`/api/admin/discord?q=${encodeURIComponent(q.trim())}`, 'GET');
    if (!data.ok) {
      setUsers([]);
      setError(data.error ?? 'Не удалось найти');
    } else {
      setUsers(data.users as DiscordUser[]);
      if ((data.users as DiscordUser[]).length === 0) setError('Никого не нашли — попробуйте ID');
    }
    setLoading(false);
  }

  async function pick(user: DiscordUser) {
    setImportingId(user.id);
    setError(null);
    const data = await adminFetch('/api/admin/discord/import', 'POST', { id: user.id });
    if (!data.ok) {
      setError(data.error ?? 'Не удалось получить данные');
    } else {
      onPick({ name: data.name, avatarUrl: data.avatarUrl });
      setUsers([]);
      setQ('');
      setNote(data.avatarCopied ? `Подставлено: ${data.name}` : `Подставлен ник «${data.name}», фото загрузите вручную`);
    }
    setImportingId(null);
  }

  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="row">
        <input
          placeholder="Из Discord: ник на сервере или ID"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              search();
            }
          }}
          style={{ flex: 1 }}
        />
        <button type="button" className="secondary" disabled={loading || !q.trim()} onClick={search} style={{ padding: '8px 14px' }}>
          {loading ? 'Ищем…' : 'Найти'}
        </button>
      </div>

      {users.map((u) => (
        <div key={u.id} className="spread" style={{ gap: 8 }}>
          <div className="row" style={{ minWidth: 0 }}>
            {u.avatarUrl ? (
              <img src={u.avatarUrl} alt="" style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }} />
            ) : (
              <span style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--surface-raised)' }} />
            )}
            <span style={{ overflowWrap: 'anywhere' }}>
              {u.name} <span className="muted">@{u.username}</span>
            </span>
          </div>
          <button type="button" disabled={importingId !== null} onClick={() => pick(u)} style={{ padding: '6px 12px', fontSize: 12, flexShrink: 0 }}>
            {importingId === u.id ? 'Берём…' : 'Выбрать'}
          </button>
        </div>
      ))}

      {error && <p className="error-text">{error}</p>}
      {note && <p className="muted" style={{ fontSize: 12 }}>{note}</p>}
    </div>
  );
}
