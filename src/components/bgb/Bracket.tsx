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

// Сетка: раунды — колонки слева направо, внутри стадии («Верхняя сетка», «Плей-офф» и т.д.).
// Колонки с меньшим числом матчей центрируются, получается «дерево».
export default function Bracket({ rounds, teams }: Props) {
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const stages: { name: string; rounds: BgbRound[] }[] = [];
  for (const round of rounds) {
    let stage = stages.find((s) => s.name === round.stage);
    if (!stage) stages.push((stage = { name: round.stage, rounds: [] }));
    stage.rounds.push(round);
  }

  return (
    <div className="stack" style={{ gap: 28 }}>
      {stages.map((stage) => (
        <div key={stage.name}>
          {stages.length > 1 && (
            <h3 style={{ fontSize: 18, marginBottom: 14, color: 'var(--accent-strong)' }}>{stage.name}</h3>
          )}
          <div style={{ overflowX: 'auto', paddingBottom: 8 }}>
            <div style={{ display: 'flex', gap: 28, alignItems: 'stretch', minWidth: 'min-content' }}>
              {stage.rounds.map((round) => (
                <div key={round.id} style={{ width: 230, flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
                  <p style={{ textAlign: 'center', fontSize: 12, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--accent)', marginBottom: 12 }}>
                    {round.title}
                  </p>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-around', gap: 16 }}>
                    {round.matches.map((match) => (
                      <div key={match.id} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden' }}>
                        <Side match={match} side="a" teams={teamMap} />
                        <div style={{ height: 1, background: 'var(--border)' }} />
                        <Side match={match} side="b" teams={teamMap} />
                        {match.note && (
                          <p className="muted" style={{ fontSize: 11, padding: '4px 10px 6px', borderTop: '1px solid var(--border)' }}>{match.note}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
