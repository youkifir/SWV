import 'server-only';
import { createServerClient } from '@/lib/supabase/server';
import type { BgbFull, BgbMatch, BgbPlayer, BgbRound, BgbTeam, BgbTournament } from '@/lib/bgbTypes';

type Db = ReturnType<typeof createServerClient>;
type Row = Record<string, unknown>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

// ---------- загрузка турнира целиком ----------

export async function loadTournamentFull(db: Db, id: string, publishedOnly: boolean): Promise<BgbFull | null> {
  if (!isUuid(id)) return null;
  let q = db.from('bgb_tournaments').select('*').eq('id', id);
  if (publishedOnly) q = q.eq('is_published', true);
  const { data: tournament } = await q.maybeSingle();
  if (!tournament) return null;

  const [teamsRes, roundsRes] = await Promise.all([
    db.from('bgb_teams').select('*, bgb_players(*)').eq('tournament_id', id),
    db.from('bgb_rounds').select('*, bgb_matches(*)').eq('tournament_id', id),
  ]);

  const teams: BgbTeam[] = ((teamsRes.data ?? []) as Array<Omit<BgbTeam, 'players'> & { bgb_players: BgbPlayer[] }>)
    .map(({ bgb_players, ...t }) => ({
      ...t,
      players: [...(bgb_players ?? [])].sort((a, b) => a.sort_order - b.sort_order),
    }))
    .sort((a, b) => a.sort_order - b.sort_order);

  const rounds: BgbRound[] = ((roundsRes.data ?? []) as Array<Omit<BgbRound, 'matches'> & { bgb_matches: BgbMatch[] }>)
    .map(({ bgb_matches, ...r }) => ({
      ...r,
      matches: [...(bgb_matches ?? [])].sort((a, b) => a.position - b.position),
    }))
    .sort((a, b) => a.sort_order - b.sort_order);

  return { tournament: tournament as BgbTournament, teams, rounds };
}

// ---------- валидаторы полей (бросают Error с понятным текстом) ----------

type V = (v: unknown) => unknown;

const str = (label: string, max: number): V => (v) => {
  if (typeof v !== 'string' || !v.trim() || v.trim().length > max) throw new Error(`${label}: от 1 до ${max} символов`);
  return v.trim();
};
const optStr = (label: string, max: number): V => (v) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'string' || v.trim().length > max) throw new Error(`${label}: не длиннее ${max} символов`);
  return v.trim() || null;
};
const optUrl: V = (v) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'string' || v.length > 1000 || !/^https?:\/\/\S+$/i.test(v)) throw new Error('Ссылка должна начинаться с http(s)://');
  return v;
};
const optDate: V = (v) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error('Дата в формате ГГГГ-ММ-ДД');
  return v;
};
const int = (label: string, min: number, max: number): V => (v) => {
  const n = Number(v);
  if (v === null || v === '' || !Number.isInteger(n) || n < min || n > max) throw new Error(`${label}: целое от ${min} до ${max}`);
  return n;
};
const optInt = (label: string, min: number, max: number): V => (v) => {
  if (v === null || v === undefined || v === '') return null;
  return int(label, min, max)(v);
};
const bool: V = (v) => Boolean(v);
const optSlot: V = (v) => {
  if (v === null || v === undefined || v === '') return null;
  if (v !== 'a' && v !== 'b') throw new Error('Сторона матча: A или B');
  return v;
};
const oneOf = (label: string, list: string[]): V => (v) => {
  if (typeof v !== 'string' || !list.includes(v)) throw new Error(`${label}: недопустимое значение`);
  return v;
};
const uuid: V = (v) => {
  if (!isUuid(v)) throw new Error('Некорректный идентификатор');
  return v;
};
const optUuid: V = (v) => {
  if (v === null || v === undefined || v === '') return null;
  return uuid(v);
};

// ---------- описание ресурсов для общего CRUD ----------

export type Resource = {
  table: string;
  parents: Record<string, V>; // задаются только при создании
  required: string[]; // обязательные при создании
  fields: Record<string, V>; // можно менять
  autoOrder?: { column: string; scope: string }; // автоматический порядковый номер внутри родителя
};

export const RESOURCES: Record<string, Resource> = {
  tournaments: {
    table: 'bgb_tournaments',
    parents: {},
    required: ['title'],
    fields: {
      title: str('Название', 120),
      description: optStr('Описание', 5000),
      game: optStr('Игра', 60),
      start_date: optDate,
      entry_fee: optStr('Взнос', 80),
      prize_pool: optStr('Призовой фонд', 120),
      banner_url: optUrl,
      status: oneOf('Статус', ['upcoming', 'live', 'finished']),
      is_published: bool,
    },
  },
  teams: {
    table: 'bgb_teams',
    parents: { tournament_id: uuid },
    required: ['name'],
    fields: { name: str('Название команды', 60), logo_url: optUrl, place: optInt('Место', 1, 64), sort_order: int('Порядок', 0, 9999) },
    autoOrder: { column: 'sort_order', scope: 'tournament_id' },
  },
  players: {
    table: 'bgb_players',
    parents: { team_id: uuid },
    required: ['nickname'],
    fields: { nickname: str('Ник', 60), role: optStr('Роль', 40), is_captain: bool, sort_order: int('Порядок', 0, 9999), dota_player_id: optUuid },
    autoOrder: { column: 'sort_order', scope: 'team_id' },
  },
  rounds: {
    table: 'bgb_rounds',
    parents: { tournament_id: uuid },
    required: ['title'],
    fields: { stage: str('Стадия', 60), title: str('Название раунда', 80), sort_order: int('Порядок', 0, 9999) },
    autoOrder: { column: 'sort_order', scope: 'tournament_id' },
  },
  matches: {
    table: 'bgb_matches',
    parents: { round_id: uuid, tournament_id: uuid },
    required: [],
    fields: {
      position: int('Позиция', 0, 9999),
      team_a_id: optUuid,
      team_b_id: optUuid,
      label_a: optStr('Подпись', 60),
      label_b: optStr('Подпись', 60),
      score_a: optInt('Счёт', 0, 999),
      score_b: optInt('Счёт', 0, 999),
      winner_id: optUuid,
      status: oneOf('Статус матча', ['scheduled', 'live', 'finished']),
      note: optStr('Заметка', 100),
      next_match_id: optUuid,
      next_slot: optSlot,
      loser_next_match_id: optUuid,
      loser_next_slot: optSlot,
    },
    autoOrder: { column: 'position', scope: 'round_id' },
  },
};

export function buildInsert(def: Resource, body: Row): Row {
  const row: Row = {};
  for (const [k, v] of Object.entries(def.parents)) row[k] = v(body[k]);
  for (const k of def.required) if (body[k] === undefined) throw new Error(`Не заполнено поле «${k}»`);
  for (const [k, v] of Object.entries(def.fields)) if (body[k] !== undefined) row[k] = v(body[k]);
  return row;
}

export function buildUpdate(def: Resource, body: Row): Row {
  const row: Row = {};
  for (const [k, v] of Object.entries(def.fields)) if (body[k] !== undefined) row[k] = v(body[k]);
  return row;
}
