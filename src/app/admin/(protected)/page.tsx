import Link from 'next/link';
import { createServerClient } from '@/lib/supabase/server';
import StatsCard from '@/components/admin/StatsCard';

export default async function AdminDashboardPage() {
  const supabase = createServerClient();

  const { data: season } = await supabase
    .from('seasons')
    .select('*')
    .eq('is_current', true)
    .maybeSingle();

  let nominationsCount = 0;
  let codesTotal = 0;
  let codesUsed = 0;

  if (season) {
    const [{ count: nomCount }, { count: codesCount }, { count: usedCount }] = await Promise.all([
      supabase.from('nominations').select('*', { count: 'exact', head: true }).eq('season_id', season.id),
      supabase.from('voter_codes').select('*', { count: 'exact', head: true }).eq('season_id', season.id),
      supabase
        .from('voter_codes')
        .select('*', { count: 'exact', head: true })
        .eq('season_id', season.id)
        .eq('is_used', true),
    ]);
    nominationsCount = nomCount ?? 0;
    codesTotal = codesCount ?? 0;
    codesUsed = usedCount ?? 0;
  }

  const { count: bgbCount } = await supabase.from('bgb_tournaments').select('*', { count: 'exact', head: true });
  const { count: bgbDrafts } = await supabase.from('bgb_tournaments').select('*', { count: 'exact', head: true }).eq('is_published', false);

  return (
    <div className="stack" style={{ gap: 28 }}>
      <div>
        <p className="pill accent">{season ? season.label : 'Сезон не создан'}</p>
        <h1 style={{ fontSize: 30, marginTop: 8 }}>Дашборд</h1>
      </div>

      {!season && (
        <div className="card">
          <p>Ещё нет ни одного сезона SWAG Awards.</p>
          <Link href="/admin/seasons">
            <button style={{ marginTop: 12 }}>Создать первый сезон</button>
          </Link>
        </div>
      )}

      {season && (
        <div className="row" style={{ gap: 16 }}>
          <StatsCard label="Номинаций" value={nominationsCount} />
          <StatsCard label="Проголосовало" value={`${codesUsed} / ${codesTotal}`} />
        </div>
      )}

      <div className="row" style={{ gap: 16 }}>
        <StatsCard label="Турниров BGB" value={bgbCount ?? 0} />
        <StatsCard label="Черновиков BGB" value={bgbDrafts ?? 0} />
      </div>

      <div className="card stack">
        <h2 style={{ fontSize: 18 }}>Быстрые действия</h2>
        <p className="muted" style={{ fontSize: 12, letterSpacing: '0.12em', textTransform: 'uppercase' }}>SWAG Awards</p>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <Link href="/admin/nominations"><button className="secondary">Номинации текущего сезона</button></Link>
          <Link href="/admin/archive"><button className="secondary">Прошлые года</button></Link>
          <Link href="/admin/codes"><button className="secondary">Коды голосующих</button></Link>
          <Link href="/admin/seasons"><button className="secondary">Сезоны</button></Link>
        </div>
        <p className="muted" style={{ fontSize: 12, letterSpacing: '0.12em', textTransform: 'uppercase' }}>Турниры и контент</p>
        <div className="row" style={{ flexWrap: 'wrap' }}>
          <Link href="/admin/bgb"><button className="secondary">BGB Cup</button></Link>
          <Link href="/admin/iceberg"><button className="secondary">Айсберг</button></Link>
          <Link href="/admin/dota"><button className="secondary">Dota 2</button></Link>
        </div>
      </div>
    </div>
  );
}
