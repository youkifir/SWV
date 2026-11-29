import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { loadTournamentFull } from '@/lib/bgb';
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
