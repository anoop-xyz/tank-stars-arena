import { useState } from 'react';
import { net } from '@/net/client';
import { useSession } from '@/store/session';
import { sound } from '@/audio/sound';
import { Modal } from './Modal';
import { SettingsModal } from './SettingsModal';
import { HowToPlay } from './HowToPlay';

export function PauseMenu({ onClose }: { onClose: () => void }) {
  const room = useSession((s) => s.room);
  const [sub, setSub] = useState<'settings' | 'help' | 'confirm' | null>(null);
  const running = room?.phase === 'playing' || room?.phase === 'resolving';

  if (sub === 'settings') return <SettingsModal inGame onClose={() => setSub(null)} />;
  if (sub === 'help') return <HowToPlay onClose={() => setSub(null)} />;

  const click = (fn: () => void) => () => {
    sound.click();
    fn();
  };

  return (
    <Modal title={sub === 'confirm' ? 'Leave the battle?' : 'Menu'} onClose={onClose}>
      {sub === 'confirm' ? (
        <div className="stack">
          <p className="muted">{running ? 'Leaving now counts as a forfeit. Your opponent wins.' : 'You will return to the main menu.'}</p>
          {running ? (
            <>
              <button className="btn danger" onClick={click(() => { net.forfeit(); onClose(); })}>Forfeit match</button>
              <button className="btn secondary" onClick={click(() => net.leave())}>Forfeit & go to menu</button>
            </>
          ) : (
            <button className="btn danger" onClick={click(() => net.leave())}>Leave</button>
          )}
          <button className="btn secondary" onClick={click(() => setSub(null))}>Stay</button>
        </div>
      ) : (
        <div className="stack">
          <p className="muted small">The match keeps running while this menu is open.</p>
          <button className="btn primary" onClick={click(onClose)}>Resume</button>
          <button className="btn secondary" onClick={click(() => setSub('settings'))}>Settings</button>
          <button className="btn secondary" onClick={click(() => setSub('help'))}>How to play</button>
          <button className="btn ghost danger-text" onClick={click(() => setSub('confirm'))}>{running ? 'Forfeit' : 'Leave room'}</button>
        </div>
      )}
    </Modal>
  );
}
