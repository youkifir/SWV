import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { DiscordError, isDiscordConfigured, listGuildMembers } from '@/lib/discord';

type Person = { key: string; name: string; avatarUrl: string | null; discordAvatar?: string | null; discordId?: string | null; sources: string[] };

// GET ?source=known    — все, кто уже встречался на сайте: номинанты, игроки Dota, составы BGB
// GET ?source=discord  — все участники Discord-сервера (нужен бот)
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const source = req.nextUrl.searchParams.get('source');

  if (source === 'discord') {
    if (!isDiscordConfigured()) {
      return NextResponse.json({ ok: false, notConfigured: true, error: 'Discord ещё не подключён: задайте DISCORD_BOT_TOKEN и DISCORD_GUILD_ID' });
    }
    try {
      const members = await listGuildMembers();
      const people: Person[] = members
        .map((m) => ({ key: `d:${m.id}`, name: m.name, avatarUrl: null, discordAvatar: m.avatarUrl, discordId: m.id, sources: ['Discord'] }))
        .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
      return NextResponse.json({ ok: true, people });
    } catch (err) {
      const message = err instanceof DiscordError ? err.message : 'Не удалось связаться с Discord';
      return NextResponse.json({ ok: false, error: message }, { status: 502 });
    }
  }

  const db = createServerClient();
  const [nominees, dota, bgb, known] = await Promise.all([
    db.from('nominees').select('name, avatar_url, created_at').order('created_at', { ascending: false }).limit(5000),
    db.from('dota_players').select('name'),
    db.from('bgb_players').select('nickname'),
    db.from('people').select('name, avatar_url, discord_id'),
  ]);

  const map = new Map<string, Person & { count: number }>();
  const add = (rawName: string | null, avatar: string | null, tag: string) => {
    const name = (rawName ?? '').trim();
    if (!name) return;
    const key = name.toLowerCase();
    const p = map.get(key) ?? { key: `k:${key}`, name, avatarUrl: null, sources: [], count: 0 };
    if (!p.avatarUrl && avatar) p.avatarUrl = avatar; // берём самое свежее фото (строки идут от новых к старым)
    if (tag === 'номинант') p.count++;
    if (!p.sources.includes(tag)) p.sources.push(tag);
    map.set(key, p);
  };
  for (const n of nominees.data ?? []) add(n.name as string, n.avatar_url as string | null, 'номинант');
  for (const k of known.data ?? []) add(k.name as string, k.avatar_url as string | null, 'в базе');
  for (const d of dota.data ?? []) add(d.name as string, null, 'Dota');
  for (const b of bgb.data ?? []) add(b.nickname as string, null, 'BGB');

  const people = [...map.values()]
    .map(({ count, ...p }) => ({ ...p, sources: count > 1 ? p.sources.map((s) => (s === 'номинант' ? `номинант ×${count}` : s)) : p.sources }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  return NextResponse.json({ ok: true, people, discordConfigured: isDiscordConfigured() });
}
