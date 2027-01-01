'use client';

import { useState } from 'react';
import { adminFetch } from '@/lib/adminFetch';

type Person = { key: string; name: string; avatarUrl: string | null; discordAvatar?: string | null; discordId?: string | null; sources: string[] };
type Tab = 'known' | 'discord' | 'text';
type Created = { name: string; code: string };

type Props = {
  seasonId: string;
  uncovered: { personId: string; name: string }[];
  onCreated: () => void;
};

const TABS: { id: Tab; label: string }[] = [
  { id: 'discord', label: 'Участники сервера' },
  { id: 'known', label: 'Уже встречались' },
  { id: 'text', label: 'Вставить текст' },
];

// Личные коды для людей: каждый код принадлежит человеку, поэтому он не сможет проголосовать за себя.
export default function PeopleCodes({ seasonId, uncovered, onCreated }: Props) {
  const [tab, setTab] = useState<Tab>('discord');
  const [lists, setLists] = useState<Partial<Record<'known' | 'discord', Person[]>>>({});
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<Map<string, Person>>(new Map());
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Created[] | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);

  async function load(source: 'known' | 'discord') {
    if (lists[source]) return;
    setLoading(true);
    setError(null);
    const data = await adminFetch(`/api/admin/people?source=${source}`, 'GET');
    if (data.ok) setLists((l) => ({ ...l, [source]: data.people as Person[] }));
    else setError(data.error ?? 'Не удалось загрузить список');
    setLoading(false);
  }

  function openPanel() {
    const next = !open;
    setOpen(next);
    if (next && tab !== 'text') load(tab);
  }

  function openTab(next: Tab) {
    setTab(next);
    setError(null);
    setQ('');
    if (next !== 'text') load(next);
  }

  const visible = tab === 'text' ? [] : (lists[tab] ?? []).filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const textPeople = (): Person[] =>
    text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((name, i) => ({ key: `t:${i}`, name, avatarUrl: null, sources: [] }));
  const count = tab === 'text' ? textPeople().length : selected.size;

  async function send(payload: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    setCreated(null);
    const data = await adminFetch('/api/admin/codes/for-people', 'POST', { seasonId, ...payload });
    if (!data.ok) setError(data.error ?? 'Не удалось создать коды');
    else {
      setCreated(data.created as Created[]);
      setSkipped(data.skipped as string[]);
      setSelected(new Map());
      setText('');
      onCreated();
    }
    setBusy(false);
  }

  const submit = () => {
    const people = tab === 'text' ? textPeople() : [...selected.values()];
    return send({ people: people.map((p) => ({ name: p.name, discordId: p.discordId ?? null, avatarUrl: p.avatarUrl })) });
  };

  async function copyAll() {
    if (!created) return;
    await navigator.clipboard.writeText(created.map((c) => `${c.name} — ${c.code}`).join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="card stack" style={{ gap: 12 }}>
      <div className="spread" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h2 style={{ fontSize: 18 }}>Коды для людей</h2>
          <p className="muted" style={{ fontSize: 13 }}>Личный код на каждого человека. Если человек есть в номинациях, за себя он проголосовать не сможет.</p>
        </div>
        <button type="button" className="secondary" onClick={openPanel} style={{ padding: '8px 14px' }}>{open ? 'Скрыть' : 'Выбрать людей'}</button>
      </div>

      {uncovered.length > 0 && (
        <div className="row" style={{ flexWrap: 'wrap', gap: 10, padding: 12, border: '1px solid var(--accent)', borderRadius: 10 }}>
          <span style={{ flex: 1, minWidth: 220 }}>
            Номинанты без кода ({uncovered.length}): <span className="muted">{uncovered.slice(0, 6).map((u) => u.name).join(', ')}{uncovered.length > 6 ? '…' : ''}</span>
          </span>
          <button type="button" disabled={busy} onClick={() => send({ personIds: uncovered.map((u) => u.personId) })}>Создать им коды</button>
        </div>
      )}

      {open && (
        <div className="stack" style={{ gap: 10 }}>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {TABS.map((t) => (
              <button key={t.id} type="button" className={tab === t.id ? '' : 'secondary'} style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => openTab(t.id)}>{t.label}</button>
            ))}
          </div>

          {tab === 'text' ? (
            <>
              <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'EM_SOLENYA\nOrlando\nSpokijni'} style={{ fontFamily: 'monospace', fontSize: 13 }} />
              <p className="muted" style={{ fontSize: 12 }}>По одному нику в строке. Ник должен совпадать с тем, как человек записан в номинациях (регистр не важен).</p>
            </>
          ) : loading && !lists[tab] ? (
            <p className="muted">Загружаем…</p>
          ) : (
            <>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <input placeholder="Поиск по нику" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
                <button type="button" className="secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setSelected((prev) => { const next = new Map(prev); visible.forEach((p) => next.set(p.key, p)); return next; })}>
                  Выбрать всех ({visible.length})
                </button>
                <button type="button" className="secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setSelected(new Map())}>Снять всё</button>
              </div>
              <div style={{ maxHeight: 320, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
                {visible.map((p) => (
                  <label key={p.key} className="row" style={{ gap: 10, padding: '8px 12px', borderBottom: '1px solid var(--border)', cursor: 'pointer' }}>
                    <input type="checkbox" checked={selected.has(p.key)} onChange={() => setSelected((prev) => { const next = new Map(prev); if (next.has(p.key)) next.delete(p.key); else next.set(p.key, p); return next; })} style={{ width: 'auto' }} />
                    <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{p.name}</span>
                    <span className="muted" style={{ fontSize: 11 }}>{p.sources.join(' · ')}</span>
                  </label>
                ))}
                {visible.length === 0 && <p className="muted" style={{ padding: 12 }}>{lists[tab] ? 'Никого не нашли.' : ''}</p>}
              </div>
            </>
          )}

          <button type="button" disabled={busy || count === 0} onClick={submit} style={{ alignSelf: 'flex-start' }}>
            {busy ? 'Создаём…' : `Создать коды (${count})`}
          </button>
        </div>
      )}

      {error && <p className="error-text">{error}</p>}

      {created && (
        <div className="stack" style={{ gap: 8 }}>
          <div className="spread" style={{ flexWrap: 'wrap', gap: 8 }}>
            <strong>Создано кодов: {created.length}</strong>
            {created.length > 0 && <button type="button" className="secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={copyAll}>{copied ? 'Скопировано' : 'Скопировать «ник — код»'}</button>}
          </div>
          {skipped.length > 0 && <p className="muted" style={{ fontSize: 13 }}>Уже был код, пропущено: {skipped.join(', ')}</p>}
          <div style={{ maxHeight: 240, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
            {created.map((c, i) => (
              <div key={i} className="spread" style={{ padding: '6px 12px', borderBottom: '1px solid var(--border)' }}>
                <span style={{ overflowWrap: 'anywhere' }}>{c.name}</span>
                <code style={{ letterSpacing: 1, fontWeight: 600 }}>{c.code}</code>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
