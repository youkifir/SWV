import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { isUuid } from '@/lib/bgb';

const SIZES = [2, 4, 8, 16, 32];
const STAGE = 'Плей-офф';

function roundTitle(teamsLeft: number) {
  return teamsLeft === 2 ? 'Финал' : teamsLeft === 4 ? 'Полуфинал' : teamsLeft === 8 ? '1/4 финала' : teamsLeft === 16 ? '1/8 финала' : '1/16 финала';
}

// POST { tournamentId, size } — создаёт сетку плей-офф на size команд.
// Заменяет раунды стадии «Плей-офф» этого турнира. Победители матчей сами
// переходят в следующий раунд. Команды первого раунда расставляются по порядку.
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const size = Number(body?.size);
  if (!body || !isUuid(body.tournamentId) || !SIZES.includes(size)) {
    return NextResponse.json({ ok: false, error: 'Нужны турнир и размер сетки (2, 4, 8, 16 или 32)' }, { status: 400 });
  }
  const tournamentId: string = body.tournamentId;
  const db = createServerClient();

  const { data: tournament } = await db.from('bgb_tournaments').select('id').eq('id', tournamentId).maybeSingle();
  if (!tournament) return NextResponse.json({ ok: false, error: 'Турнир не найден' }, { status: 404 });

  await db.from('bgb_rounds').delete().eq('tournament_id', tournamentId).eq('stage', STAGE);
  const { data: teams } = await db.from('bgb_teams').select('id').eq('tournament_id', tournamentId).order('sort_order');
  const { data: lastRound } = await db
    .from('bgb_rounds').select('sort_order').eq('tournament_id', tournamentId).order('sort_order', { ascending: false }).limit(1).maybeSingle();
  const baseOrder = lastRound ? (lastRound.sort_order as number) + 1 : 0;

  const roundCount = Math.log2(size);
  const createdRoundIds: string[] = [];
  let nextIds: string[] = []; // id матчей следующего (более позднего) раунда по позициям

  try {
    for (let r = roundCount - 1; r >= 0; r--) {
      const { data: round, error: roundError } = await db
        .from('bgb_rounds')
        .insert({ tournament_id: tournamentId, stage: STAGE, title: roundTitle(size / 2 ** r), sort_order: baseOrder + r })
        .select('id')
        .single();
      if (roundError || !round) throw roundError ?? new Error('round insert failed');
      createdRoundIds.push(round.id as string);

      const matchCount = size / 2 ** (r + 1);
      const rows = Array.from({ length: matchCount }, (_, i) => ({
        round_id: round.id,
        tournament_id: tournamentId,
        position: i,
        team_a_id: r === 0 ? teams?.[2 * i]?.id ?? null : null,
        team_b_id: r === 0 ? teams?.[2 * i + 1]?.id ?? null : null,
        next_match_id: nextIds.length ? nextIds[Math.floor(i / 2)] : null,
        next_slot: nextIds.length ? (i % 2 === 0 ? 'a' : 'b') : null,
      }));
      const { data: matches, error: matchError } = await db.from('bgb_matches').insert(rows).select('id, position');
      if (matchError || !matches) throw matchError ?? new Error('match insert failed');
      nextIds = [...matches].sort((a, b) => (a.position as number) - (b.position as number)).map((m) => m.id as string);
    }
  } catch (err) {
    console.error('bgb generate error:', err);
    if (createdRoundIds.length) await db.from('bgb_rounds').delete().in('id', createdRoundIds);
    return NextResponse.json({ ok: false, error: 'Не удалось создать сетку' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, rounds: roundCount });
}
