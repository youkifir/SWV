import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { isUuid } from '@/lib/bgb';
import { templateLinks } from '@/lib/bgbTemplates';

type Slot = 'a' | 'b';
type Link = { key: string; slot: Slot };
type Spec = {
  key: string; stage: string; title: string; order: number; pos: number;
  teams?: [string | null, string | null]; win?: Link; lose?: Link; layoutKey?: string;
};

const OWN_STAGES = ['Плей-офф', 'Верхняя сетка', 'Нижняя сетка', 'Гранд-финал'];
const slotOf = (i: number): Slot => (i % 2 === 0 ? 'a' : 'b');

type Src = { t: string } | { w: string } | { l: string }; // команда | победитель матча | проигравший матча

// Строит сетку на любое число команд. Все команды играют первый раунд; если участников
// нечётное число, одна команда проходит дальше без матча. Нижняя сетка строится так же:
// проигравшие верхней сетки «падают» в неё, нечётные остатки тоже проходят без матча.
function buildBracket(teamIds: string[], double: boolean): Spec[] {
  const specs: Spec[] = [];
  const byKey = new Map<string, Spec>();
  let counter = 0;
  let order = 0;

  const attach = (src: Src, spec: Spec, side: 0 | 1) => {
    const slot: Slot = side === 0 ? 'a' : 'b';
    if ('t' in src) spec.teams![side] = src.t;
    else if ('w' in src) byKey.get(src.w)!.win = { key: spec.key, slot };
    else byKey.get(src.l)!.lose = { key: spec.key, slot };
  };
  const create = (stage: string, ord: number, pos: number, a: Src, b: Src): Spec => {
    const spec: Spec = { key: `M${counter++}`, stage, title: '', order: ord, pos, teams: [null, null] };
    specs.push(spec);
    byKey.set(spec.key, spec);
    attach(a, spec, 0);
    attach(b, spec, 1);
    return spec;
  };
  // раунд: соседние источники играют друг с другом, нечётный остаток проходит дальше
  const pairRound = (sources: Src[], stage: string): { matches: Spec[]; next: Src[] } => {
    const ord = order++;
    const matches: Spec[] = [];
    for (let i = 0; i + 1 < sources.length; i += 2) matches.push(create(stage, ord, i / 2, sources[i], sources[i + 1]));
    const next: Src[] = matches.map((m) => ({ w: m.key }));
    if (sources.length % 2 === 1) next.push(sources[sources.length - 1]);
    return { matches, next };
  };

  const upperStage = double ? 'Верхняя сетка' : 'Плей-офф';
  let S: Src[] = teamIds.map((t) => ({ t }));
  const upperRounds: Spec[][] = [];
  while (S.length > 1) {
    const { matches, next } = pairRound(S, upperStage);
    upperRounds.push(matches);
    S = next;
  }
  upperRounds.forEach((ms, i) => {
    const fromEnd = upperRounds.length - 1 - i;
    const title = double
      ? fromEnd === 0 ? 'Финал верхней сетки' : fromEnd === 1 ? 'Полуфинал верхней сетки' : `Верхняя сетка — раунд ${i + 1}`
      : fromEnd === 0 ? 'Финал' : fromEnd === 1 ? 'Полуфинал' : `Раунд ${i + 1}`;
    ms.forEach((m) => (m.title = title));
  });
  if (!double) return specs;

  // Нижняя сетка
  let LS: Src[] = [];
  const lowerRounds: Spec[][] = [];
  const internal = () => {
    const { matches, next } = pairRound(LS, 'Нижняя сетка');
    lowerRounds.push(matches);
    LS = next;
  };
  for (const ms of upperRounds) {
    const losers: Src[] = ms.map((m) => ({ l: m.key })).reverse(); // разворот снижает риск повторных пар
    while (LS.length > losers.length) internal();
    const pairs = Math.min(LS.length, losers.length);
    if (pairs === 0) {
      LS = losers;
      continue;
    }
    const ord = order++;
    const drop: Spec[] = [];
    for (let i = 0; i < pairs; i++) drop.push(create('Нижняя сетка', ord, i, LS[i], losers[i]));
    lowerRounds.push(drop);
    LS = [...drop.map((m): Src => ({ w: m.key })), ...LS.slice(pairs), ...losers.slice(pairs)];
  }
  while (LS.length > 1) internal();
  lowerRounds.forEach((ms, i) => {
    const title = i === lowerRounds.length - 1 ? 'Финал нижней сетки' : `Нижняя сетка — раунд ${i + 1}`;
    ms.forEach((m) => (m.title = title));
  });

  const gf = create('Гранд-финал', order++, 0, S[0], LS[0]);
  gf.title = 'Гранд-финал';
  return specs;
}

// Сетка «как на картинке BGB Cup»: фиксированный шаблон на 10 команд
function buildTemplate(teamIds: string[]): Spec[] {
  return templateLinks().map(({ match, win, lose }) => ({
    key: match.key, stage: match.stage, title: match.title, order: match.round, pos: match.pos,
    teams: match.seed ? [teamIds[match.seed[0]] ?? null, teamIds[match.seed[1]] ?? null] : undefined,
    win, lose, layoutKey: match.key,
  }));
}

// POST { tournamentId, size (2–32; для двойной от 3), format: 'single' | 'double' }
// Создаёт сетку и связывает матчи: победитель (и проигравший в двойной сетке)
// автоматически переходят дальше. Заменяет прежние раунды, созданные генератором.
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const size = Number(body?.size);
  const format: 'single' | 'double' | 'bgb10' = body?.format === 'double' ? 'double' : body?.format === 'bgb10' ? 'bgb10' : 'single';
  const minSize = format === 'double' ? 3 : 2;
  if (!body || !isUuid(body.tournamentId) || (format !== 'bgb10' && (!Number.isInteger(size) || size < minSize || size > 32))) {
    return NextResponse.json({ ok: false, error: `Число участников: от ${minSize} до 32` }, { status: 400 });
  }
  const tournamentId: string = body.tournamentId;
  const db = createServerClient();

  const { data: tournament } = await db.from('bgb_tournaments').select('id').eq('id', tournamentId).maybeSingle();
  if (!tournament) return NextResponse.json({ ok: false, error: 'Турнир не найден' }, { status: 404 });

  await db.from('bgb_rounds').delete().eq('tournament_id', tournamentId).in('stage', OWN_STAGES);
  const { data: teamRows } = await db.from('bgb_teams').select('id').eq('tournament_id', tournamentId).order('sort_order');
  const teamIds = (teamRows ?? []).map((t) => t.id as string);
  const { data: lastRound } = await db
    .from('bgb_rounds').select('sort_order').eq('tournament_id', tournamentId).order('sort_order', { ascending: false }).limit(1).maybeSingle();
  const baseOrder = lastRound ? (lastRound.sort_order as number) + 1 : 0;

  const specs = format === 'bgb10' ? buildTemplate(teamIds.slice(0, 10)) : buildBracket(teamIds.slice(0, size), format === 'double');
  const createdRoundIds: string[] = [];

  try {
    // 1. раунды (уникальные по порядку)
    const roundDefs = new Map<number, { stage: string; title: string }>();
    for (const s of specs) roundDefs.set(s.order, { stage: s.stage, title: s.title });
    const { data: rounds, error: roundError } = await db
      .from('bgb_rounds')
      .insert([...roundDefs.entries()].map(([order, d]) => ({ tournament_id: tournamentId, stage: d.stage, title: d.title, sort_order: baseOrder + order })))
      .select('id, sort_order');
    if (roundError || !rounds) throw roundError ?? new Error('round insert failed');
    createdRoundIds.push(...rounds.map((r) => r.id as string));
    const roundIdByOrder = new Map(rounds.map((r) => [(r.sort_order as number) - baseOrder, r.id as string]));

    // 2. матчи
    const { data: matches, error: matchError } = await db
      .from('bgb_matches')
      .insert(specs.map((s) => ({
        round_id: roundIdByOrder.get(s.order)!, tournament_id: tournamentId, position: s.pos,
        team_a_id: s.teams?.[0] ?? null, team_b_id: s.teams?.[1] ?? null,
        layout_key: s.layoutKey ?? null,
      })))
      .select('id, round_id, position');
    if (matchError || !matches) throw matchError ?? new Error('match insert failed');
    const idByKey = new Map<string, string>();
    for (const s of specs) {
      const m = matches.find((x) => x.round_id === roundIdByOrder.get(s.order) && x.position === s.pos);
      if (m) idByKey.set(s.key, m.id as string);
    }

    // 3. связи «куда идёт победитель / проигравший»
    const results = await Promise.all(
      specs.filter((s) => s.win || s.lose).map((s) =>
        db.from('bgb_matches').update({
          next_match_id: s.win ? idByKey.get(s.win.key) ?? null : null,
          next_slot: s.win?.slot ?? null,
          loser_next_match_id: s.lose ? idByKey.get(s.lose.key) ?? null : null,
          loser_next_slot: s.lose?.slot ?? null,
        }).eq('id', idByKey.get(s.key)!)
      )
    );
    if (results.some((r) => r.error)) throw new Error('link update failed');
    await db.from('bgb_tournaments').update({ bracket_layout: format === 'bgb10' ? 'bgb10' : 'auto' }).eq('id', tournamentId);
  } catch (err) {
    console.error('bgb generate error:', err);
    if (createdRoundIds.length) await db.from('bgb_rounds').delete().in('id', createdRoundIds);
    return NextResponse.json({ ok: false, error: 'Не удалось создать сетку' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, matches: specs.length });
}
