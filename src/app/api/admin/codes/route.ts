import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { uniqueCodes } from '@/lib/codes';
import { ensurePerson } from '@/lib/people';

const unauthorized = () => NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

// GET ?seasonId=... — список кодов сезона (по умолчанию — текущий) и номинанты, у которых ещё нет кода
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return unauthorized();

  const supabase = createServerClient();
  let seasonId = req.nextUrl.searchParams.get('seasonId');

  if (!seasonId) {
    const { data: current } = await supabase.from('seasons').select('id').eq('is_current', true).maybeSingle();
    seasonId = current?.id ?? null;
  }
  if (!seasonId) return NextResponse.json({ ok: true, codes: [], seasonId: null, uncovered: [] });

  const [codesRes, nomsRes] = await Promise.all([
    supabase.from('voter_codes').select('*').eq('season_id', seasonId).order('created_at', { ascending: true }),
    supabase.from('nominations').select('nominees(name, person_id)').eq('season_id', seasonId).eq('is_active', true),
  ]);
  if (codesRes.error) return NextResponse.json({ ok: false, error: 'Не удалось загрузить коды' }, { status: 500 });

  // номинанты (люди), которым ещё не выдан код в этом сезоне
  const covered = new Set((codesRes.data ?? []).map((c) => c.person_id).filter(Boolean));
  const people = new Map<string, string>();
  for (const n of nomsRes.data ?? []) {
    for (const nominee of (n.nominees as { name: string; person_id: string | null }[] | null) ?? []) {
      if (nominee.person_id && !covered.has(nominee.person_id)) people.set(nominee.person_id, nominee.name);
    }
  }
  const uncovered = [...people].map(([personId, name]) => ({ personId, name })).sort((a, b) => a.name.localeCompare(b.name, 'ru'));

  return NextResponse.json({ ok: true, codes: codesRes.data, seasonId, uncovered });
}

// POST { seasonId, count, label? } — N анонимных кодов с одной общей меткой
// POST { seasonId, names: string[] } — по одному именному коду на каждое имя (имя связывается с человеком)
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return unauthorized();

  const body = await req.json().catch(() => null);
  const { seasonId, count, label, names } = body ?? {};
  if (!seasonId) return NextResponse.json({ ok: false, error: 'Нужен seasonId' }, { status: 400 });

  const supabase = createServerClient();
  let labels: (string | null)[];
  let personIds: (string | null)[] = [];

  if (Array.isArray(names) && names.length > 0) {
    if (names.length > 500) return NextResponse.json({ ok: false, error: 'Не больше 500 имён за раз' }, { status: 400 });
    labels = names.map((n: string) => String(n).trim()).filter(Boolean);
    for (const name of labels) personIds.push(await ensurePerson(supabase, { name: name as string }));
  } else {
    if (!count || count < 1 || count > 500) {
      return NextResponse.json({ ok: false, error: 'Нужны seasonId и count (от 1 до 500), либо список names' }, { status: 400 });
    }
    labels = Array.from({ length: count }, () => label ?? null);
    personIds = labels.map(() => null);
  }

  let codes: string[];
  try {
    codes = await uniqueCodes(supabase, labels.length);
  } catch {
    return NextResponse.json({ ok: false, error: 'Не удалось подобрать уникальные коды' }, { status: 500 });
  }
  const rows = labels.map((entryLabel, i) => ({ season_id: seasonId, code: codes[i], label: entryLabel, person_id: personIds[i] ?? null }));

  const { data, error } = await supabase.from('voter_codes').insert(rows).select();
  if (error) {
    console.error('codes insert error:', error);
    return NextResponse.json({ ok: false, error: 'Не удалось сгенерировать коды' }, { status: 500 });
  }
  return NextResponse.json({ ok: true, codes: data });
}

// DELETE { id }                                     — удалить один неиспользованный код
// DELETE { all: true, seasonId, includeUsed? }      — удалить сразу все неиспользованные коды сезона
//                                                     (includeUsed: true — вообще все; голоса по использованным кодам тоже удалятся!)
export async function DELETE(req: NextRequest) {
  if (!(await requireAdmin())) return unauthorized();

  const body = await req.json().catch(() => null);
  const supabase = createServerClient();

  if (body?.all === true) {
    if (!body.seasonId) return NextResponse.json({ ok: false, error: 'Нужен seasonId' }, { status: 400 });
    let q = supabase.from('voter_codes').delete({ count: 'exact' }).eq('season_id', body.seasonId);
    if (body.includeUsed !== true) q = q.eq('is_used', false);
    const { error, count } = await q;
    if (error) return NextResponse.json({ ok: false, error: 'Не удалось удалить коды' }, { status: 500 });
    return NextResponse.json({ ok: true, deleted: count ?? 0 });
  }

  const id = body?.id;
  if (!id) return NextResponse.json({ ok: false, error: 'Нужен id' }, { status: 400 });
  const { error } = await supabase.from('voter_codes').delete().eq('id', id).eq('is_used', false);
  if (error) return NextResponse.json({ ok: false, error: 'Не удалось удалить код' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
