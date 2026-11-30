import type { BgbDotaInfo } from '@/lib/bgbTypes';

// Короткая подпись ранга: «Легенда 3», «Титан #120», «Ранг скрыт»
export function formatRank(d: BgbDotaInfo | null | undefined): string | null {
  if (!d) return null;
  if (!d.medal) return 'Ранг скрыт';
  if (d.isImmortal) return d.leaderboardRank ? `${d.medal} #${d.leaderboardRank}` : d.medal;
  return d.stars > 0 ? `${d.medal} ${d.stars}` : d.medal;
}
