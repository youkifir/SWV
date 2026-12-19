'use client';

import { useState } from 'react';
import ImagePicker from '@/components/admin/ImagePicker';
import TeamLogo from '@/components/bgb/TeamLogo';
import { bgbApi } from '@/lib/bgbAdmin';
import type { BgbPlayer, BgbTeam, DotaOption } from '@/lib/bgbTypes';

type Props = { tournamentId: string; teams: BgbTeam[]; dotaPlayers: DotaOption[]; onChanged: () => void };

function DotaSelect({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: DotaOption[] }) {
  return (
    <select aria-label="Игрок из рейтинга Dota" value={value} onChange={(e) => onChange(e.target.value)} style={{ flex: 1, minWidth: 170 }}>
      <option value="">Dota: без привязки</option>
      {options.map((o) => <option key={o.id} value={o.id}>Dota: {o.name}</option>)}
    </select>
  );
}

function PlayerRow({ player, dotaPlayers, onChanged }: { player: BgbPlayer; dotaPlayers: DotaOption[]; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [nick, setNick] = useState(player.nickname);
  const [role, setRole] = useState(player.role ?? '');
  const [captain, setCaptain] = useState(player.is_captain);
  const [dotaId, setDotaId] = useState(player.dota_player_id ?? '');
  const [error, setError] = useState<string | null>(null);

  async function save() {
    const data = await bgbApi('players', 'PATCH', { id: player.id, nickname: nick, role, is_captain: captain, dota_player_id: dotaId || null });
    if (!data.ok) return setError(data.error ?? 'Не удалось сохранить');
    setEditing(false);
    setError(null);
    onChanged();
  }
  async function remove() {
    if (!confirm(`Убрать игрока «${player.nickname}»?`)) return;
    await bgbApi('players', 'DELETE', { id: player.id });
    onChanged();
  }

  if (editing) {
    return (
      <div className="stack" style={{ gap: 6 }}>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <input value={nick} onChange={(e) => setNick(e.target.value)} placeholder="Ник" style={{ flex: 1, minWidth: 120 }} />
          <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Роль / позиция" style={{ flex: 1, minWidth: 120 }} />
          <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={captain} onChange={(e) => setCaptain(e.target.checked)} style={{ width: 'auto' }} />Капитан</label>
        </div>
        <DotaSelect value={dotaId} onChange={setDotaId} options={dotaPlayers} />
        <div className="row">
          <button style={{ padding: '6px 12px', fontSize: 12 }} onClick={save}>Сохранить</button>
          <button className="secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => { setEditing(false); setNick(player.nickname); setRole(player.role ?? ''); setCaptain(player.is_captain); setDotaId(player.dota_player_id ?? ''); }}>Отмена</button>
        </div>
        {error && <p className="error-text">{error}</p>}
      </div>
    );
  }
  return (
    <div className="spread" style={{ gap: 8 }}>
      <span style={{ overflowWrap: 'anywhere' }}>
        {player.is_captain && <span style={{ color: 'var(--accent)' }}>(к) </span>}
        {player.nickname}
        {player.role && <span className="muted"> · {player.role}</span>}
        {player.dota_player_id && <span className="pill" style={{ marginLeft: 8, fontSize: 11 }}>Dota: {dotaPlayers.find((d) => d.id === player.dota_player_id)?.name ?? 'привязан'}</span>}
      </span>
      <span className="row" style={{ flexShrink: 0 }}>
        <button className="secondary" style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setEditing(true)}>Изм.</button>
        <button className="danger" style={{ padding: '4px 10px', fontSize: 12 }} onClick={remove}>Убрать</button>
      </span>
    </div>
  );
}

function TeamCard({ team, dotaPlayers, onChanged }: { team: BgbTeam; dotaPlayers: DotaOption[]; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(team.name);
  const [logo, setLogo] = useState<string | null>(team.logo_url);
  const [error, setError] = useState<string | null>(null);
  const [nick, setNick] = useState('');
  const [role, setRole] = useState('');
  const [captain, setCaptain] = useState(false);
  const [newDotaId, setNewDotaId] = useState('');

  async function save() {
    const data = await bgbApi('teams', 'PATCH', { id: team.id, name, logo_url: logo });
    if (!data.ok) return setError(data.error ?? 'Не удалось сохранить');
    setEditing(false);
    setError(null);
    onChanged();
  }
  async function setPlace(value: string) {
    const data = await bgbApi('teams', 'PATCH', { id: team.id, place: value === '' ? null : Number(value) });
    if (!data.ok) setError(data.error ?? 'Не удалось сохранить место');
    onChanged();
  }
  async function remove() {
    if (!confirm(`Удалить команду «${team.name}» с составом? Из сетки она тоже уберётся.`)) return;
    await bgbApi('teams', 'DELETE', { id: team.id });
    onChanged();
  }
  async function addPlayer(e: React.FormEvent) {
    e.preventDefault();
    if (!nick.trim()) return;
    const data = await bgbApi('players', 'POST', { team_id: team.id, nickname: nick, role, is_captain: captain, dota_player_id: newDotaId || null });
    if (!data.ok) return setError(data.error ?? 'Не удалось добавить');
    setNick('');
    setRole('');
    setCaptain(false);
    setNewDotaId('');
    setError(null);
    onChanged();
  }

  return (
    <div className="card stack" style={{ gap: 12 }}>
      {editing ? (
        <div className="stack" style={{ gap: 8 }}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Название команды" />
          <ImagePicker label="Логотип команды" value={logo} onChange={setLogo} />
          <div className="row">
            <button disabled={!name.trim()} onClick={save}>Сохранить</button>
            <button className="secondary" onClick={() => { setEditing(false); setName(team.name); setLogo(team.logo_url); }}>Отмена</button>
          </div>
        </div>
      ) : (
        <div className="spread" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 12, minWidth: 0 }}>
            <TeamLogo name={team.name} url={team.logo_url} size={44} />
            <strong style={{ overflowWrap: 'anywhere', fontSize: 18 }}>{team.name}</strong>
          </div>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <select aria-label="Итоговое место" value={team.place ?? ''} onChange={(e) => setPlace(e.target.value)}>
              <option value="">место —</option>
              {Array.from({ length: 16 }, (_, i) => i + 1).map((p) => <option key={p} value={p}>{p} место</option>)}
            </select>
            <button className="secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setEditing(true)}>Изменить</button>
            <button className="danger" style={{ padding: '6px 12px', fontSize: 12 }} onClick={remove}>Удалить</button>
          </div>
        </div>
      )}

      <div className="stack" style={{ gap: 8, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
        {team.players.map((p) => <PlayerRow key={`${p.id}${p.nickname}${p.role}${p.is_captain}${p.dota_player_id}`} player={p} dotaPlayers={dotaPlayers} onChanged={onChanged} />)}
        {team.players.length === 0 && <p className="muted">Состав пока пуст.</p>}
        <form onSubmit={addPlayer} className="row" style={{ flexWrap: 'wrap' }}>
          <input value={nick} onChange={(e) => setNick(e.target.value)} placeholder="Ник игрока" style={{ flex: 1, minWidth: 130 }} />
          <input value={role} onChange={(e) => setRole(e.target.value)} placeholder="Роль (необязательно)" style={{ flex: 1, minWidth: 130 }} />
          <label className="row" style={{ gap: 6 }}><input type="checkbox" checked={captain} onChange={(e) => setCaptain(e.target.checked)} style={{ width: 'auto' }} />Капитан</label>
          <DotaSelect value={newDotaId} onChange={(v) => { setNewDotaId(v); if (v && !nick.trim()) setNick(dotaPlayers.find((d) => d.id === v)?.name ?? ''); }} options={dotaPlayers} />
          <button type="submit" disabled={!nick.trim()} style={{ padding: '8px 14px' }}>Добавить</button>
        </form>
      </div>
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}

export default function TeamsEditor({ tournamentId, teams, dotaPlayers, onChanged }: Props) {
  const [bulk, setBulk] = useState('');
  const [showBulk, setShowBulk] = useState(false);
  const [bulkMsg, setBulkMsg] = useState<{ text: string; error: boolean } | null>(null);

  async function addBulk() {
    const data = await bgbApi('bulk-teams', 'POST', { tournamentId, text: bulk });
    if (!data.ok) return setBulkMsg({ text: data.error ?? 'Не удалось добавить', error: true });
    setBulkMsg({ text: `Добавлено команд: ${data.teams}, игроков: ${data.players}`, error: false });
    setBulk('');
    onChanged();
  }

  const [name, setName] = useState('');
  const [logo, setLogo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addTeam(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const data = await bgbApi('teams', 'POST', { tournament_id: tournamentId, name, logo_url: logo });
    if (!data.ok) setError(data.error ?? 'Не удалось добавить');
    else {
      setName('');
      setLogo(null);
      setError(null);
      onChanged();
    }
    setBusy(false);
  }

  return (
    <div className="stack" style={{ gap: 16 }}>
      <h2 style={{ fontSize: 20 }}>Команды и составы</h2>
      <form onSubmit={addTeam} className="card stack" style={{ gap: 8 }}>
        <input placeholder="Название новой команды" value={name} onChange={(e) => setName(e.target.value)} />
        <ImagePicker label="Логотип (необязательно)" value={logo} onChange={setLogo} />
        {error && <p className="error-text">{error}</p>}
        <button type="submit" disabled={busy || !name.trim()} style={{ alignSelf: 'flex-start' }}>Добавить команду</button>
      </form>
      <div className="card stack" style={{ gap: 8 }}>
        <button type="button" className="secondary" onClick={() => setShowBulk(!showBulk)} style={{ alignSelf: 'flex-start', padding: '6px 12px', fontSize: 12 }}>
          {showBulk ? 'Скрыть быстрый ввод' : 'Быстро добавить список участников'}
        </button>
        {showBulk && (
          <>
            <textarea rows={6} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'Соло-участники — просто ники:\nEM_SOLENYA\nOrlando\nSpokijni\nMihanko\n\nКоманды:\nBeer Team | *Капитан, Игрок2, Игрок3'} style={{ fontFamily: 'monospace', fontSize: 13 }} />
            <p className="muted" style={{ fontSize: 12 }}>Строка без «|» — соло-участник (команда из одного человека). Через «|» — состав через запятую, звёздочка перед ником — капитан. Логотипы добавляются потом.</p>
            <button type="button" disabled={!bulk.trim()} onClick={addBulk} style={{ alignSelf: 'flex-start' }}>Добавить список</button>
            {bulkMsg && <p className={bulkMsg.error ? 'error-text' : 'muted'}>{bulkMsg.text}</p>}
          </>
        )}
      </div>
      {teams.map((team) => <TeamCard key={`${team.id}${team.name}${team.logo_url}`} team={team} dotaPlayers={dotaPlayers} onChanged={onChanged} />)}
      {teams.length === 0 && <p className="muted">Команд пока нет.</p>}
    </div>
  );
}
