import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { isUuid } from '@/lib/bgb';
import { copyDiscordAvatar } from '@/lib/avatars';
import { ensurePerson } from '@/lib/people';

export const maxDuration = 60; // копирование аватаров может занять время

type InPerson = { name?: unknown; avatarUrl?: unknown; discordAvatar?: unknown; discordId?: unknown };

// POST { nominationId, people: [{ name, avatarUrl?, discordAvatar? }], autoPlaces? }
// Добавляет всех сразу. Дубликаты (по нику без учёта регистра) пропускаются.
// autoPlaces (для прошлых лет) — свободные места 1–3 раздаются по порядку.
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  if (!body || !isUuid(body.nominationId) || !Array.isArray(body.people) || body.people.length === 0 || body.people.length > 100) {
    return NextResponse.json({ ok: false, error: 'Нужна номинация и от 1 до 100 человек за один запрос' }, { status: 400 });
  }

  const people: { name: string; avatarUrl: string | null; discordAvatar: string | null; discordId: string | null }[] = [];
  for (const [i, raw] of (body.people as InPerson[]).entries()) {
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!name || name.length > 100) {
      return NextResponse.json({ ok: false, error: `Участник №${i + 1}: ник от 1 до 100 символов` }, { status: 400 });
    }
    const url = raw.avatarUrl;
    if (url !== undefined && url !== null && url !== '' && (typeof url !== 'string' || !/^https?:\/\/\S+$/i.test(url) || url.length > 1000)) {
      return NextResponse.json({ ok: false, error: `«${name}»: ссылка на фото должна начинаться с http(s)://` }, { status: 400 });
    }
    people.push({
      name,
      avatarUrl: typeof url === 'string' && url ? url : null,
      discordAvatar: typeof raw.discordAvatar === 'string' ? raw.discordAvatar : null,
      discordId: typeof raw.discordId === 'string' ? raw.discordId : null,
    });
  }

  const db = createServerClient();
  const { data: existing, error: existingError } = await db
    .from('nominees').select('name, sort_order, place').eq('nomination_id', body.nominationId);
  if (existingError) return NextResponse.json({ ok: false, error: 'Не удалось прочитать номинацию' }, { status: 500 });

  const taken = new Set((existing ?? []).map((e) => (e.name as string).trim().toLowerCase()));
  let order = (existing ?? []).reduce((m, e) => Math.max(m, e.sort_order as number), -1) + 1;
  const freePlaces = body.autoPlaces
    ? [1, 2, 3].filter((p) => !(existing ?? []).some((e) => e.place === p))
    : [];

  const fresh: typeof people = [];
  const skipped: string[] = [];
  for (const p of people) {
    const key = p.name.toLowerCase();
    if (taken.has(key)) skipped.push(p.name);
    else {
      taken.add(key);
      fresh.push(p);
    }
  }
  if (fresh.length === 0) return NextResponse.json({ ok: true, added: 0, skipped, avatarFailed: 0 });

  // Аватары из Discord копируем в своё хранилище (по 5 штук за раз)
  let avatarFailed = 0;
  const avatars = new Map<number, string | null>();
  const toCopy = fresh.map((p, i) => ({ p, i })).filter(({ p }) => p.discordAvatar && !p.avatarUrl);
  for (let i = 0; i < toCopy.length; i += 5) {
    await Promise.all(
      toCopy.slice(i, i + 5).map(async ({ p, i: idx }) => {
        const copied = await copyDiscordAvatar(db, p.discordAvatar!);
        if (!copied) avatarFailed++;
        avatars.set(idx, copied);
      })
    );
  }

  const personIds: (string | null)[] = [];
  for (const p of fresh) personIds.push(await ensurePerson(db, { name: p.name, discordId: p.discordId, avatarUrl: p.avatarUrl }));

  const rows = fresh.map((p, i) => ({
    nomination_id: body.nominationId,
    person_id: personIds[i],
    name: p.name,
    avatar_url: p.avatarUrl ?? avatars.get(i) ?? null,
    sort_order: order++,
    place: freePlaces.length ? freePlaces.shift()! : null,
  }));

  const { error } = await db.from('nominees').insert(rows);
  if (error) {
    console.error('bulk nominees insert error:', error);
    return NextResponse.json({ ok: false, error: 'Не удалось добавить участников' }, { status: 500 });
  }
  return NextResponse.json({ ok: true, added: rows.length, skipped, avatarFailed });
}
