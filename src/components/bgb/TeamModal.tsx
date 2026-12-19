'use client';

import { useEffect, useState } from 'react';
import Icon, { PlaceBadge } from '@/components/Icon';
import TeamLogo from '@/components/bgb/TeamLogo';
import { formatRank } from '@/components/bgb/rank';
import type { BgbPlayer, BgbTeam } from '@/lib/bgbTypes';

function RankDetails({ player }: { player: BgbPlayer }) {
  const d = player.dota;
  if (!player.dota_player_id) {
    return <p className="muted" style={{ fontSize: 13 }}>Профиль Dota для этого игрока не привязан.</p>;
  }
  if (!d) {
    return <p className="muted" style={{ fontSize: 13 }}>Не удалось получить данные Dota — попробуйте позже.</p>;
  }
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="row" style={{ gap: 12 }}>
        {d.avatarUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={d.avatarUrl} alt="" style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'cover' }} />
        )}
        <div style={{ minWidth: 0 }}>
          <p style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 800, color: 'var(--accent-strong)' }}>
            {d.medal ? formatRank(d) : 'Ранг скрыт'}
          </p>
          {d.personaName && <p className="muted" style={{ fontSize: 13, overflowWrap: 'anywhere' }}>Steam: {d.personaName}</p>}
        </div>
      </div>
      {d.isImmortal && d.leaderboardRank && <p style={{ fontSize: 14 }}>Место в мировом лидерборде: #{d.leaderboardRank}</p>}
      <p className="muted" style={{ fontSize: 12 }}>
        Показана медаль из OpenDota: точный MMR Valve не публикует. Данные обновляются раз в несколько минут.
      </p>
      <a href={`https://www.opendota.com/players/${d.steamAccountId}`} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline', fontSize: 14 }}>
        Профиль на OpenDota
      </a>
    </div>
  );
}

// Окно команды: состав, а по клику на игрока — его ранг Dota 2.
export default function TeamModal({ team, onClose }: { team: BgbTeam; onClose: () => void }) {
  const [selectedId, setSelectedId] = useState<string | null>(team.players.length === 1 ? team.players[0].id : null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={team.name}
        onClick={(e) => e.stopPropagation()}
        style={{ width: '100%', maxWidth: 520, maxHeight: '88vh', overflowY: 'auto', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, padding: 24, boxShadow: 'var(--shadow)' }}
      >
        <div className="spread" style={{ gap: 12, alignItems: 'flex-start' }}>
          <div className="row" style={{ gap: 14, minWidth: 0 }}>
            <TeamLogo name={team.name} url={team.logo_url} size={60} />
            <div style={{ minWidth: 0 }}>
              <h3 style={{ fontSize: 24, overflowWrap: 'anywhere', lineHeight: 1.2 }}>{team.name}</h3>
              {team.place && (
                <p className="row" style={{ gap: 6, marginTop: 4, fontSize: 13 }}>
                  {team.place <= 3 && <PlaceBadge place={team.place} size={20} />}
                  <span className="muted">{team.place} место</span>
                </p>
              )}
            </div>
          </div>
          <button className="secondary" onClick={onClose} style={{ padding: '6px 12px', fontSize: 12, flexShrink: 0 }}>Закрыть</button>
        </div>

        <div className="stack" style={{ gap: 8, marginTop: 20 }}>
          {team.players.length === 0 && <p className="muted">Состав пока не указан.</p>}
          {team.players.map((p) => {
            const open = selectedId === p.id;
            const rank = formatRank(p.dota);
            return (
              <div key={p.id} style={{ border: `1px solid ${open ? 'var(--accent)' : 'var(--border)'}`, borderRadius: 10, overflow: 'hidden' }}>
                <button
                  className="secondary"
                  aria-expanded={open}
                  onClick={() => setSelectedId(open ? null : p.id)}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderRadius: 0, boxShadow: 'none', textAlign: 'left', padding: '10px 14px', transform: 'none' }}
                >
                  <span className="row" style={{ gap: 8, minWidth: 0 }}>
                    {p.is_captain && <span style={{ color: 'var(--accent)' }} title="Капитан"><Icon name="star" size={14} /></span>}
                    <span style={{ overflowWrap: 'anywhere', fontWeight: 600 }}>{p.nickname}</span>
                    {p.role && <span className="muted" style={{ fontSize: 12, fontWeight: 400 }}>{p.role}</span>}
                  </span>
                  {rank && <span className="pill accent" style={{ flexShrink: 0 }}>{rank}</span>}
                </button>
                {open && <div style={{ padding: '12px 14px', borderTop: '1px solid var(--border)' }}><RankDetails player={p} /></div>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
