// Типы, отражающие таблицы из supabase/schema.sql

export type Season = {
  id: string;
  label: string;
  is_current: boolean;
  voting_deadline: string | null;
  results_published: boolean;
  is_archive?: boolean;
};

export type Nomination = {
  id: string;
  season_id: string;
  title: string;
  description: string | null;
  cover_image_url: string | null;
  sort_order: number;
  is_active: boolean;
  results_published?: boolean;
};

export type Nominee = {
  id: string;
  nomination_id: string;
  name: string;
  avatar_url: string | null;
  sort_order: number;
  place?: number | null;
  archive_votes?: number | null;
  person_id?: string | null;
};

export type VoterCode = {
  id: string;
  season_id: string;
  code: string;
  label: string | null;
  is_used: boolean;
  used_at: string | null;
  person_id?: string | null;
};

export type Vote = {
  id: string;
  code_id: string;
  nomination_id: string;
  nominee_id: string;
};

export type NominationResult = {
  nomination: Nomination;
  standings: { nominee: Nominee; voteCount: number }[]; // отсортировано по убыванию
  archive?: boolean; // архивный сезон: места заданы вручную, голоса могут быть неизвестны
};

export type ContentStatus = 'published' | 'pending' | 'rejected';

export type IcebergEntry = {
  id: string;
  level: number;
  title: string;
  description: string | null;
  status: ContentStatus;
};

export type HistoryEvent = {
  id: string;
  event_date: string;
  title: string;
  description: string | null;
  image_url: string | null;
  status: ContentStatus;
};
