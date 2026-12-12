'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import Icon from '@/components/Icon';
import TeamLogo from '@/components/bgb/TeamLogo';
import { BGB10, computeLayout, type Box } from '@/lib/bgbTemplates';
import type { BgbMatch, BgbRound, BgbTeam } from '@/lib/bgbTypes';

type Props = { rounds: BgbRound[]; teams: BgbTeam[]; minScale?: number };

const LAYOUT = computeLayout(BGB10);
const MATCH_META = new Map(
  BGB10.matches.map((m) => {
    const a = LAYOUT.boxes.find((b) => b.id === `${m.key}:a`)!;
    const b = LAYOUT.boxes.find((bx) => bx.id === `${m.key}:b`)!;
    return [m.key, { jx: m.jx - BGB10.offsetX, mid: (a.cy + b.cy) / 2 }];
  })
);

// Сетка в точности по схеме турнира: каждая клетка — сторона матча, линии ведут в клетку следующего матча.
// Масштабируется под ширину экрана, горизонтальной прокрутки нет (кроме очень узких экранов).
export default function BracketTemplate({ rounds, teams, minScale = 0.5 }: Props) {
  const outerRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, overflow: false });
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const focusId = hoverId ?? pinnedId;

  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const matchByKey = new Map<string, BgbMatch>();
  for (const r of rounds) for (const m of r.matches) if (m.layout_key) matchByKey.set(m.layout_key, m);

  useLayoutEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;
    const update = () => {
      let scale = Math.min(1, outer.clientWidth / BGB10.width);
      let overflow = false;
      if (scale < minScale) {
        scale = minScale;
        overflow = true;
      }
      setFit((p) => (p.scale === scale && p.overflow === overflow ? p : { scale, overflow }));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(outer);
    return () => ro.disconnect();
  }, [minScale]);

  const renderBox = (box: Box) => {
    const match = matchByKey.get(box.matchKey);
    const teamId = match ? (box.side === 'a' ? match.team_a_id : match.team_b_id) : null;
    const label = match ? (box.side === 'a' ? match.label_a : match.label_b) : null;
    const score = match ? (box.side === 'a' ? match.score_a : match.score_b) : null;
    const team = teamId ? teamMap.get(teamId) : undefined;
    const finished = match?.status === 'finished' && Boolean(match?.winner_id);
    const isWinner = finished && match?.winner_id === teamId;
    const focused = Boolean(focusId) && focusId === teamId;
    const big = box.h > 40;

    return (
      <div
        key={box.id}
        onMouseEnter={() => teamId && setHoverId(teamId)}
        onMouseLeave={() => setHoverId(null)}
        onClick={() => teamId && setPinnedId((p) => (p === teamId ? null : teamId))}
        className={match?.status === 'live' ? 'match-live' : undefined}
        style={{
          position: 'absolute',
          left: box.x,
          top: box.y,
          width: box.w,
          height: box.h,
          boxSizing: 'border-box',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '0 8px',
          background: focused ? 'color-mix(in srgb, var(--accent) 16%, var(--surface))' : 'var(--surface)',
          border: `1px solid ${isWinner || focused ? 'var(--accent)' : 'var(--border)'}`,
          borderRadius: 6,
          overflow: 'hidden',
          cursor: teamId ? 'pointer' : 'default',
          opacity: finished && !isWinner && !focused ? 0.55 : 1,
          color: team ? 'var(--text)' : 'var(--text-muted)',
          fontWeight: isWinner ? 700 : 500,
          zIndex: 1,
        }}
      >
        {team && big && <TeamLogo name={team.name} url={team.logo_url} size={24} />}
        <span
          style={{
            flex: 1,
            minWidth: 0,
            fontSize: big ? 14 : 12,
            lineHeight: 1.15,
            overflowWrap: 'anywhere',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
          title={team?.name}
        >
          {team?.name ?? label ?? ''}
        </span>
        {score !== null && (
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: big ? 18 : 14, color: match?.status === 'live' ? 'var(--accent-strong)' : undefined }}>
            {score}
          </span>
        )}
      </div>
    );
  };

  const gf = matchByKey.get('GF');
  const champion = gf?.status === 'finished' && gf.winner_id ? teamMap.get(gf.winner_id) : undefined;
  const c = LAYOUT.champion;

  return (
    <div ref={outerRef} style={{ width: '100%', overflowX: fit.overflow ? 'auto' : 'hidden' }}>
      <div style={{ position: 'relative', width: BGB10.width * fit.scale, height: BGB10.height * fit.scale }}>
        <div style={{ position: 'absolute', left: 0, top: 0, width: BGB10.width, height: BGB10.height, transform: `scale(${fit.scale})`, transformOrigin: '0 0' }}>
          <svg aria-hidden="true" width={BGB10.width} height={BGB10.height} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
            {LAYOUT.lines.map((l) => {
              const m = matchByKey.get(l.matchKey);
              const done = m?.status === 'finished';
              const hot = focusId ? m?.winner_id === focusId : done;
              return <path key={l.matchKey} d={l.d} fill="none" stroke={hot ? 'var(--accent)' : 'var(--border)'} strokeWidth={hot && focusId ? 3 : 2} strokeLinejoin="round" />;
            })}
          </svg>

          {LAYOUT.boxes.map(renderBox)}

          {/* LIVE-метки у идущих матчей */}
          {[...matchByKey.entries()].filter(([, m]) => m.status === 'live').map(([key]) => {
            const meta = MATCH_META.get(key);
            return meta ? (
              <span key={`live-${key}`} className="live-badge" style={{ position: 'absolute', left: meta.jx - 22, top: meta.mid - 9, fontSize: 10, padding: '1px 7px', zIndex: 2 }}>LIVE</span>
            ) : null;
          })}

          {/* Клетка победителя турнира */}
          <div
            style={{
              position: 'absolute', left: c.x, top: c.y, width: c.w, height: c.h, boxSizing: 'border-box',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, textAlign: 'center', padding: 8,
              border: `1px solid ${champion ? 'var(--accent)' : 'var(--border)'}`, borderRadius: 8,
              background: champion ? 'color-mix(in srgb, var(--accent) 12%, var(--surface))' : 'var(--surface)',
            }}
          >
            <span className="row" style={{ gap: 6, fontSize: 11, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--accent)' }}>
              <Icon name="crown" size={16} /> Победитель
            </span>
            {champion && (
              <span className="row" style={{ gap: 8, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 18, justifyContent: 'center' }}>
                <TeamLogo name={champion.name} url={champion.logo_url} size={28} />
                <span style={{ overflowWrap: 'anywhere' }}>{champion.name}</span>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
