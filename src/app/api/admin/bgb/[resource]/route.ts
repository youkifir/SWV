import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/lib/auth';
import { RESOURCES, buildInsert, buildUpdate, isUuid, loadTournamentFull } from '@/lib/bgb';

type Ctx = { params: Promise<{ resource: string }> };
type Row = Record<string, unknown>;

const json = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status });
const unauthorized = () => json({ ok: false, error: 'Unauthorized' }, 401);

// GET /api/admin/bgb/tournaments            — список всех турниров (включая неопубликованные)
// GET /api/admin/bgb/tournaments?id=<uuid>  — турнир целиком: команды, составы, сетка
export async function GET(req: NextRequest, { params }: Ctx) {
  if (!(await requireAdmin())) return unauthorized();
  const { resource } = await params;
  if (resource !== 'tournaments') return json({ ok: false, error: 'Не найдено' }, 404);

  const db = createServerClient();
  const id = req.nextUrl.searchParams.get('id');
  if (id) {
    const full = await loadTournamentFull(db, id, false);
    return full ? json({ ok: true, full }) : json({ ok: false, error: 'Турнир не найден' }, 404);
  }

  const { data, error } = await db
    .from('bgb_tournaments')
    .select('*')
    .order('start_date', { ascending: false, nullsFirst: true })
    .order('created_at', { ascending: false });
  if (error) return json({ ok: false, error: 'Не удалось загрузить турниры' }, 500);
  return json({ ok: true, tournaments: data });
}

// POST — создать запись
export async function POST(req: NextRequest, { params }: Ctx) {
  if (!(await requireAdmin())) return unauthorized();
  const { resource } = await params;
  const def = RESOURCES[resource];
  if (!def) return json({ ok: false, error: 'Не найдено' }, 404);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return json({ ok: false, error: 'Пустой запрос' }, 400);

  try {
    const row = buildInsert(def, body as Row);
    const db = createServerClient();

    if (def.autoOrder && row[def.autoOrder.column] === undefined) {
      const { column, scope } = def.autoOrder;
      const { data: last } = await db
        .from(def.table)
        .select(column)
        .eq(scope, row[scope] as string)
        .order(column, { ascending: false })
        .limit(1)
        .maybeSingle();
      const lastValue = (last as Row | null)?.[column];
      row[column] = typeof lastValue === 'number' ? lastValue + 1 : 0;
    }

    const { data, error } = await db.from(def.table).insert(row).select().single();
    if (error) {
      console.error(`bgb ${resource} insert error:`, error);
      return json({ ok: false, error: 'Не удалось создать' }, 500);
    }
    return json({ ok: true, item: data });
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : 'Некорректные данные' }, 400);
  }
}

// PATCH { id, ...поля } — изменить запись
export async function PATCH(req: NextRequest, { params }: Ctx) {
  if (!(await requireAdmin())) return unauthorized();
  const { resource } = await params;
  const def = RESOURCES[resource];
  if (!def) return json({ ok: false, error: 'Не найдено' }, 404);

  const body = await req.json().catch(() => null);
  if (!body || !isUuid(body.id)) return json({ ok: false, error: 'Нужен id' }, 400);

  try {
    const update = buildUpdate(def, body as Row);
    if (Object.keys(update).length === 0) return json({ ok: false, error: 'Нечего обновлять' }, 400);
    const db = createServerClient();

    if (resource === 'matches') {
      const { data: existing } = await db.from('bgb_matches').select('*').eq('id', body.id).maybeSingle();
      if (!existing) return json({ ok: false, error: 'Матч не найден' }, 404);
      const merged = { ...existing, ...update } as Row & {
        team_a_id: string | null; team_b_id: string | null; score_a: number | null; score_b: number | null; winner_id: string | null;
        status: 'scheduled' | 'live' | 'finished';
        next_match_id: string | null; next_slot: 'a' | 'b' | null; loser_next_match_id: string | null; loser_next_slot: 'a' | 'b' | null;
      };

      // победитель по счёту (только если счёт разный и обе команды известны)
      const winnerByScore = () =>
        merged.score_a !== null && merged.score_b !== null && merged.score_a !== merged.score_b && merged.team_a_id && merged.team_b_id
          ? merged.score_a > merged.score_b ? merged.team_a_id : merged.team_b_id
          : null;
      const explicitWinner = 'winner_id' in update;
      const scoreChanged = 'score_a' in update || 'score_b' in update;

      if (!explicitWinner && !('status' in update) && scoreChanged && merged.status === 'scheduled') {
        // ввели счёт — матч идёт; победитель определяется только кнопкой «Завершить матч»
        update.status = merged.status = 'live';
      }
      if ('status' in update) {
        if (update.status === 'finished') {
          if (!explicitWinner) {
            const w = winnerByScore();
            if (!w) return json({ ok: false, error: 'Счёт равный или не введён — выберите победителя вручную' }, 400);
            update.winner_id = merged.winner_id = w;
          }
          if (!merged.winner_id) return json({ ok: false, error: 'Выберите победителя' }, 400);
        } else {
          update.winner_id = merged.winner_id = null;
        }
      } else if (explicitWinner) {
        update.status = merged.status = merged.winner_id ? 'finished' : merged.score_a !== null || merged.score_b !== null ? 'live' : 'scheduled';
      } else if (merged.status === 'finished' && scoreChanged) {
        // поправили счёт у завершённого матча — победитель пересчитывается
        const w = winnerByScore();
        if (w) update.winner_id = merged.winner_id = w;
      }
      if (merged.winner_id && merged.winner_id !== merged.team_a_id && merged.winner_id !== merged.team_b_id) {
        // команды поменялись, победитель больше не участвует
        if (explicitWinner) return json({ ok: false, error: 'Победитель должен быть одной из команд матча' }, 400);
        update.winner_id = merged.winner_id = null;
        update.status = merged.status = 'live';
      }

      // связь должна вести в другой матч этого же турнира и иметь сторону A/B
      for (const [idKey, slotKey] of [['next_match_id', 'next_slot'], ['loser_next_match_id', 'loser_next_slot']] as const) {
        if (!(idKey in update) && !(slotKey in update)) continue;
        const targetId = merged[idKey];
        if (!targetId && !merged[slotKey]) continue;
        if (!targetId || !merged[slotKey]) return json({ ok: false, error: 'Укажите матч и сторону (A или B)' }, 400);
        if (targetId === body.id) return json({ ok: false, error: 'Матч не может вести сам в себя' }, 400);
        const { data: target } = await db.from('bgb_matches').select('tournament_id').eq('id', targetId).maybeSingle();
        if (!target || target.tournament_id !== existing.tournament_id) return json({ ok: false, error: 'Целевой матч не найден в этом турнире' }, 400);
      }

      const { error } = await db.from('bgb_matches').update(update).eq('id', body.id);
      if (error) {
        console.error('bgb match update error:', error);
        return json({ ok: false, error: 'Не удалось сохранить' }, 500);
      }

      // победитель автоматически уходит в следующий матч сетки
      const linkKeys = ['next_match_id', 'next_slot', 'loser_next_match_id', 'loser_next_slot'];
      const linksChanged = linkKeys.some((k) => k in update);
      if ('winner_id' in update || linksChanged) {
        const setSlot = async (matchId: string | null, slot: 'a' | 'b' | null, teamId: string | null) => {
          if (matchId && slot) await db.from('bgb_matches').update({ [slot === 'a' ? 'team_a_id' : 'team_b_id']: teamId }).eq('id', matchId);
        };
        if (linksChanged) {
          // прежнюю цель освобождаем, если связь перенесли
          if (existing.next_match_id !== merged.next_match_id || existing.next_slot !== merged.next_slot) {
            await setSlot(existing.next_match_id as string | null, existing.next_slot as 'a' | 'b' | null, null);
          }
          if (existing.loser_next_match_id !== merged.loser_next_match_id || existing.loser_next_slot !== merged.loser_next_slot) {
            await setSlot(existing.loser_next_match_id as string | null, existing.loser_next_slot as 'a' | 'b' | null, null);
          }
        }
        // победитель идёт в свой матч, проигравший (если оба участника известны) — в нижнюю сетку
        await setSlot(merged.next_match_id, merged.next_slot, merged.winner_id);
        const loserId =
          merged.winner_id && merged.team_a_id && merged.team_b_id
            ? merged.winner_id === merged.team_a_id ? merged.team_b_id : merged.team_a_id
            : null;
        await setSlot(merged.loser_next_match_id, merged.loser_next_slot, loserId);
      }
      return json({ ok: true });
    }

    const { data, error } = await db.from(def.table).update(update).eq('id', body.id).select().single();
    if (error) {
      console.error(`bgb ${resource} update error:`, error);
      return json({ ok: false, error: 'Не удалось сохранить' }, 500);
    }
    return json({ ok: true, item: data });
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : 'Некорректные данные' }, 400);
  }
}

// DELETE { id }
export async function DELETE(req: NextRequest, { params }: Ctx) {
  if (!(await requireAdmin())) return unauthorized();
  const { resource } = await params;
  const def = RESOURCES[resource];
  if (!def) return json({ ok: false, error: 'Не найдено' }, 404);

  const body = await req.json().catch(() => null);
  if (!body || !isUuid(body.id)) return json({ ok: false, error: 'Нужен id' }, 400);

  const db = createServerClient();
  const { error } = await db.from(def.table).delete().eq('id', body.id);
  if (error) {
    console.error(`bgb ${resource} delete error:`, error);
    return json({ ok: false, error: 'Не удалось удалить' }, 500);
  }
  return json({ ok: true });
}
