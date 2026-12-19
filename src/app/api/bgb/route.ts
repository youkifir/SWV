import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { loadTournamentFull } from '@/lib/bgb';
import { fetchDotaPlayer } from '@/lib/dota';
import type { BgbListItem } from '@/lib/bgbTypes';

// Публичный API: только опубликованные турниры, всегда свежие данные.
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };

// GET /api/bgb           — список турниров
// GET /api/bgb?id=<uuid> — один турнир целиком (команды, составы, сетка)
export async function GET(req: NextRequest) {
  const db = createServerClient();
  const id = req.nextUrl.searchParams.get('id');

  if (id) {
    const full = await loadTournamentFull(db, id, true);
    if (!full) return NextResponse.json({ ok: false, error: 'Турнир не найден' }, { status: 404, headers });
    // Игрокам, связанным с таблицей Dota, подтягиваем ранг из OpenDota (кэш 5 минут)
    const linkedIds = Array.from(new Set(full.teams.flatMap((t) => t.players.map((p) => p.dota_player_id).filter((x): x is string => Boolean(x)))));
    if (linkedIds.length) {
      const { data: dotaRows } = await db.from('dota_players').select('id, name, steam_account_id').in('id', linkedIds);
      const stats = await Promise.all((dotaRows ?? []).map((r) => fetchDotaPlayer(r.id as string, r.name as string, r.steam_account_id as number)));
      const byId = new Map(stats.map((st) => [st.id, st]));
      for (const team of full.teams) {
        for (const player of team.players) {
          const st = player.dota_player_id ? byId.get(player.dota_player_id) : undefined;
          player.dota = st
            ? { steamAccountId: st.steamAccountId, personaName: st.personaName, avatarUrl: st.avatarUrl, medal: st.medal, stars: st.stars, isImmortal: st.isImmortal, leaderboardRank: st.leaderboardRank }
            : null;
        }
      }
    }
    return NextResponse.json({ ok: true, full }, { headers });
  }

  const { data, error } = await db
    .from('bgb_tournaments')
    .select('*')
    .eq('is_published', true)
    .order('start_date', { ascending: false, nullsFirst: true })
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ ok: false, error: 'Не удалось загрузить турниры' }, { status: 500, headers });

  const ids = (data ?? []).map((t) => t.id as string);
  const winners = new Map<string, { name: string; logo_url: string | null }>();
  if (ids.length) {
    const { data: firsts } = await db.from('bgb_teams').select('tournament_id, name, logo_url').eq('place', 1).in('tournament_id', ids);
    for (const t of firsts ?? []) winners.set(t.tournament_id as string, { name: t.name as string, logo_url: t.logo_url as string | null });
  }

  const tournaments = (data ?? []).map((t) => ({ ...t, winner: winners.get(t.id as string) ?? null })) as BgbListItem[];
  return NextResponse.json({ ok: true, tournaments }, { headers });
}
