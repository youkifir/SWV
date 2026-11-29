export type BgbStatus = 'upcoming' | 'live' | 'finished';

export const BGB_STATUS_LABEL: Record<BgbStatus, string> = {
  upcoming: 'Скоро',
  live: 'Идёт',
  finished: 'Завершён',
};

export type BgbTournament = {
  id: string;
  title: string;
  description: string | null;
  game: string | null;
  start_date: string | null;
  entry_fee: string | null;
  prize_pool: string | null;
  banner_url: string | null;
  status: BgbStatus;
  is_published: boolean;
  created_at: string;
};

export type BgbPlayer = {
  id: string;
  team_id: string;
  nickname: string;
  role: string | null;
  is_captain: boolean;
  sort_order: number;
};

export type BgbTeam = {
  id: string;
  tournament_id: string;
  name: string;
  logo_url: string | null;
  place: number | null;
  sort_order: number;
  players: BgbPlayer[];
};

export type BgbMatch = {
  id: string;
  round_id: string;
  tournament_id: string;
  position: number;
  team_a_id: string | null;
  team_b_id: string | null;
  label_a: string | null;
  label_b: string | null;
  score_a: number | null;
  score_b: number | null;
  winner_id: string | null;
  note: string | null;
  next_match_id: string | null;
  next_slot: 'a' | 'b' | null;
};

export type BgbRound = {
  id: string;
  tournament_id: string;
  stage: string;
  title: string;
  sort_order: number;
  matches: BgbMatch[];
};

export type BgbFull = { tournament: BgbTournament; teams: BgbTeam[]; rounds: BgbRound[] };

export type BgbListItem = BgbTournament & { winner: { name: string; logo_url: string | null } | null };
