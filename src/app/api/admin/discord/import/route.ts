import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { DiscordError, getDiscordUser, parseDiscordId } from '@/lib/discord';

const MAX_SIZE_BYTES = 5 * 1024 * 1024;
const EXT_BY_TYPE: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

// POST { id } — берёт данные участника из Discord (заново, клиенту не доверяем),
// копирует его аватар в наше хранилище (ссылки Discord меняются со временем)
// и возвращает { name, avatarUrl } для подстановки в форму номинанта.
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const id = typeof body?.id === 'string' ? parseDiscordId(body.id) : null;
  if (!id) return NextResponse.json({ ok: false, error: 'Некорректный Discord ID' }, { status: 400 });

  let user;
  try {
    user = await getDiscordUser(id);
  } catch (err) {
    const message = err instanceof DiscordError ? err.message : 'Не удалось связаться с Discord';
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }

  let avatarUrl: string | null = null;
  // Качаем только с официального CDN Discord (адрес строим сами в lib/discord.ts)
  if (user.avatarUrl && user.avatarUrl.startsWith('https://cdn.discordapp.com/')) {
    try {
      const res = await fetch(user.avatarUrl, { cache: 'no-store' });
      const type = res.headers.get('content-type')?.split(';')[0] ?? '';
      const ext = EXT_BY_TYPE[type];
      if (res.ok && ext) {
        const buffer = Buffer.from(await res.arrayBuffer());
        if (buffer.length <= MAX_SIZE_BYTES) {
          const supabase = createServerClient();
          const path = `${crypto.randomUUID()}.${ext}`;
          const { error } = await supabase.storage.from('images').upload(path, buffer, { contentType: type, upsert: false });
          if (!error) avatarUrl = supabase.storage.from('images').getPublicUrl(path).data.publicUrl;
          else console.error('discord avatar upload error:', error);
        }
      }
    } catch (err) {
      console.error('discord avatar download error:', err);
    }
  }

  // Если аватар скопировать не вышло — всё равно отдаём ник, фото можно загрузить вручную
  return NextResponse.json({ ok: true, name: user.name, avatarUrl, avatarCopied: avatarUrl !== null });
}
