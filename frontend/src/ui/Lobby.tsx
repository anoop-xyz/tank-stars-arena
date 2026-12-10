import { useState } from 'react';
import { net } from '@/net/client';
import { toast, useSession } from '@/store/session';
import { sound } from '@/audio/sound';

export function Lobby() {
  const { code, room, playerId } = useSession();
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const link = `${window.location.origin}/?room=${code}`;
  const me = playerId && room ? room.tanks[playerId].name : 'You';

  const copy = async (what: 'code' | 'link') => {
    sound.click();
    try {
      await navigator.clipboard.writeText(what === 'code' ? code ?? '' : link);
      setCopied(what);
      setTimeout(() => setCopied(null), 1600);
    } catch {
      toast('Copy failed. Select the code and copy it manually.', 'warn');
    }
  };

  const share = async () => {
    sound.click();
    try {
      await navigator.share({ title: 'Tank Stars Arena', text: `Battle me in Tank Stars Arena! Room ${code}`, url: link });
    } catch {
      /* user cancelled */
    }
  };

  return (
    <div className="center-screen fade-in">
      <div className="panel lobby">
        <h2 className="screen-title">Private Room</h2>
        <p className="muted">Send this code to a friend. The battle starts as soon as they join.</p>
        <button className="room-code" onClick={() => copy('code')} title="Click to copy">
          {code?.split('').map((d, i) => <span key={i}>{d}</span>)}
        </button>
        <div className="btn-row">
          <button className="btn secondary" onClick={() => copy('code')}>{copied === 'code' ? '✓ Copied' : 'Copy code'}</button>
          <button className="btn secondary" onClick={() => copy('link')}>{copied === 'link' ? '✓ Copied' : 'Copy invite link'}</button>
          {'share' in navigator && <button className="btn secondary" onClick={share}>Share…</button>}
        </div>

        <div className="versus">
          <div className="vs-slot ready">
            <div className="vs-avatar p1">🛡️</div>
            <span>{me}</span>
          </div>
          <div className="vs-mark">VS</div>
          <div className="vs-slot waiting">
            <div className="vs-avatar">
              <div className="spinner small" />
            </div>
            <span className="muted">Waiting…</span>
          </div>
        </div>

        <button className="btn ghost" onClick={() => { sound.click(); net.leave(); }}>
          Leave room
        </button>
      </div>
    </div>
  );
}
