-- Миграция 007: нижняя сетка (double elimination) и связь игроков BGB с рейтингом Dota.
-- Выполнить в Supabase SQL Editor после migration_006_bgb.sql.

-- Куда уходит ПРОИГРАВШИЙ матча (нижняя сетка)
alter table bgb_matches add column if not exists loser_next_match_id uuid references bgb_matches(id) on delete set null;
alter table bgb_matches add column if not exists loser_next_slot text check (loser_next_slot in ('a', 'b'));

-- Связь игрока турнира с игроком из таблицы Dota (чтобы показывать ранг)
alter table bgb_players add column if not exists dota_player_id uuid references dota_players(id) on delete set null;
