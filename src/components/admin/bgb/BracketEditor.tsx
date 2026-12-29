'use client';

import { useState } from 'react';
import { bgbApi } from '@/lib/bgbAdmin';
import type { BgbMatch, BgbRound, BgbTeam } from '@/lib/bgbTypes';

type Props = { tournamentId: string; rounds: BgbRound[]; teams: BgbTeam[]; onChanged: () => void };

function MatchRow({ match, teams, targets, onChanged }: { match: BgbMatch; teams: BgbTeam[]; targets: { id: string; label: string }[]; onChanged: () => void }) {
  const [error, setError] = useState<string | null>(null);

  async function commit(patch: Record<string, unknown>) {
    const data = await bgbApi('matches', 'PATCH', { id: match.id, ...patch });
    setError(data.ok ? null : data.error ?? 'Не удалось сохранить');
    onChanged();
  }
  async function remove() {
    if (!confirm('Удалить этот матч?')) return;
    await bgbApi('matches', 'DELETE', { id: match.id });
    onChanged();
  }

  const teamA = teams.find((t) => t.id === match.team_a_id);
  const teamB = teams.find((t) => t.id === match.team_b_id);
  const teamOptions = (
    <>
      <option value="">— не выбрана —</option>
      {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
    </>
  );
  const score = (side: 'a' | 'b') => {
    const current = side === 'a' ? match.score_a : match.score_b;
    const field = side === 'a' ? 'score_a' : 'score_b';
    return (
      <span className="row" style={{ gap: 4 }}>
      <button type="button" className="secondary" aria-label="Минус один" disabled={!current} style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => commit({ [field]: Math.max(0, (current ?? 0) - 1) })}>−</button>
      <input
        type="number"
        min={0}
        aria-label={`Счёт ${side === 'a' ? 'первой' : 'второй'} команды`}
        defaultValue={current ?? ''}
        key={`${side}${match.id}${current}`}
        style={{ width: 64, textAlign: 'center' }}
        onBlur={(e) => {
          const next = e.target.value === '' ? null : Number(e.target.value);
          if (next !== current) commit(side === 'a' ? { score_a: next } : { score_b: next });
        }}
      />
      <button type="button" className="secondary" aria-label="Плюс один" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => commit({ [field]: (current ?? 0) + 1 })}>+1</button>
      </span>
    );
  };
  const text = (field: 'label_a' | 'label_b' | 'note', placeholder: string) => (
    <input
      defaultValue={match[field] ?? ''}
      key={`${field}${match.id}${match[field]}`}
      placeholder={placeholder}
      style={{ flex: 1, minWidth: 140 }}
      onBlur={(e) => {
        if (e.target.value.trim() !== (match[field] ?? '')) commit({ [field]: e.target.value });
      }}
    />
  );

  return (
    <div className="stack" style={{ gap: 8, padding: 12, border: '1px solid var(--border)', borderRadius: 10 }}>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <select aria-label="Команда A" value={match.team_a_id ?? ''} onChange={(e) => commit({ team_a_id: e.target.value || null })} style={{ flex: 1, minWidth: 140 }}>{teamOptions}</select>
        {score('a')}
        <span className="muted">:</span>
        {score('b')}
        <select aria-label="Команда B" value={match.team_b_id ?? ''} onChange={(e) => commit({ team_b_id: e.target.value || null })} style={{ flex: 1, minWidth: 140 }}>{teamOptions}</select>
      </div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {text('label_a', 'Подпись A (если команды нет)')}
        {text('label_b', 'Подпись B (если команды нет)')}
        {text('note', 'Заметка: время, формат bo3…')}
      </div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <span className={match.status === 'live' ? 'live-badge' : 'pill'}>
          {match.status === 'live' ? 'LIVE — идёт' : match.status === 'finished' ? 'Завершён' : 'Не начался'}
        </span>
        {match.status === 'scheduled' && <button style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => commit({ status: 'live' })}>Начать матч</button>}
        {match.status === 'live' && <button style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => commit({ status: 'finished' })}>Завершить матч</button>}
        {match.status === 'finished' && <button className="secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => commit({ status: 'live' })}>Вернуть в игру</button>}
        {match.status !== 'scheduled' && <button className="secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => commit({ status: 'scheduled', score_a: null, score_b: null })}>Сбросить</button>}
      </div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <select aria-label="Победитель" value={match.winner_id ?? ''} onChange={(e) => commit({ winner_id: e.target.value || null })}>
          <option value="">Победитель выбирается кнопкой «Завершить матч»</option>
          {teamA && <option value={teamA.id}>{teamA.name}</option>}
          {teamB && <option value={teamB.id}>{teamB.name}</option>}
        </select>
        <button className="danger" style={{ padding: '6px 12px', fontSize: 12 }} onClick={remove}>Удалить матч</button>
        {match.next_match_id && <span className="muted" style={{ fontSize: 12 }}>{match.loser_next_match_id ? 'победитель и проигравший переходят дальше сами' : 'победитель переходит дальше сам'}</span>}
      </div>
      <details>
        <summary className="muted" style={{ cursor: 'pointer', fontSize: 13 }}>Связи: куда идут команды</summary>
        <div className="stack" style={{ gap: 8, marginTop: 8 }}>
          {([['Победитель идёт в', 'next_match_id', 'next_slot'], ['Проигравший идёт в', 'loser_next_match_id', 'loser_next_slot']] as const).map(([label, idKey, slotKey]) => {
            const current = match[idKey] && match[slotKey] ? `${match[idKey]}:${match[slotKey]}` : '';
            return (
              <label key={idKey} className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                <span style={{ minWidth: 140 }}>{label}</span>
                <select
                  value={current}
                  style={{ flex: 1, minWidth: 220 }}
                  onChange={(e) => {
                    const [id, slot] = e.target.value.split(':');
                    commit(e.target.value ? { [idKey]: id, [slotKey]: slot } : { [idKey]: null, [slotKey]: null });
                  }}
                >
                  <option value="">никуда</option>
                  {targets.flatMap((t) => (['a', 'b'] as const).map((sl) => (
                    <option key={`${t.id}${sl}`} value={`${t.id}:${sl}`}>{t.label} — сторона {sl === 'a' ? 'A' : 'B'}</option>
                  )))}
                </select>
              </label>
            );
          })}
        </div>
      </details>
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}

function RoundBlock({ round, index, total, teams, tournamentId, allRounds, onChanged }: {
  round: BgbRound; index: number; total: number; teams: BgbTeam[]; tournamentId: string; allRounds: BgbRound[]; onChanged: () => void;
}) {
  const targets = allRounds.flatMap((r) => r.matches.map((m) => ({ id: m.id, label: `${r.title} · матч ${m.position + 1}` })));
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(total <= 3);

  async function patch(body: Record<string, unknown>) {
    const data = await bgbApi('rounds', 'PATCH', { id: round.id, ...body });
    setError(data.ok ? null : data.error ?? 'Не удалось сохранить');
    onChanged();
  }
  async function remove() {
    if (!confirm(`Удалить раунд «${round.title}» вместе с матчами?`)) return;
    await bgbApi('rounds', 'DELETE', { id: round.id });
    onChanged();
  }
  async function move(delta: -1 | 1) {
    const order = [...allRounds];
    const j = index + delta;
    [order[index], order[j]] = [order[j], order[index]];
    await Promise.all(order.map((r, i) => bgbApi('rounds', 'PATCH', { id: r.id, sort_order: i })));
    onChanged();
  }
  async function addMatch() {
    const data = await bgbApi('matches', 'POST', { round_id: round.id, tournament_id: tournamentId });
    if (!data.ok) setError(data.error ?? 'Не удалось добавить матч');
    onChanged();
  }

  return (
    <div className="card stack" style={{ gap: 12 }}>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        <input
          defaultValue={round.stage}
          key={`s${round.id}${round.stage}`}
          aria-label="Стадия"
          placeholder="Стадия (Плей-офф, Верхняя сетка…)"
          style={{ flex: 1, minWidth: 150 }}
          onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== round.stage && patch({ stage: e.target.value })}
        />
        <input
          defaultValue={round.title}
          key={`t${round.id}${round.title}`}
          aria-label="Название раунда"
          placeholder="Раунд (Полуфинал…)"
          style={{ flex: 1, minWidth: 150 }}
          onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== round.title && patch({ title: e.target.value })}
        />
        <button className="secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setOpen(!open)}>{open ? 'Свернуть' : `Матчи (${round.matches.length})`}</button>
        <button className="secondary" disabled={index === 0} style={{ padding: '6px 10px' }} onClick={() => move(-1)} aria-label="Раньше">↑</button>
        <button className="secondary" disabled={index === total - 1} style={{ padding: '6px 10px' }} onClick={() => move(1)} aria-label="Позже">↓</button>
        <button className="danger" style={{ padding: '6px 12px', fontSize: 12 }} onClick={remove}>Удалить раунд</button>
      </div>
      {open && round.matches.map((m) => <MatchRow key={m.id} match={m} teams={teams} targets={targets.filter((t) => t.id !== m.id)} onChanged={onChanged} />)}
      {open && <button className="secondary" style={{ alignSelf: 'flex-start', padding: '6px 12px', fontSize: 12 }} onClick={addMatch}>Добавить матч</button>}
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}

export default function BracketEditor({ tournamentId, rounds, teams, onChanged }: Props) {
  const [size, setSize] = useState(Math.max(3, Math.min(32, teams.length || 8)));
  const [format, setFormat] = useState<'single' | 'double' | 'bgb10'>('single');
  const [stage, setStage] = useState('Плей-офф');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate(keepUpper = false) {
    const question = keepUpper
      ? 'Нижняя сетка и гранд-финал будут созданы заново (их результаты сбросятся). Верхняя сетка и её результаты сохранятся, проигравшие автоматически займут места. Продолжить?'
      : 'Созданные ранее раунды сетки будут заменены новой сеткой. Продолжить?';
    if ((keepUpper || rounds.some((r) => ['Плей-офф', 'Верхняя сетка', 'Нижняя сетка', 'Гранд-финал'].includes(r.stage))) && !confirm(question)) return;
    setBusy(true);
    const data = await bgbApi('generate', 'POST', { tournamentId, size, format, keepUpper });
    setError(data.ok ? null : data.error ?? 'Не удалось создать сетку');
    setBusy(false);
    onChanged();
  }
  async function addRound(e: React.FormEvent) {
    e.preventDefault();
    const data = await bgbApi('rounds', 'POST', { tournament_id: tournamentId, stage, title });
    if (!data.ok) return setError(data.error ?? 'Не удалось добавить раунд');
    setTitle('');
    setError(null);
    onChanged();
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <h2 style={{ fontSize: 20 }}>Турнирная сетка</h2>
      <div className="card stack" style={{ gap: 10 }}>
        <p className="muted">
          Быстрый старт: укажите число участников (любое, например 10) — раунды и матчи появятся сами, команды расставятся по порядку,
          а победители и проигравшие будут переходить дальше. При нечётном числе одна команда проходит раунд без матча.
          Команд в турнире сейчас: {teams.length}. Потом всё можно поправить вручную ниже, включая связи матчей.
        </p>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <select aria-label="Формат сетки" value={format} onChange={(e) => setFormat(e.target.value as 'single' | 'double' | 'bgb10')}>
            <option value="single">Одна сетка (проигравший вылетает)</option>
            <option value="double">Верхняя и нижняя сетка</option>
            <option value="bgb10">Как на картинке BGB Cup (ровно 10 команд)</option>
          </select>
          {format !== 'bgb10' && <label className="row" style={{ gap: 8 }}>
            Участников
            <input type="number" min={format === 'double' ? 3 : 2} max={32} value={size} onChange={(e) => setSize(Number(e.target.value))} style={{ width: 80 }} />
          </label>}
          <button disabled={busy} onClick={() => generate()}>{busy ? 'Создаём…' : 'Создать сетку'}</button>
          {format === 'bgb10' && (
            <button className="secondary" disabled={busy} onClick={() => generate(true)}>Перестроить только нижнюю сетку</button>
          )}
        </div>
        <form onSubmit={addRound} className="row" style={{ flexWrap: 'wrap', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
          <input value={stage} onChange={(e) => setStage(e.target.value)} placeholder="Стадия" style={{ flex: 1, minWidth: 140 }} />
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Название раунда" style={{ flex: 1, minWidth: 140 }} />
          <button type="submit" className="secondary" disabled={!stage.trim() || !title.trim()}>Добавить раунд вручную</button>
        </form>
        {error && <p className="error-text">{error}</p>}
      </div>

      {rounds.map((round, i) => (
        <RoundBlock key={round.id} round={round} index={i} total={rounds.length} teams={teams} tournamentId={tournamentId} allRounds={rounds} onChanged={onChanged} />
      ))}
      {rounds.length === 0 && <p className="muted">Сетки пока нет.</p>}
    </div>
  );
}
