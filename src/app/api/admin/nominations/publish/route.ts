import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { isUuid } from '@/lib/bgb';

// POST { seasonId, published: boolean, ids?: string[] | all?: true }
// Публикует (или скрывает) результаты выбранных номинаций, нескольких сразу или всех.
// Сезон считается «опубликованным», пока опубликована хотя бы одна номинация.
export async function POST(req: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const ids: string[] = Array.isArray(body?.ids) ? body.ids.filter(isUuid) : [];
  if (!body || !isUuid(body.seasonId) || typeof body.published !== 'boolean' || (!body.all && ids.length === 0)) {
    return NextResponse.json({ ok: false, error: 'Нужны seasonId, published и список номинаций (или all)' }, { status: 400 });
  }

  const db = createServerClient();
  let q = db.from('nominations').update({ results_published: body.published }).eq('season_id', body.seasonId);
  if (!body.all) q = q.in('id', ids);
  const { error } = await q;
  if (error) {
    console.error('publish nominations error:', error);
    return NextResponse.json({ ok: false, error: 'Не удалось изменить публикацию' }, { status: 500 });
  }

  const { count } = await db
    .from('nominations').select('*', { count: 'exact', head: true }).eq('season_id', body.seasonId).eq('results_published', true);
  const anyPublished = (count ?? 0) > 0;
  await db.from('seasons').update({ results_published: anyPublished }).eq('id', body.seasonId);

  return NextResponse.json({ ok: true, anyPublished });
}
