import { useEffect, useState } from 'react';
import { net } from '@/net/client';
import { useSession } from '@/store/session';
import { sound } from '@/audio/sound';

export function Searching() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const cancel = () => {
    sound.click();
    net.cancelQueue();
    useSession.setState({ screen: 'menu' });
  };

  return (
    <div className="center-screen fade-in">
      <div className="panel lobby">
        <div className="radar">
          <div className="radar-sweep" />
          <span>🎯</span>
        </div>
        <h2 className="screen-title">Finding an opponent</h2>
        <p className="muted">
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')} elapsed
        </p>
        {seconds >= 20 && (
          <p className="hint">
            Nobody around right now? Invite a friend with a private room, or practice against a bot.
          </p>
        )}
        <div className="btn-row">
          {seconds >= 20 && (
            <button className="btn primary" onClick={() => { sound.click(); net.playBot('normal'); }}>
              Play a bot instead
            </button>
          )}
          <button className="btn ghost" onClick={cancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
