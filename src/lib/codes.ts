import 'server-only';
import { randomInt } from 'node:crypto';
import type { createServerClient } from '@/lib/supabase/server';

// Без похожих символов (0/O, 1/I/L и т.д.), чтобы код было легко читать вслух
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateCode(length = 6): string {
  let code = '';
  for (let i = 0; i < length; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  return code;
}

// n уникальных кодов (в том числе уникальных относительно уже выданных в базе)
export async function uniqueCodes(db: ReturnType<typeof createServerClient>, n: number): Promise<string[]> {
  const result = new Set<string>();
  for (let attempt = 0; attempt < 6 && result.size < n; attempt++) {
    const candidates = new Set<string>();
    while (result.size + candidates.size < n) {
      const c = generateCode();
      if (!result.has(c)) candidates.add(c);
    }
    const { data } = await db.from('voter_codes').select('code').in('code', [...candidates]);
    const taken = new Set((data ?? []).map((r) => r.code as string));
    for (const c of candidates) if (!taken.has(c)) result.add(c);
  }
  if (result.size < n) throw new Error('Не удалось подобрать уникальные коды');
  return [...result];
}
