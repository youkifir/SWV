-- Миграция 008: статус матча (запланирован / идёт / завершён) — чтобы на сайте был виден текущий счёт.
alter table bgb_matches add column if not exists status text not null default 'scheduled'
  check (status in ('scheduled', 'live', 'finished'));

-- Уже сыгранные матчи считаем завершёнными, матчи со счётом без победителя — идущими
update bgb_matches set status = 'finished' where winner_id is not null;
update bgb_matches set status = 'live' where winner_id is null and (score_a is not null or score_b is not null);
