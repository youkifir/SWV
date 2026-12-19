'use client';

import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { BgbMatch, BgbRound, BgbTeam } from '@/lib/bgbTypes';
import TeamLogo from '@/components/bgb/TeamLogo';
import BracketTemplate from '@/components/bgb/BracketTemplate';

type Props = { rounds: BgbRound[]; teams: BgbTeam[]; minScale?: number; layout?: string };

const COL_W = 210;

function Side({ match, side, teams, focusId, onHover, onPin }: {
  match: BgbMatch; side: 'a' | 'b'; teams: Map<string, BgbTeam>;
  focusId: string | null; onHover: (id: string | null) => void; onPin: (id: string) => void;
}) {
  const teamId = side === 'a' ? match.team_a_id : match.team_b_id;
  const label = side === 'a' ? match.label_a : match.label_b;
  const score = side === 'a' ? match.score_a : match.score_b;
  const team = teamId ? teams.get(teamId) : undefined;
  const finished = match.status === 'finished' && Boolean(match.winner_id);
  const isWinner = finished && match.winner_id === teamId;
  const focused = Boolean(focusId) && focusId === teamId;

  return (
    <div
      onMouseEnter={() => teamId && onHover(teamId)}
      onMouseLeave={() => onHover(null)}
      onClick={() => teamId && onPin(teamId)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '8px 10px',
        cursor: teamId ? 'pointer' : 'default',
        borderLeft: `3px solid ${isWinner || focused ? 'var(--accent)' : 'transparent'}`,
        background: focused ? 'color-mix(in srgb, var(--accent) 14%, transparent)' : 'transparent',
        opacity: finished && !isWinner && !focused ? 0.55 : 1,
        color: team ? 'var(--text)' : 'var(--text-muted)',
        fontWeight: isWinner ? 700 : 500,
      }}
    >
      {team ? <TeamLogo name={team.name} url={team.logo_url} size={22} /> : <span style={{ width: 22 }} />}
      <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere', fontSize: 14, lineHeight: 1.25 }}>{team?.name ?? label ?? 'Ожидается'}</span>
      <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, minWidth: 16, textAlign: 'right', color: match.status === 'live' ? 'var(--accent-strong)' : undefined }}>
        {score ?? ''}
      </span>
    </div>
  );
}

function RoundColumn({ round, teams, focusId, onHover, onPin }: {
  round: BgbRound; teams: Map<string, BgbTeam>; focusId: string | null; onHover: (id: string | null) => void; onPin: (id: string) => void;
}) {
  return (
    <div style={{ width: COL_W, flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
      <p style={{ textAlign: 'center', fontSize: 12, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--accent)', marginBottom: 12, minHeight: 30 }}>
        {round.title}
      </p>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-around', gap: 16 }}>
        {round.matches.map((match) => {
          const dim = Boolean(focusId) && match.team_a_id !== focusId && match.team_b_id !== focusId;
          return (
            <div
              key={match.id}
              data-match={match.id}
              className={match.status === 'live' ? 'match-live' : undefined}
              style={{ position: 'relative', zIndex: 1, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', opacity: dim ? 0.3 : 1, transition: 'opacity .15s ease' }}
            >
              {match.status === 'live' && (
                <div style={{ padding: '4px 10px', background: 'color-mix(in srgb, var(--accent) 12%, transparent)' }}>
                  <span className="live-badge">LIVE</span>
                </div>
              )}
              <Side match={match} side="a" teams={teams} focusId={focusId} onHover={onHover} onPin={onPin} />
              <div style={{ height: 1, background: 'var(--border)' }} />
              <Side match={match} side="b" teams={teams} focusId={focusId} onHover={onHover} onPin={onPin} />
              {match.note && <p className="muted" style={{ fontSize: 11, padding: '4px 10px 6px', borderTop: '1px solid var(--border)' }}>{match.note}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Сетка сама подгоняется под ширину экрана (масштабом), без горизонтальной прокрутки.
// Если масштаб получился бы мельче minScale — включается прокрутка. Наведите на команду (или нажмите),
// чтобы подсветить её путь по сетке. Линии соединяют матчи с тем, куда идёт победитель.
function BracketAuto({ rounds, teams, minScale = 0.5 }: Props) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, w: 0, h: 0, overflow: false });
  const [paths, setPaths] = useState<{ d: string; winner: string | null; done: boolean }[]>([]);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const focusId = hoverId ?? pinnedId;
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  const stages: { name: string; rounds: BgbRound[] }[] = [];
  for (const round of rounds) {
    let stage = stages.find((s) => s.name === round.stage);
    if (!stage) stages.push((stage = { name: round.stage, rounds: [] }));
    stage.rounds.push(round);
  }
  const last = stages[stages.length - 1];
  const finalRound = stages.length > 1 && last.rounds.length === 1 && last.rounds[0].matches.length === 1 ? last.rounds[0] : null;
  const mainStages = finalRound ? stages.slice(0, -1) : stages;

  const recalc = useCallback(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;
    const w = inner.offsetWidth;
    const h = inner.offsetHeight;
    if (!w) return;
    let scale = Math.min(1, outer.clientWidth / w);
    let overflow = false;
    if (scale < minScale) {
      scale = minScale;
      overflow = true;
    }
    setFit((prev) => (prev.scale === scale && prev.w === w && prev.h === h && prev.overflow === overflow ? prev : { scale, w, h, overflow }));
  }, [minScale]);

  const measure = useCallback(() => {
    const inner = innerRef.current;
    if (!inner) return;
    const sc = fit.scale || 1;
    const base = inner.getBoundingClientRect();
    const rects = new Map<string, DOMRect>();
    inner.querySelectorAll<HTMLElement>('[data-match]').forEach((el) => rects.set(el.dataset.match!, el.getBoundingClientRect()));
    const out: { d: string; winner: string | null; done: boolean }[] = [];
    for (const round of rounds) {
      for (const m of round.matches) {
        if (!m.next_match_id) continue;
        const a = rects.get(m.id);
        const b = rects.get(m.next_match_id);
        if (!a || !b) continue;
        const x1 = (a.right - base.left) / sc;
        const y1 = (a.top - base.top + a.height / 2) / sc;
        const x2 = (b.left - base.left) / sc;
        const y2 = (b.top - base.top + b.height / 2) / sc;
        if (x2 <= x1) continue;
        out.push({ d: `M${x1} ${y1}H${x2 - 14}V${y2}H${x2}`, winner: m.status === 'finished' ? m.winner_id : null, done: m.status === 'finished' });
      }
    }
    setPaths(out);
  }, [rounds, fit.scale]);

  useLayoutEffect(() => {
    recalc();
    measure();
    const ro = new ResizeObserver(() => {
      recalc();
      measure();
    });
    if (outerRef.current) ro.observe(outerRef.current);
    if (innerRef.current) ro.observe(innerRef.current);
    return () => ro.disconnect();
  }, [recalc, measure, teams]);

  const column = (round: BgbRound) => (
    <RoundColumn key={round.id} round={round} teams={teamMap} focusId={focusId} onHover={setHoverId} onPin={(id) => setPinnedId((p) => (p === id ? null : id))} />
  );

  return (
    <div ref={outerRef} style={{ width: '100%', overflowX: fit.overflow ? 'auto' : 'hidden' }}>
      <div style={{ position: 'relative', width: fit.w ? fit.w * fit.scale : '100%', height: fit.h ? fit.h * fit.scale : undefined }}>
        <div
          ref={innerRef}
          style={{ position: 'absolute', left: 0, top: 0, width: 'max-content', transform: `scale(${fit.scale})`, transformOrigin: '0 0', display: 'flex', alignItems: 'center', gap: 36 }}
        >
          <svg aria-hidden="true" width={fit.w} height={fit.h} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', zIndex: 0 }}>
            {paths.map((p, i) => {
              const hot = focusId ? p.winner === focusId : p.done;
              return <path key={i} d={p.d} fill="none" stroke={hot ? 'var(--accent)' : 'var(--border)'} strokeWidth={hot && focusId ? 3 : 2} strokeLinejoin="round" />;
            })}
          </svg>

          <div className="stack" style={{ gap: 40 }}>
            {mainStages.map((stage) => (
              <div key={stage.name}>
                {stages.length > 1 && <h3 style={{ fontSize: 18, marginBottom: 14, color: 'var(--accent-strong)' }}>{stage.name}</h3>}
                <div style={{ display: 'flex', gap: 24, alignItems: 'stretch' }}>{stage.rounds.map(column)}</div>
              </div>
            ))}
          </div>

          {finalRound && column(finalRound)}
        </div>
      </div>
    </div>
  );
}

// Для турниров с готовым шаблоном (как на картинке BGB Cup) — точная схема, иначе — автосетка
export default function Bracket(props: Props) {
  const useTemplate = props.layout === 'bgb10' && props.rounds.some((r) => r.matches.some((m) => m.layout_key));
  return useTemplate ? <BracketTemplate rounds={props.rounds} teams={props.teams} minScale={props.minScale} /> : <BracketAuto {...props} />;
}
