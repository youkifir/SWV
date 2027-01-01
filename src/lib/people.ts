import 'server-only';
import type { createServerClient } from '@/lib/supabase/server';

type Db = ReturnType<typeof createServerClient>;
const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

// Находит или создаёт человека в общей картотеке. Сначала ищет по Discord ID (точно),
// затем по нику без учёта регистра. Возвращает id человека или null, если ник пустой.
export async function ensurePerson(
  db: Db,
  input: { name: string; discordId?: string | null; avatarUrl?: string | null }
): Promise<string | null> {
  const name = input.name.trim();
  if (!name) return null;
  const discordId = input.discordId && /^\d{17,20}$/.test(input.discordId) ? input.discordId : null;

  if (discordId) {
    const { data } = await db.from('people').select('id').eq('discord_id', discordId).maybeSingle();
    if (data) return data.id as string;
  }

  const { data: byName } = await db
    .from('people').select('id, discord_id').ilike('name', escapeLike(name)).order('created_at', { ascending: true }).limit(1).maybeSingle();
  if (byName && (!byName.discord_id || !discordId)) {
    // человек с таким ником уже есть: «приклеиваем» к нему Discord ID, если его ещё не было
    if (discordId && !byName.discord_id) await db.from('people').update({ discord_id: discordId }).eq('id', byName.id);
    return byName.id as string;
  }

  const { data: created, error } = await db
    .from('people').insert({ name, discord_id: discordId, avatar_url: input.avatarUrl ?? null }).select('id').single();
  if (error || !created) {
    if (discordId) {
      const { data } = await db.from('people').select('id').eq('discord_id', discordId).maybeSingle();
      if (data) return data.id as string;
    }
    console.error('ensurePerson insert error:', error);
    return null;
  }
  return created.id as string;
}
