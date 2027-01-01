import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { isUuid } from '@/lib/bgb';
import { uniqueCodes } from '@/lib/codes';
import { ensurePerson } from '@/lib/people';

type InPerson = { name?: unknown; discordId?: unknown; avatarUrl?: unknown };

// POST { seasonId, people?: [{ name, discordId? }], personIds?: string[] }
// Создаёт по одному личному коду на человека (тем, у кого в этом сезоне кода ещё нет).
// Код привязан к человеку: этим человеком нельзя будет проголосовать за себя.
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body || !isUuid(body.seasonId)) return NextResponse.json({ ok: false, error: 'Нужен seasonId' }, { status: 400 });
  const input: InPerson[] = Array.isArray(body.people) ? body.people : [];
  const ids: string[] = Array.isArray(body.personIds) ? body.personIds.filter(isUuid) : [];
  if (input.length + ids.length === 0 || input.length + ids.length > 500) {
    return NextResponse.json({ ok: false, error: 'Нужен список от 1 до 500 человек' }, { status: 400 });
  }

  const db = createServerClient();
  const persons = new Map<string, string>(); // personId → имя

  for (const raw of input) {
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!name || name.length > 100) return NextResponse.json({ ok: false, error: 'Ник от 1 до 100 символов' }, { status: 400 });
    const personId = await ensurePerson(db, {
      name,
      discordId: typeof raw.discordId === 'string' ? raw.discordId : null,
      avatarUrl: typeof raw.avatarUrl === 'string' ? raw.avatarUrl : null,
    });
    if (personId) persons.set(personId, name);
  }
  if (ids.length) {
    const { data } = await db.from('people').select('id, name').in('id', ids);
    for (const p of data ?? []) persons.set(p.id as string, p.name as string);
  }

  const { data: existing } = await db.from('voter_codes').select('person_id').eq('season_id', body.seasonId).in('person_id', [...persons.keys()]);
  const hasCode = new Set((existing ?? []).map((e) => e.person_id as string));
  const skipped = [...persons].filter(([id]) => hasCode.has(id)).map(([, name]) => name);
  const todo = [...persons].filter(([id]) => !hasCode.has(id));
  if (todo.length === 0) return NextResponse.json({ ok: true, created: [], skipped });

  let codes: string[];
  try {
    codes = await uniqueCodes(db, todo.length);
  } catch {
    return NextResponse.json({ ok: false, error: 'Не удалось подобрать уникальные коды' }, { status: 500 });
  }
  const rows = todo.map(([personId, name], i) => ({ season_id: body.seasonId, code: codes[i], label: name, person_id: personId }));
  const { error } = await db.from('voter_codes').insert(rows);
  if (error) {
    console.error('codes for people insert error:', error);
    return NextResponse.json({ ok: false, error: 'Не удалось создать коды' }, { status: 500 });
  }
  return NextResponse.json({ ok: true, created: rows.map((r) => ({ name: r.label, code: r.code })), skipped });
}
