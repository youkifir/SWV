'use client';

import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { BgbMatch, BgbRound, BgbTeam } from '@/lib/bgbTypes';
import TeamLogo from '@/components/bgb/TeamLogo';

type Props = { rounds: BgbRound[]; teams: BgbTeam[] };

function Side({ match, side, teams }: { match: BgbMatch; side: 'a' | 'b'; teams: Map<string, BgbTeam> }) {
  const teamId = side === 'a' ? match.team_a_id : match.team_b_id;
  const label = side === 'a' ? match.label_a : match.label_b;
  const score = side === 'a' ? match.score_a : match.score_b;
  const team = teamId ? teams.get(teamId) : undefined;
  const decided = Boolean(match.winner_id);
  const isWinner = decided && match.winner_id === teamId;
  const name = team?.name ?? label ?? 'Ожидается';

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '8px 10px',
        borderLeft: `3px solid ${isWinner ? 'var(--accent)' : 'transparent'}`,
        opacity: decided && !isWinner ? 0.55 : 1,
        color: team ? 'var(--text)' : 'var(--text-muted)',
        fontWeight: isWinner ? 700 : 500,
      }}
    >
      {team ? <TeamLogo name={team.name} url={team.logo_url} size={22} /> : <span style={{ width: 22 }} />}
      <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere', fontSize: 14, lineHeight: 1.25 }}>{name}</span>
      <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, minWidth: 16, textAlign: 'right' }}>{score ?? ''}</span>
    </div>
  );
}

function RoundColumn({ round, teams }: { round: BgbRound; teams: Map<string, BgbTeam> }) {
  return (
    <div style={{ width: 230, flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
      <p style={{ textAlign: 'center', fontSize: 12, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--accent)', marginBottom: 12, minHeight: 30 }}>
        {round.title}
      </p>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-around', gap: 16 }}>
        {round.matches.map((match) => (
          <div
            key={match.id}
            data-match={match.id}
            style={{ position: 'relative', zIndex: 1, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}
          >
            <Side match={match} side="a" teams={teams} />
            <div style={{ height: 1, background: 'var(--border)' }} />
            <Side match={match} side="b" teams={teams} />
            {match.note && <p className="muted" style={{ fontSize: 11, padding: '4px 10px 6px', borderTop: '1px solid var(--border)' }}>{match.note}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

// Сетка: раунды — колонки слева направо. Стадии («Верхняя сетка», «Нижняя сетка») лежат друг под другом,
// гранд-финал — отдельной колонкой справа. Линии соединяют матчи с тем, куда идёт победитель.
export default function Bracket({ rounds, teams }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [paths, setPaths] = useState<{ d: string; done: boolean }[]>([]);
  const [box, setBox] = useState({ w: 0, h: 0 });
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

  const measure = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const base = wrap.getBoundingClientRect();
    const rects = new Map<string, DOMRect>();
    wrap.querySelectorAll<HTMLElement>('[data-match]').forEach((el) => rects.set(el.dataset.match!, el.getBoundingClientRect()));
    const out: { d: string; done: boolean }[] = [];
    for (const round of rounds) {
      for (const m of round.matches) {
        if (!m.next_match_id) continue;
        const a = rects.get(m.id);
        const b = rects.get(m.next_match_id);
        if (!a || !b) continue;
        const x1 = a.right - base.left;
        const y1 = a.top - base.top + a.height / 2;
        const x2 = b.left - base.left;
        const y2 = b.top - base.top + b.height / 2;
        if (x2 <= x1) continue;
        const xm = x2 - 14;
        out.push({ d: `M${x1} ${y1}H${xm}V${y2}H${x2}`, done: Boolean(m.winner_id) });
      }
    }
    setPaths(out);
    setBox({ w: wrap.scrollWidth, h: wrap.scrollHeight });
  }, [rounds]);

  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (wrapRef.current) ro.observe(wrapRef.current);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  return (
    <div style={{ overflowX: 'auto', paddingBottom: 8 }}>
      <div ref={wrapRef} style={{ position: 'relative', width: 'max-content', minWidth: '100%', display: 'flex', alignItems: 'center', gap: 44 }}>
        <svg aria-hidden="true" width={box.w} height={box.h} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', zIndex: 0 }}>
          {paths.map((p, i) => (
            <path key={i} d={p.d} fill="none" stroke={p.done ? 'var(--accent)' : 'var(--border)'} strokeWidth={2} strokeLinejoin="round" />
          ))}
        </svg>

        <div className="stack" style={{ gap: 40 }}>
          {mainStages.map((stage) => (
            <div key={stage.name}>
              {stages.length > 1 && <h3 style={{ fontSize: 18, marginBottom: 14, color: 'var(--accent-strong)' }}>{stage.name}</h3>}
              <div style={{ display: 'flex', gap: 28, alignItems: 'stretch' }}>
                {stage.rounds.map((round) => <RoundColumn key={round.id} round={round} teams={teamMap} />)}
              </div>
            </div>
          ))}
        </div>

        {finalRound && <RoundColumn round={finalRound} teams={teamMap} />}
      </div>
    </div>
  );
}
