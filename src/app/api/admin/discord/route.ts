import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { DiscordError, getDiscordUser, parseDiscordId, searchDiscordMembers } from '@/lib/discord';

// GET ?q=<ник | Discord ID | <@id>> — найти участника(ов) в Discord
export async function GET(req: NextRequest) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const q = (req.nextUrl.searchParams.get('q') ?? '').trim();
  if (!q || q.length > 64) {
    return NextResponse.json({ ok: false, error: 'Введите ник или Discord ID (до 64 символов)' }, { status: 400 });
  }

  try {
    const id = parseDiscordId(q);
    const users = id ? [await getDiscordUser(id)] : await searchDiscordMembers(q);
    return NextResponse.json({ ok: true, users });
  } catch (err) {
    if (err instanceof DiscordError) {
      const message = err.status === 404 ? 'Пользователь не найден' : err.message;
      return NextResponse.json({ ok: false, error: message }, { status: err.status === 404 ? 404 : 502 });
    }
    console.error('discord lookup error:', err);
    return NextResponse.json({ ok: false, error: 'Не удалось связаться с Discord' }, { status: 500 });
  }
}
