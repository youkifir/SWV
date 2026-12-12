'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Icon, { PlaceBadge } from '@/components/Icon';
import Bracket from '@/components/bgb/Bracket';
import TeamLogo from '@/components/bgb/TeamLogo';
import TeamModal from '@/components/bgb/TeamModal';
import { formatRank } from '@/components/bgb/rank';
import type { BgbMatch } from '@/lib/bgbTypes';
import { BGB_STATUS_LABEL, type BgbFull, type BgbListItem, type BgbTeam } from '@/lib/bgbTypes';

function formatDate(date: string | null) {
  if (!date) return null;
  return new Date(`${date}T00:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

function BgbContent() {
  const router = useRouter();
  const params = useSearchParams();
  const [list, setList] = useState<BgbListItem[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [full, setFull] = useState<BgbFull | null>(null);
  const [loading, setLoading] = useState(false);
  const [openTeamId, setOpenTeamId] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    async function loadList() {
      try {
        const res = await fetch('/api/bgb', { cache: 'no-store' });
        const data = await res.json();
        if (data.ok) setList(data.tournaments);
      } catch {
        // список останется пустым
      }
      setListLoading(false);
    }
    loadList();
  }, []);

  // выбранный турнир: из ссылки ?t=..., иначе самый свежий
  const selectedId = params.get('t') && list.some((t) => t.id === params.get('t')) ? params.get('t')! : list[0]?.id ?? null;

  useEffect(() => {
    if (!selectedId) {
      setFull(null);
      return;
    }
    let cancelled = false;
    async function loadFull(id: string) {
      setLoading(true);
      try {
        const res = await fetch(`/api/bgb?id=${id}`, { cache: 'no-store' });
        const data = await res.json();
        if (!cancelled) setFull(data.ok ? data.full : null);
      } catch {
        if (!cancelled) setFull(null);
      }
      if (!cancelled) setLoading(false);
    }
    loadFull(selectedId);
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  // пока турнир идёт или есть матч в игре — тихо обновляем данные раз в 20 секунд
  const hasLive = Boolean(full && (full.tournament.status === 'live' || full.rounds.some((r) => r.matches.some((m) => m.status === 'live'))));
  useEffect(() => {
    if (!hasLive || !selectedId) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/bgb?id=${selectedId}`, { cache: 'no-store' });
        const data = await res.json();
        if (data.ok) setFull(data.full);
      } catch {
        // оставляем прежние данные
      }
    }, 20000);
    return () => clearInterval(timer);
  }, [hasLive, selectedId]);

  const liveMatches: { match: BgbMatch; round: string }[] = full ? full.rounds.flatMap((r) => r.matches.filter((m) => m.status === 'live').map((m) => ({ match: m, round: r.title }))) : [];
  const teamById = new Map((full?.teams ?? []).map((x) => [x.id, x]));
  const t = full?.tournament;
  const winnerTeam = full?.teams.find((x) => x.place === 1);
  const openTeam: BgbTeam | null = full?.teams.find((x) => x.id === openTeamId) ?? null;

  return (
    <main style={{ minHeight: '100vh', padding: '48px 24px 96px', maxWidth: 1100, margin: '0 auto' }}>
      <div style={{ textAlign: 'center', marginBottom: 32 }}>
        <span className="pill accent"><Icon name="bracket" size={14} /> Локальные турниры</span>
        <h1 className="gradient-text" style={{ fontSize: 'clamp(40px, 8vw, 72px)', marginTop: 16, lineHeight: 1 }}>BGB</h1>
        <p className="muted" style={{ fontSize: 17, marginTop: 10 }}>Benya Gaming Battle Cup</p>
      </div>

      {listLoading ? (
        <p className="muted" style={{ textAlign: 'center' }}>Загружаем…</p>
      ) : list.length === 0 ? (
        <div className="card" style={{ maxWidth: 480, margin: '0 auto', textAlign: 'center' }}>
          <p>Турниров пока нет — скоро здесь появится первый.</p>
        </div>
      ) : (
        <>
          {/* Выбор турнира */}
          <div className="row" style={{ justifyContent: 'center', flexWrap: 'wrap', marginBottom: 36 }}>
            {list.map((item) => (
              <button
                key={item.id}
                className={item.id === selectedId ? '' : 'secondary'}
                style={{ padding: '8px 16px', fontSize: 13 }}
                onClick={() => router.replace(`/bgb?t=${item.id}`, { scroll: false })}
              >
                {item.title}
                {item.status !== 'finished' && <span style={{ marginLeft: 8, opacity: 0.8 }}>· {BGB_STATUS_LABEL[item.status]}</span>}
              </button>
            ))}
          </div>

          {loading || !full || !t ? (
            <p className="muted" style={{ textAlign: 'center' }}>Загружаем…</p>
          ) : (
            <div className="stack" style={{ gap: 40 }}>
              {/* Шапка турнира */}
              <section className="card" style={{ padding: 0, overflow: 'hidden' }}>
                {t.banner_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.banner_url} alt="" style={{ width: '100%', maxHeight: 280, objectFit: 'cover', display: 'block' }} />
                )}
                <div style={{ padding: 28 }}>
                  <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <span className="pill accent">{BGB_STATUS_LABEL[t.status]}</span>
                    {t.game && <span className="pill">{t.game}</span>}
                    {formatDate(t.start_date) && <span className="pill">{formatDate(t.start_date)}</span>}
                  </div>
                  <h2 style={{ fontSize: 'clamp(28px, 5vw, 40px)', marginTop: 14, overflowWrap: 'anywhere' }}>{t.title}</h2>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 16, marginTop: 20 }}>
                    {t.entry_fee && (
                      <div><p className="muted" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.12em' }}>Взнос</p><p style={{ fontSize: 18, marginTop: 4 }}>{t.entry_fee}</p></div>
                    )}
                    {t.prize_pool && (
                      <div><p className="muted" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.12em' }}>Призовой фонд</p><p style={{ fontSize: 18, marginTop: 4 }}>{t.prize_pool}</p></div>
                    )}
                    <div><p className="muted" style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.12em' }}>Команд</p><p style={{ fontSize: 18, marginTop: 4 }}>{full.teams.length}</p></div>
                  </div>

                  {t.status === 'finished' && winnerTeam && (
                    <div className="row" style={{ marginTop: 24, gap: 14, padding: '14px 18px', border: '1px solid var(--accent)', borderRadius: 12, background: 'color-mix(in srgb, var(--accent) 10%, transparent)' }}>
                      <TeamLogo name={winnerTeam.name} url={winnerTeam.logo_url} size={48} />
                      <div>
                        <p className="row" style={{ gap: 6, color: 'var(--accent)', fontSize: 12, letterSpacing: '0.14em', textTransform: 'uppercase' }}><Icon name="crown" size={16} /> Победитель</p>
                        <p style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 800, overflowWrap: 'anywhere' }}>{winnerTeam.name}</p>
                      </div>
                    </div>
                  )}

                  {t.description && <p style={{ marginTop: 24, whiteSpace: 'pre-wrap', lineHeight: 1.6, color: 'var(--text-muted)' }}>{t.description}</p>}
                </div>
              </section>

              {/* Сейчас играют */}
              {liveMatches.length > 0 && (
                <section>
                  <h2 className="row" style={{ fontSize: 28, marginBottom: 16, gap: 12 }}>Сейчас играют <span className="live-badge">LIVE</span></h2>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
                    {liveMatches.map(({ match, round }) => {
                      const a = match.team_a_id ? teamById.get(match.team_a_id) : undefined;
                      const b = match.team_b_id ? teamById.get(match.team_b_id) : undefined;
                      return (
                        <div key={match.id} className="card match-live" style={{ textAlign: 'center' }}>
                          <p className="muted" style={{ fontSize: 12, letterSpacing: '0.12em', textTransform: 'uppercase' }}>{round}</p>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: 12, marginTop: 12 }}>
                            <div className="stack" style={{ alignItems: 'center', gap: 6 }}>
                              {a && <TeamLogo name={a.name} url={a.logo_url} size={44} />}
                              <strong style={{ overflowWrap: 'anywhere', lineHeight: 1.2 }}>{a?.name ?? match.label_a ?? 'Ожидается'}</strong>
                            </div>
                            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 36, color: 'var(--accent-strong)', whiteSpace: 'nowrap' }}>
                              {match.score_a ?? 0} : {match.score_b ?? 0}
                            </div>
                            <div className="stack" style={{ alignItems: 'center', gap: 6 }}>
                              {b && <TeamLogo name={b.name} url={b.logo_url} size={44} />}
                              <strong style={{ overflowWrap: 'anywhere', lineHeight: 1.2 }}>{b?.name ?? match.label_b ?? 'Ожидается'}</strong>
                            </div>
                          </div>
                          {match.note && <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>{match.note}</p>}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Сетка (шире основной колонки, чтобы помещалась без прокрутки) */}
              {full.rounds.length > 0 && (
                <section style={{ width: 'min(1500px, calc(100vw - 32px))', position: 'relative', left: '50%', transform: 'translateX(-50%)' }}>
                  <div className="spread" style={{ marginBottom: 20, flexWrap: 'wrap', gap: 10 }}>
                    <h2 style={{ fontSize: 28 }}>Турнирная сетка</h2>
                    <button className="secondary" style={{ padding: '6px 14px', fontSize: 12 }} onClick={() => setFullscreen(true)}>На весь экран</button>
                  </div>
                  <Bracket rounds={full.rounds} teams={full.teams} layout={full.tournament.bracket_layout} />
                  <p className="muted" style={{ fontSize: 12, marginTop: 8 }}>Наведите на команду (или нажмите), чтобы подсветить её путь по сетке.</p>
                </section>
              )}

              {/* Команды */}
              {full.teams.length > 0 && (
                <section>
                  <h2 style={{ fontSize: 28, marginBottom: 6 }}>Команды</h2>
                  <p className="muted" style={{ fontSize: 13, marginBottom: 20 }}>Нажмите на команду, чтобы увидеть состав и ранги игроков Dota 2.</p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 20 }}>
                    {full.teams.map((team) => (
                      <div
                        key={team.id}
                        className="card card-link stack"
                        role="button"
                        tabIndex={0}
                        onClick={() => setOpenTeamId(team.id)}
                        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpenTeamId(team.id))}
                        style={{ gap: 14, cursor: 'pointer' }}
                      >
                        <div className="row" style={{ gap: 12 }}>
                          <TeamLogo name={team.name} url={team.logo_url} size={52} />
                          <div style={{ minWidth: 0 }}>
                            <h3 style={{ fontSize: 20, overflowWrap: 'anywhere', lineHeight: 1.2 }}>{team.name}</h3>
                            {team.place && (
                              <p className="row" style={{ gap: 6, marginTop: 4, fontSize: 13 }} >
                                {team.place <= 3 ? <PlaceBadge place={team.place} size={20} /> : null}
                                <span className="muted">{team.place} место</span>
                              </p>
                            )}
                          </div>
                        </div>
                        {team.players.length > 0 && (
                          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {team.players.map((p) => (
                              <li key={p.id} className="spread" style={{ gap: 10, fontSize: 14 }}>
                                <span className="row" style={{ gap: 6, minWidth: 0 }}>
                                  {p.is_captain && <span style={{ color: 'var(--accent)' }} title="Капитан"><Icon name="star" size={13} /></span>}
                                  <span style={{ overflowWrap: 'anywhere' }}>{p.nickname}</span>
                                </span>
                                {formatRank(p.dota) ? (
                                  <span className="pill accent" style={{ flexShrink: 0, fontSize: 11 }}>{formatRank(p.dota)}</span>
                                ) : (
                                  p.role && <span className="muted" style={{ fontSize: 12, flexShrink: 0 }}>{p.role}</span>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}
      {fullscreen && full && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'var(--bg)', overflow: 'auto', padding: 16 }}>
          <div className="spread" style={{ marginBottom: 16 }}>
            <h2 style={{ fontSize: 22 }}>{full.tournament.title}</h2>
            <button className="secondary" onClick={() => setFullscreen(false)} style={{ padding: '6px 14px', fontSize: 12 }}>Закрыть</button>
          </div>
          <Bracket rounds={full.rounds} teams={full.teams} minScale={0.3} layout={full.tournament.bracket_layout} />
        </div>
      )}
      {openTeam && <TeamModal team={openTeam} onClose={() => setOpenTeamId(null)} />}
    </main>
  );
}

export default function BgbPage() {
  return (
    <Suspense fallback={<p className="muted" style={{ textAlign: 'center', padding: 48 }}>Загружаем…</p>}>
      <BgbContent />
    </Suspense>
  );
}
