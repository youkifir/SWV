import { NextResponse } from 'next/server';
import { getVoterCodeId } from '@/lib/auth';
import { createServerClient } from '@/lib/supabase/server';

// GET — есть ли активная voter-сессия (человек ввёл верный код) и чей это код.
// personId нужен странице голосования, чтобы скрыть из списков самого голосующего
// (за себя голосовать нельзя; сервер проверяет это ещё раз при отправке голосов).
export async function GET() {
  const codeId = await getVoterCodeId();
  let personId: string | null = null;
  if (codeId) {
    const { data } = await createServerClient().from('voter_codes').select('person_id').eq('id', codeId).maybeSingle();
    personId = (data?.person_id as string | null) ?? null;
  }
  return NextResponse.json({ ok: true, hasSession: Boolean(codeId), personId });
}
