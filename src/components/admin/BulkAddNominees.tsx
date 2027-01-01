'use client';

import { useState } from 'react';
import { adminFetch } from '@/lib/adminFetch';

type Person = { key: string; name: string; avatarUrl: string | null; discordAvatar?: string | null; discordId?: string | null; sources: string[] };
type Tab = 'known' | 'discord' | 'text';

type Props = {
  nominationId: string;
  existingNames: string[]; // кто уже есть в этой номинации — их отметить нельзя
  archive: boolean; // прошлый год: свободные места 1–3 раздаются по порядку
  onAdded: () => void;
};

const TABS: { id: Tab; label: string }[] = [
  { id: 'known', label: 'Уже встречались' },
  { id: 'discord', label: 'Участники сервера' },
  { id: 'text', label: 'Вставить текст' },
];

// Добавление нескольких номинантов сразу: галочками из тех, кто уже был на сайте,
// из участников Discord-сервера или списком текстом. Дубликаты пропускаются.
export default function BulkAddNominees({ nominationId, existingNames, archive, onAdded }: Props) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('known');
  const [lists, setLists] = useState<Partial<Record<'known' | 'discord', Person[]>>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<Map<string, Person>>(new Map());
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  const existing = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  const isTaken = (p: Person) => existing.has(p.name.trim().toLowerCase());

  async function load(source: 'known' | 'discord') {
    if (lists[source]) return;
    setLoading(true);
    setError(null);
    const data = await adminFetch(`/api/admin/people?source=${source}`, 'GET');
    if (data.ok) setLists((l) => ({ ...l, [source]: data.people as Person[] }));
    else setError(data.error ?? 'Не удалось загрузить список');
    setLoading(false);
  }

  function openTab(next: Tab) {
    setTab(next);
    setError(null);
    setQ('');
    if (next !== 'text') load(next);
  }

  function toggleOpen() {
    const next = !open;
    setOpen(next);
    setResult(null);
    if (next && tab !== 'text') load(tab);
  }

  const visible = tab === 'text' ? [] : (lists[tab] ?? []).filter((p) => p.name.toLowerCase().includes(q.trim().toLowerCase()));
  const selectable = visible.filter((p) => !isTaken(p));

  function toggle(p: Person) {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(p.key)) next.delete(p.key);
      else next.set(p.key, p);
      return next;
    });
  }

  function textPeople(): Person[] {
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, i) => {
        const [name, url] = line.split('|').map((x) => x.trim());
        return { key: `t:${i}`, name, avatarUrl: url || null, sources: [] };
      });
  }

  async function submit() {
    const people = tab === 'text' ? textPeople() : [...selected.values()];
    if (people.length === 0) return;
    setBusy(true);
    setError(null);
    setResult(null);
    // Отправляем пачками по 25: так нет предела по числу людей и не упираемся в время запроса.
    // Дубликаты отсеиваются в каждой пачке (в том числе уже добавленные предыдущими).
    const CHUNK = 25;
    let added = 0;
    let avatarFailed = 0;
    const skipped: string[] = [];
    let failed: string | null = null;
    for (let i = 0; i < people.length; i += CHUNK) {
      setProgress(`Добавляем ${Math.min(i + CHUNK, people.length)} из ${people.length}…`);
      const data = await adminFetch('/api/admin/nominees/bulk', 'POST', {
        nominationId,
        autoPlaces: archive,
        people: people.slice(i, i + CHUNK).map((p) => ({ name: p.name, avatarUrl: p.avatarUrl, discordAvatar: p.discordAvatar ?? null, discordId: p.discordId ?? null })),
      });
      if (!data.ok) {
        failed = data.error ?? 'Не удалось добавить';
        break;
      }
      added += data.added;
      avatarFailed += data.avatarFailed ?? 0;
      skipped.push(...(data.skipped ?? []));
    }
    setProgress(null);
    if (failed) setError(added > 0 ? `${failed}. Уже добавлено: ${added} — остальных можно отправить ещё раз, дубли пропустятся` : failed);
    if (added > 0 || !failed) {
      const parts = [`Добавлено: ${added}`];
      if (skipped.length) parts.push(`пропущено дублей: ${skipped.length} (${skipped.join(', ')})`);
      if (avatarFailed) parts.push(`фото не скопировалось у ${avatarFailed}`);
      setResult(parts.join('. '));
      if (!failed) {
        setSelected(new Map());
        setText('');
      }
      onAdded();
    }
    setBusy(false);
  }

  const count = tab === 'text' ? textPeople().length : selected.size;

  return (
    <div className="stack" style={{ gap: 10 }}>
      <button type="button" className="secondary" onClick={toggleOpen} style={{ alignSelf: 'flex-start', padding: '8px 14px' }}>
        {open ? 'Скрыть список' : 'Добавить списком'}
      </button>

      {open && (
        <div className="card stack" style={{ gap: 10 }}>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {TABS.map((t) => (
              <button key={t.id} type="button" className={tab === t.id ? '' : 'secondary'} style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => openTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>

          {tab === 'text' ? (
            <>
              <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'EM_SOLENYA\nOrlando\nSpokijni | https://ссылка-на-фото.jpg'} style={{ fontFamily: 'monospace', fontSize: 13 }} />
              <p className="muted" style={{ fontSize: 12 }}>По одному нику в строке. Ссылка на фото после «|» необязательна.</p>
            </>
          ) : loading && !lists[tab] ? (
            <p className="muted">Загружаем…</p>
          ) : (
            <>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <input placeholder="Поиск по нику" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
                <button type="button" className="secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setSelected((prev) => { const next = new Map(prev); selectable.forEach((p) => next.set(p.key, p)); return next; })}>
                  Выбрать всех ({selectable.length})
                </button>
                <button type="button" className="secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setSelected(new Map())}>Снять всё</button>
              </div>
              <div style={{ maxHeight: 320, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 10 }}>
                {visible.map((p) => {
                  const taken = isTaken(p);
                  const preview = p.avatarUrl ?? p.discordAvatar ?? null;
                  return (
                    <label key={p.key} className="row" style={{ gap: 10, padding: '8px 12px', borderBottom: '1px solid var(--border)', opacity: taken ? 0.45 : 1, cursor: taken ? 'default' : 'pointer' }}>
                      <input type="checkbox" disabled={taken} checked={selected.has(p.key)} onChange={() => toggle(p)} style={{ width: 'auto' }} />
                      {preview ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={preview} alt="" style={{ width: 28, height: 28, borderRadius: '50%', objectFit: 'cover' }} />
                      ) : (
                        <span aria-hidden="true" style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--surface-raised)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12 }}>{p.name.charAt(0).toUpperCase()}</span>
                      )}
                      <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{p.name}</span>
                      <span className="muted" style={{ fontSize: 11 }}>{taken ? 'уже в номинации' : p.sources.join(' · ')}</span>
                    </label>
                  );
                })}
                {visible.length === 0 && <p className="muted" style={{ padding: 12 }}>{lists[tab] ? 'Никого не нашли.' : ''}</p>}
              </div>
            </>
          )}

          {error && <p className="error-text">{error}</p>}
          {result && <p className="muted">{result}</p>}
          {archive && <p className="muted" style={{ fontSize: 12 }}>Свободные места 1–3 расставятся по порядку выбора.</p>}

          <button type="button" disabled={busy || count === 0} onClick={submit} style={{ alignSelf: 'flex-start' }}>
            {busy ? progress ?? 'Добавляем…' : `Добавить выбранных (${count})`}
          </button>
        </div>
      )}
    </div>
  );
}
