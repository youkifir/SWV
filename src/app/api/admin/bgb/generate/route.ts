import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { isUuid } from '@/lib/bgb';

type Slot = 'a' | 'b';
type Link = { key: string; slot: Slot };
type Spec = {
  key: string; stage: string; title: string; order: number; pos: number;
  teams?: [string | null, string | null]; win?: Link; lose?: Link;
};

const OWN_STAGES = ['Плей-офф', 'Верхняя сетка', 'Нижняя сетка', 'Гранд-финал'];
const slotOf = (i: number): Slot => (i % 2 === 0 ? 'a' : 'b');

function singleTitle(teamsLeft: number) {
  return teamsLeft === 2 ? 'Финал' : teamsLeft === 4 ? 'Полуфинал' : teamsLeft === 8 ? '1/4 финала' : teamsLeft === 16 ? '1/8 финала' : '1/16 финала';
}

function buildSingle(size: number, teams: string[]): Spec[] {
  const k = Math.log2(size);
  const specs: Spec[] = [];
  for (let r = 0; r < k; r++) {
    const count = size / 2 ** (r + 1);
    for (let i = 0; i < count; i++) {
      specs.push({
        key: `R${r}-${i}`, stage: 'Плей-офф', title: singleTitle(size / 2 ** r), order: r, pos: i,
        teams: r === 0 ? [teams[2 * i] ?? null, teams[2 * i + 1] ?? null] : undefined,
        win: r < k - 1 ? { key: `R${r + 1}-${Math.floor(i / 2)}`, slot: slotOf(i) } : undefined,
      });
    }
  }
  return specs;
}

// Двойная сетка: верхняя (проигравший вылетает вниз), нижняя (проигрыш = вылет) и гранд-финал.
function buildDouble(size: number, teams: string[]): Spec[] {
  const k = Math.log2(size);
  const specs = new Map<string, Spec>();
  const add = (s: Spec) => specs.set(s.key, s);
  let order = 0;

  // Верхняя сетка
  for (let u = 1; u <= k; u++) {
    const title = u === k ? 'Финал верхней сетки' : u === k - 1 ? 'Полуфинал верхней сетки' : `Верхняя сетка — раунд ${u}`;
    const count = size / 2 ** u;
    for (let i = 0; i < count; i++) {
      add({
        key: `U${u}-${i}`, stage: 'Верхняя сетка', title, order, pos: i,
        teams: u === 1 ? [teams[2 * i] ?? null, teams[2 * i + 1] ?? null] : undefined,
        win: u < k ? { key: `U${u + 1}-${Math.floor(i / 2)}`, slot: slotOf(i) } : { key: 'GF-0', slot: 'a' },
      });
    }
    order++;
  }

  // Нижняя сетка: сначала раунд из проигравших 1-го раунда верхней сетки
  const lowerRounds: { no: number; count: number }[] = [];
  let lowerNo = 1;
  const lowerCount1 = size / 4;
  lowerRounds.push({ no: lowerNo, count: lowerCount1 });
  for (let i = 0; i < lowerCount1; i++) {
    add({ key: `L${lowerNo}-${i}`, stage: 'Нижняя сетка', title: '', order: 0, pos: i });
    specs.get(`U1-${2 * i}`)!.lose = { key: `L${lowerNo}-${i}`, slot: 'a' };
    specs.get(`U1-${2 * i + 1}`)!.lose = { key: `L${lowerNo}-${i}`, slot: 'b' };
  }
  for (let j = 2; j <= k; j++) {
    // раунд «догоняющих»: победители нижней сетки против вылетевших из верхней
    lowerNo++;
    const count = size / 2 ** j;
    lowerRounds.push({ no: lowerNo, count });
    for (let i = 0; i < count; i++) {
      add({ key: `L${lowerNo}-${i}`, stage: 'Нижняя сетка', title: '', order: 0, pos: i });
      specs.get(`L${lowerNo - 1}-${i}`)!.win = { key: `L${lowerNo}-${i}`, slot: 'a' };
      specs.get(`U${j}-${i}`)!.lose = { key: `L${lowerNo}-${i}`, slot: 'b' };
    }
    if (j < k) {
      lowerNo++;
      const c2 = size / 2 ** (j + 1);
      lowerRounds.push({ no: lowerNo, count: c2 });
      for (let i = 0; i < c2; i++) {
        add({ key: `L${lowerNo}-${i}`, stage: 'Нижняя сетка', title: '', order: 0, pos: i });
        specs.get(`L${lowerNo - 1}-${2 * i}`)!.win = { key: `L${lowerNo}-${i}`, slot: 'a' };
        specs.get(`L${lowerNo - 1}-${2 * i + 1}`)!.win = { key: `L${lowerNo}-${i}`, slot: 'b' };
      }
    }
  }
  specs.get(`L${lowerNo}-0`)!.win = { key: 'GF-0', slot: 'b' };
  for (const lr of lowerRounds) {
    const title = lr.no === lowerNo ? 'Финал нижней сетки' : `Нижняя сетка — раунд ${lr.no}`;
    for (let i = 0; i < lr.count; i++) {
      const s = specs.get(`L${lr.no}-${i}`)!;
      s.title = title;
      s.order = order;
    }
    order++;
  }

  add({ key: 'GF-0', stage: 'Гранд-финал', title: 'Гранд-финал', order, pos: 0 });
  return [...specs.values()];
}

// POST { tournamentId, size, format: 'single' | 'double' }
// Создаёт сетку и связывает матчи: победитель (и проигравший в двойной сетке)
// автоматически переходят дальше. Заменяет прежние раунды, созданные генератором.
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const size = Number(body?.size);
  const format = body?.format === 'double' ? 'double' : 'single';
  const allowed = format === 'double' ? [4, 8, 16] : [2, 4, 8, 16, 32];
  if (!body || !isUuid(body.tournamentId) || !allowed.includes(size)) {
    return NextResponse.json(
      { ok: false, error: `Размер сетки: ${allowed.join(', ')}` },
      { status: 400 }
    );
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

  const specs = format === 'double' ? buildDouble(size, teamIds) : buildSingle(size, teamIds);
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
  } catch (err) {
    console.error('bgb generate error:', err);
    if (createdRoundIds.length) await db.from('bgb_rounds').delete().in('id', createdRoundIds);
    return NextResponse.json({ ok: false, error: 'Не удалось создать сетку' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, matches: specs.length });
}
