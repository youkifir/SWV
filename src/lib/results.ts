import type { SupabaseClient } from '@supabase/supabase-js';
import type { NominationResult, Nominee } from '@/lib/types';

// Считает расклад голосов по всем номинациям сезона.
// topN ограничивает список кандидатов на выходе (для публичной страницы
// нужен топ-3, для админки — передать Infinity, чтобы видеть всех).
// options.activeOnly оставляет только активные номинации (для публичных результатов).
export async function computeSeasonResults(
  supabase: SupabaseClient,
  seasonId: string,
  topN: number = Infinity,
  options: { activeOnly?: boolean; archive?: boolean } = {}
): Promise<NominationResult[]> {
  let query = supabase
    .from('nominations')
    .select('*, nominees(*)')
    .eq('season_id', seasonId)
    .order('sort_order', { ascending: true });

  if (options.activeOnly) {
    query = query.eq('is_active', true);
  }

  const { data: nominations } = await query;

  if (!nominations || nominations.length === 0) return [];

  const nominationIds = nominations.map((n) => n.id);
  // голоса читаем страницами по 1000 строк, иначе Supabase молча обрежет выборку
  const votes: { nomination_id: string; nominee_id: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data: page } = await supabase
      .from('votes')
      .select('nomination_id, nominee_id')
      .in('nomination_id', nominationIds)
      .order('id')
      .range(from, from + 999);
    if (!page || page.length === 0) break;
    votes.push(...page);
    if (page.length < 1000) break;
  }

  const countsByNomination = new Map<string, Map<string, number>>();
  for (const vote of votes) {
    if (!countsByNomination.has(vote.nomination_id)) {
      countsByNomination.set(vote.nomination_id, new Map());
    }
    const counts = countsByNomination.get(vote.nomination_id)!;
    counts.set(vote.nominee_id, (counts.get(vote.nominee_id) ?? 0) + 1);
  }

  return nominations.map((nomination) => {
    const { nominees, ...nominationFields } = nomination;
    const counts = countsByNomination.get(nomination.id) ?? new Map();

    // Архивный сезон: порядок задан вручную полем place (1-3), голосов в базе нет.
    if (options.archive) {
      const placed = ((nominees ?? []) as Nominee[])
        .filter((n) => n.place != null)
        .sort((a, b) => (a.place ?? 99) - (b.place ?? 99))
        .map((nominee) => ({ nominee, voteCount: nominee.archive_votes ?? 0 }))
        .slice(0, topN);
      return { nomination: nominationFields, standings: placed, archive: true };
    }

    const standings = (nominees ?? [])
      .map((nominee: { id: string }) => ({
        nominee,
        voteCount: counts.get(nominee.id) ?? 0,
      }))
      .sort((a: { voteCount: number }, b: { voteCount: number }) => b.voteCount - a.voteCount)
      .slice(0, topN);

    return { nomination: nominationFields, standings };
  });
}

export type VoterBreakdownEntry = {
  codeId: string;
  code: string;
  label: string | null;
  isUsed: boolean;
  choices: { nominationTitle: string; nomineeName: string }[];
};

// Раскладка "кто как голосовал" по сезону: каждый код (с его меткой,
// если админ указал имя при генерации) и что он выбрал в каждой номинации.
export async function getSeasonVoterBreakdown(
  supabase: SupabaseClient,
  seasonId: string
): Promise<VoterBreakdownEntry[]> {
  const { data: codes } = await supabase
    .from('voter_codes')
    .select('id, code, label, is_used')
    .eq('season_id', seasonId)
    .order('created_at', { ascending: true });

  if (!codes || codes.length === 0) return [];

  const codeIds = codes.map((c) => c.id);
  const { data: votes } = await supabase
    .from('votes')
    .select('code_id, nominations(title), nominees(name)')
    .in('code_id', codeIds);

  const choicesByCode = new Map<string, { nominationTitle: string; nomineeName: string }[]>();
  for (const vote of votes ?? []) {
    const nomination = vote.nominations as unknown as { title: string } | null;
    const nominee = vote.nominees as unknown as { name: string } | null;
    if (!choicesByCode.has(vote.code_id)) choicesByCode.set(vote.code_id, []);
    choicesByCode.get(vote.code_id)!.push({
      nominationTitle: nomination?.title ?? '—',
      nomineeName: nominee?.name ?? '—',
    });
  }

  return codes.map((code) => ({
    codeId: code.id,
    code: code.code,
    label: code.label,
    isUsed: code.is_used,
    choices: choicesByCode.get(code.id) ?? [],
  }));
}
