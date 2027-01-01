'use client';

import { useEffect, useState } from 'react';
import CodeGenerator from '@/components/admin/CodeGenerator';
import PeopleCodes from '@/components/admin/PeopleCodes';
import { adminFetch } from '@/lib/adminFetch';
import type { VoterCode } from '@/lib/types';

export default function AdminCodesPage() {
  const [codes, setCodes] = useState<VoterCode[]>([]);
  const [uncovered, setUncovered] = useState<{ personId: string; name: string }[]>([]);
  const [seasonId, setSeasonId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Первая загрузка показывает «Загружаем…», дальнейшие обновления идут тихо, без мигания страницы
  async function load() {
    const data = await adminFetch('/api/admin/codes', 'GET');
    if (data.ok) {
      setCodes(data.codes);
      setSeasonId(data.seasonId);
      setUncovered(data.uncovered ?? []);
    } else setError(data.error ?? 'Не удалось загрузить коды');
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleDelete(id: string) {
    setCodes((prev) => prev.filter((c) => c.id !== id)); // сразу убираем из списка
    const data = await adminFetch('/api/admin/codes', 'DELETE', { id });
    if (!data.ok) {
      setError(data.error ?? 'Не удалось удалить код');
      load();
    }
  }

  async function deleteAll(includeUsed: boolean) {
    if (!seasonId) return;
    const usedCount = codes.filter((c) => c.is_used).length;
    if (includeUsed) {
      const typed = window.prompt(
        `Будут удалены ВСЕ коды сезона (${codes.length}), включая использованные, а вместе с ними и голоса по ним (${usedCount} кодов). Это необратимо.\n\nДля подтверждения введите УДАЛИТЬ`
      );
      if (typed?.trim().toUpperCase() !== 'УДАЛИТЬ') return;
    } else if (!confirm(`Удалить все неиспользованные коды (${codes.length - usedCount})? Использованные и голоса останутся.`)) return;

    setBusy(true);
    setError(null);
    const data = await adminFetch('/api/admin/codes', 'DELETE', { all: true, seasonId, includeUsed });
    if (!data.ok) setError(data.error ?? 'Не удалось удалить коды');
    else {
      setCodes((prev) => (includeUsed ? [] : prev.filter((c) => c.is_used)));
      setMessage(`Удалено кодов: ${data.deleted}`);
      setTimeout(() => setMessage(null), 4000);
      load();
    }
    setBusy(false);
  }

  function copyUnused() {
    const lines = codes.filter((c) => !c.is_used).map((c) => (c.label ? `${c.label} — ${c.code}` : c.code));
    navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const usedCount = codes.filter((c) => c.is_used).length;
  const unusedCount = codes.length - usedCount;
  const shown = codes.filter((c) => `${c.code} ${c.label ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="stack" style={{ gap: 24 }}>
      <div>
        <h1 style={{ fontSize: 28 }}>Коды голосующих</h1>
        <p className="muted">{usedCount} / {codes.length} уже использовано в этом сезоне.</p>
      </div>

      {!loading && !seasonId && (
        <div className="card">
          <p>Сначала нужно открыть сезон, чтобы генерировать коды.</p>
        </div>
      )}

      {seasonId && <PeopleCodes seasonId={seasonId} uncovered={uncovered} onCreated={load} />}
      {seasonId && <CodeGenerator seasonId={seasonId} onGenerated={load} />}

      {error && <p className="error-text">{error}</p>}
      {message && <p className="muted">{message}</p>}

      {codes.length > 0 && (
        <div className="card stack" style={{ gap: 10 }}>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button className="secondary" onClick={copyUnused}>{copied ? 'Скопировано' : `Скопировать неиспользованные (${unusedCount})`}</button>
            <button className="danger" disabled={busy || unusedCount === 0} onClick={() => deleteAll(false)}>Удалить все неиспользованные ({unusedCount})</button>
            <button className="danger" disabled={busy} onClick={() => deleteAll(true)}>Удалить вообще все коды…</button>
          </div>
          <input placeholder="Поиск по нику или коду" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      )}

      {loading ? (
        <p className="muted">Загружаем…</p>
      ) : (
        <div className="card" style={{ padding: 0 }}>
          {shown.map((code) => (
            <div key={code.id} className="spread" style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', gap: 8, flexWrap: 'wrap' }}>
              <div className="row" style={{ flexWrap: 'wrap' }}>
                <code style={{ letterSpacing: 1, fontWeight: 500 }}>{code.code}</code>
                {code.label && <span className="muted" style={{ overflowWrap: 'anywhere' }}>{code.label}</span>}
                {code.label && !code.person_id && <span className="pill" title="Код не связан с человеком, проверка «за себя нельзя» для него не работает">без привязки</span>}
              </div>
              <div className="row">
                <span className={`pill ${code.is_used ? '' : 'accent'}`}>{code.is_used ? 'использован' : 'свободен'}</span>
                {!code.is_used && (
                  <button className="danger" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => handleDelete(code.id)}>Удалить</button>
                )}
              </div>
            </div>
          ))}
          {shown.length === 0 && seasonId && (
            <p className="muted" style={{ padding: 20 }}>{codes.length === 0 ? 'Кодов пока нет — создайте их выше.' : 'Ничего не найдено.'}</p>
          )}
        </div>
      )}
    </div>
  );
}
