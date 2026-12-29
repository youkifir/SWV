import 'server-only';
import type { createServerClient } from '@/lib/supabase/server';

const MAX_SIZE_BYTES = 5 * 1024 * 1024;
const EXT_BY_TYPE: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

// Скачивает аватар с официального CDN Discord и кладёт копию в наше хранилище
// (ссылки Discord со временем меняются). Возвращает публичный адрес или null.
export async function copyDiscordAvatar(db: ReturnType<typeof createServerClient>, url: string): Promise<string | null> {
  if (!url.startsWith('https://cdn.discordapp.com/')) return null;
  try {
    const res = await fetch(url, { cache: 'no-store' });
    const type = res.headers.get('content-type')?.split(';')[0] ?? '';
    const ext = EXT_BY_TYPE[type];
    if (!res.ok || !ext) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length > MAX_SIZE_BYTES) return null;
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await db.storage.from('images').upload(path, buffer, { contentType: type, upsert: false });
    if (error) {
      console.error('avatar upload error:', error);
      return null;
    }
    return db.storage.from('images').getPublicUrl(path).data.publicUrl;
  } catch (err) {
    console.error('avatar copy error:', err);
    return null;
  }
}
