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

const ICE = '#bfe8ff';
const ICICLES = 'polygon(0 0,100% 0,100% 20%,95% 75%,90% 20%,80% 20%,76% 100%,72% 20%,52% 20%,46% 65%,40% 20%,22% 20%,18% 90%,14% 20%,0 20%)';
const SNOW = 'radial-gradient(1.5px 1.5px at 20px 30px, rgba(255,255,255,.55), transparent), radial-gradient(1px 1px at 90px 80px, rgba(255,255,255,.4), transparent), radial-gradient(1.5px 1.5px at 160px 20px, rgba(255,255,255,.6), transparent)';

// Сетка в точности по схеме турнира: каждая клетка — сторона матча, линии ведут в клетку следующего матча.
// Оформление — «ледяное»: клетки со снежной шапкой и сосульками, светящиеся линии.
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

  // Ледяная клетка: тёмная плитка, светящаяся рамка, снежная шапка сверху и сосульки снизу
  const cell = (id: string, box: { x: number; y: number; w: number; h: number }, opts: { gold?: boolean; live?: boolean; dim?: boolean; onEnter?: () => void; onLeave?: () => void; onClick?: () => void; clickable?: boolean }, children: React.ReactNode) => {
    const edge = opts.gold ? 'var(--accent)' : ICE;
    const glow = opts.gold ? 'color-mix(in srgb, var(--accent) 55%, transparent)' : 'rgba(130,200,255,.55)';
    return (
      <div
        key={id}
        onMouseEnter={opts.onEnter}
        onMouseLeave={opts.onLeave}
        onClick={opts.onClick}
        className={opts.live ? 'match-live' : undefined}
        style={{ position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, zIndex: 1, opacity: opts.dim ? 0.5 : 1, cursor: opts.clickable ? 'pointer' : 'default', transition: 'opacity .15s ease' }}
      >
        <div
          style={{
            position: 'absolute', inset: 0, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 6, padding: '4px 8px 0', overflow: 'hidden',
            background: 'linear-gradient(#0e1d42, #08122b)', border: `2px solid ${edge}`, borderRadius: 8,
            boxShadow: `0 0 10px ${glow}, inset 0 0 8px rgba(130,200,255,.18)`, color: '#eaf6ff',
          }}
        >
          {children}
        </div>
        <div aria-hidden="true" style={{ position: 'absolute', left: 4, right: 4, top: -3, height: 7, borderRadius: '6px 6px 2px 2px', background: 'linear-gradient(#ffffff, #d4ecff)', boxShadow: '0 0 6px rgba(255,255,255,.5)' }} />
        <div aria-hidden="true" style={{ position: 'absolute', left: 8, right: 8, top: '100%', marginTop: -1, height: 9, background: '#d9efff', opacity: 0.85, clipPath: ICICLES }} />
      </div>
    );
  };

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

    return cell(
      box.id,
      box,
      {
        gold: isWinner || focused,
        live: match?.status === 'live',
        dim: finished && !isWinner && !focused,
        clickable: Boolean(teamId),
        onEnter: () => teamId && setHoverId(teamId),
        onLeave: () => setHoverId(null),
        onClick: () => teamId && setPinnedId((p) => (p === teamId ? null : teamId)),
      },
      <>
        {team && big && <TeamLogo name={team.name} url={team.logo_url} size={28} />}
        <span
          title={team?.name}
          style={{
            flex: 1, minWidth: 0, fontSize: !team && !label && box.hint ? 10 : big ? 15 : 12, lineHeight: 1.15, fontWeight: isWinner ? 700 : 500, overflowWrap: 'anywhere',
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', color: team ? '#eaf6ff' : 'rgba(234,246,255,.45)',
          }}
        >
          {team?.name ?? label ?? box.hint ?? ''}
        </span>
        {score !== null && (
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: big ? 20 : 14, color: match?.status === 'live' ? 'var(--accent-strong)' : '#eaf6ff' }}>{score}</span>
        )}
      </>
    );
  };

  const gf = matchByKey.get('GF');
  const champion = gf?.status === 'finished' && gf.winner_id ? teamMap.get(gf.winner_id) : undefined;
  const c = LAYOUT.champion;

  return (
    <div
      style={{
        borderRadius: 16, border: '1px solid #1f3a6e', padding: 12,
        background: `${SNOW}, radial-gradient(900px 500px at 25% 0%, #17306b 0%, transparent 60%), radial-gradient(700px 420px at 95% 100%, #1b3069 0%, transparent 55%), linear-gradient(#0a1430, #050b1c)`,
        backgroundSize: '200px 120px, auto, auto, auto',
        boxShadow: 'inset 0 0 40px rgba(120,180,255,.12)',
      }}
    >
      <div ref={outerRef} style={{ width: '100%', overflowX: fit.overflow ? 'auto' : 'hidden' }}>
        <div style={{ position: 'relative', width: BGB10.width * fit.scale, height: BGB10.height * fit.scale }}>
          <div style={{ position: 'absolute', left: 0, top: 0, width: BGB10.width, height: BGB10.height, transform: `scale(${fit.scale})`, transformOrigin: '0 0' }}>
            <svg aria-hidden="true" width={BGB10.width} height={BGB10.height} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', overflow: 'visible' }}>
              {LAYOUT.lines.map((l) => {
                const m = matchByKey.get(l.matchKey);
                const done = m?.status === 'finished';
                const hot = focusId ? m?.winner_id === focusId : done;
                return (
                  <path
                    key={l.matchKey}
                    d={l.d}
                    fill="none"
                    stroke={hot ? 'var(--accent)' : '#9fd8ff'}
                    strokeOpacity={hot ? 1 : 0.8}
                    strokeWidth={hot && focusId ? 3 : 2}
                    strokeLinejoin="round"
                    style={{ filter: `drop-shadow(0 0 4px ${hot ? 'color-mix(in srgb, var(--accent) 70%, transparent)' : 'rgba(140,210,255,.9)'})` }}
                  />
                );
              })}
            </svg>

            {LAYOUT.boxes.map(renderBox)}

            {[...matchByKey.entries()].filter(([, m]) => m.status === 'live').map(([key]) => {
              const meta = MATCH_META.get(key);
              return meta ? (
                <span key={`live-${key}`} className="live-badge" style={{ position: 'absolute', left: meta.jx - 22, top: meta.mid - 9, fontSize: 10, padding: '1px 7px', zIndex: 2 }}>LIVE</span>
              ) : null;
            })}

            {/* Клетка победителя турнира */}
            {cell('champion', c, { gold: Boolean(champion) },
              <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, textAlign: 'center' }}>
                <span className="row" style={{ gap: 6, fontSize: 11, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'var(--accent)' }}>
                  <Icon name="crown" size={16} /> Победитель
                </span>
                {champion && (
                  <span className="row" style={{ gap: 8, fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 20, justifyContent: 'center' }}>
                    <TeamLogo name={champion.name} url={champion.logo_url} size={30} />
                    <span style={{ overflowWrap: 'anywhere' }}>{champion.name}</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
