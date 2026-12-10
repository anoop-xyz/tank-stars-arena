import { useEffect, useState } from 'react';
import { otherPlayer, type PlayerId, type PlayerStats } from '@shared';
import { net } from '@/net/client';
import { useDisplay, useSession } from '@/store/session';
import { sound } from '@/audio/sound';

const REASON: Record<string, (winner: string, loser: string) => string> = {
  destroyed: (_w, l) => `${l}'s tank was destroyed.`,
  forfeit: (_w, l) => `${l} forfeited the match.`,
  disconnect: (_w, l) => `${l} disconnected.`,
  draw: () => 'Both tanks were destroyed at once.',
};

function accuracy(s: PlayerStats) {
  return s.shots ? `${Math.round((s.hits / s.shots) * 100)}%` : '—';
}

export function EndOverlay() {
  const room = useSession((s) => s.room);
  const me = useSession((s) => s.playerId) ?? 'p1';
  const animating = useDisplay((s) => s.animating);
  const [visible, setVisible] = useState(false);
  const ended = room?.phase === 'ended' && !animating;

  useEffect(() => {
    if (!ended) {
      setVisible(false);
      return;
    }
    const t = setTimeout(() => {
      setVisible(true);
      if (room?.winner === me) sound.victory();
      else sound.defeat();
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended]);

  if (!room || !visible) return null;
  const opp: PlayerId = otherPlayer(me);
  const result = room.endReason === 'draw' ? 'draw' : room.winner === me ? 'win' : 'lose';
  const loser = room.winner ? room.tanks[otherPlayer(room.winner)].name : '';
  const winnerName = room.winner ? room.tanks[room.winner].name : '';
  const reason = REASON[room.endReason ?? 'destroyed'](winnerName, loser);
  const oppGone = !room.tanks[opp].connected;
  const iWant = room.rematch[me];
  const theyWant = room.rematch[opp];

  const rows: [string, (s: PlayerStats) => string | number][] = [
    ['Shots fired', (s) => s.shots],
    ['Accuracy', accuracy],
    ['Damage dealt', (s) => s.damageDealt],
    ['Biggest hit', (s) => s.biggestHit],
    ['Repaired', (s) => s.healed],
  ];

  return (
    <div className="end-overlay fade-in">
      <div className={`end-card panel pop-in ${result}`}>
        <div className="end-title">{result === 'win' ? 'VICTORY' : result === 'lose' ? 'DEFEAT' : 'DRAW'}</div>
        <p className="end-reason">{reason}</p>

        <table className="stats-table">
          <thead>
            <tr>
              <th />
              <th className="p1">{room.tanks.p1.name}{me === 'p1' ? ' (you)' : ''}</th>
              <th className="p2">{room.tanks.p2.name}{me === 'p2' ? ' (you)' : ''}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, fn]) => (
              <tr key={label}>
                <td>{label}</td>
                <td>{fn(room.stats.p1)}</td>
                <td>{fn(room.stats.p2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="end-actions">
          <button
            className="btn gold"
            disabled={iWant || oppGone}
            onClick={() => {
              sound.click();
              net.rematch();
            }}
          >
            {oppGone ? 'Opponent left' : iWant ? 'Waiting for opponent…' : theyWant ? 'Accept rematch!' : 'Rematch'}
          </button>
          <button className="btn secondary" onClick={() => { sound.click(); net.leave(); }}>
            Main menu
          </button>
        </div>
        {theyWant && !iWant && !oppGone && <p className="hint pulse">{room.tanks[opp].name} wants a rematch!</p>}
      </div>
    </div>
  );
}
