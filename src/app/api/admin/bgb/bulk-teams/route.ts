import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { isUuid } from '@/lib/bgb';

// POST { tournamentId, text } — несколько команд сразу. Формат строки:
//   Название команды | *капитан, игрок2, игрок3
//   Ник                (соло-участник: команда из одного человека с тем же ником)
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const text: string = typeof body?.text === 'string' ? body.text : '';
  if (!body || !isUuid(body.tournamentId) || !text.trim() || text.length > 10000) {
    return NextResponse.json({ ok: false, error: 'Нужны турнир и список команд' }, { status: 400 });
  }

  const parsed: { name: string; players: { nickname: string; captain: boolean }[] }[] = [];
  const lines: string[] = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const [rawName, rawPlayers] = line.split('|').map((x: string) => x.trim());
    if (!rawName || rawName.length > 60) {
      return NextResponse.json({ ok: false, error: `Строка ${i + 1}: название от 1 до 60 символов` }, { status: 400 });
    }
    const players = (rawPlayers ? rawPlayers.split(',') : [rawName])
      .map((p: string) => p.trim())
      .filter(Boolean)
      .map((p: string) => ({ nickname: p.replace(/^\*/, '').trim(), captain: p.startsWith('*') }));
    if (players.some((p) => !p.nickname || p.nickname.length > 60)) {
      return NextResponse.json({ ok: false, error: `Строка ${i + 1}: ник от 1 до 60 символов` }, { status: 400 });
    }
    parsed.push({ name: rawName, players });
  }
  if (parsed.length === 0 || parsed.length > 64) {
    return NextResponse.json({ ok: false, error: 'От 1 до 64 команд за раз' }, { status: 400 });
  }

  const db = createServerClient();
  const { data: last } = await db
    .from('bgb_teams').select('sort_order').eq('tournament_id', body.tournamentId).order('sort_order', { ascending: false }).limit(1).maybeSingle();
  const base = last ? (last.sort_order as number) + 1 : 0;

  const { data: teams, error } = await db
    .from('bgb_teams')
    .insert(parsed.map((t, i) => ({ tournament_id: body.tournamentId, name: t.name, sort_order: base + i })))
    .select('id, sort_order');
  if (error || !teams) {
    console.error('bulk teams insert error:', error);
    return NextResponse.json({ ok: false, error: 'Не удалось создать команды' }, { status: 500 });
  }

  const idBySort = new Map(teams.map((t) => [t.sort_order as number, t.id as string]));
  const players = parsed.flatMap((t, i) =>
    t.players.map((p, j) => ({ team_id: idBySort.get(base + i)!, nickname: p.nickname, is_captain: p.captain, sort_order: j }))
  );
  const { error: playersError } = await db.from('bgb_players').insert(players);
  if (playersError) {
    console.error('bulk players insert error:', playersError);
    await db.from('bgb_teams').delete().in('id', teams.map((t) => t.id as string));
    return NextResponse.json({ ok: false, error: 'Не удалось сохранить составы' }, { status: 500 });
  }
  return NextResponse.json({ ok: true, teams: parsed.length, players: players.length });
}
