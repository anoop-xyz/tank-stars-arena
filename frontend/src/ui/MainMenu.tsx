import { useEffect, useState } from 'react';
import type { BotDifficulty } from '@shared';
import { NAME_MAX_LENGTH } from '@shared';
import { net } from '@/net/client';
import { useSession } from '@/store/session';
import { useSettings } from '@/store/settings';
import { sound } from '@/audio/sound';
import { SettingsModal } from './SettingsModal';
import { HowToPlay } from './HowToPlay';

const DIFFICULTIES: { id: BotDifficulty; label: string; hint: string }[] = [
  { id: 'easy', label: 'Easy', hint: 'Wobbly aim. Great for learning.' },
  { id: 'normal', label: 'Normal', hint: 'A solid sparring partner.' },
  { id: 'hard', label: 'Hard', hint: 'Deadly accurate. Bring your A-game.' },
];

export function MainMenu() {
  const { connection, online, pendingJoinCode } = useSession();
  const settings = useSettings();
  const [difficulty, setDifficulty] = useState<BotDifficulty>('normal');
  const [code, setCode] = useState(pendingJoinCode ?? '');
  const [modal, setModal] = useState<'settings' | 'help' | null>(settings.seenTutorial ? null : 'help');
  const offline = connection !== 'online';

  useEffect(() => {
    if (!settings.name) settings.set({ name: `Tanker${Math.floor(100 + Math.random() * 900)}` });
    // Warm the game bundle while the player is choosing a mode.
    const t = setTimeout(() => import('@/game/createGame'), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (pendingJoinCode) setCode(pendingJoinCode);
  }, [pendingJoinCode]);

  const go = (fn: () => void) => () => {
    sound.click();
    fn();
  };

  const closeHelp = () => {
    settings.set({ seenTutorial: true });
    setModal(null);
  };

  return (
    <div className="menu fade-in">
      <header className="menu-header">
        <h1 className="logo">
          <span>TANK STARS</span>
          <span className="logo-sub">ARENA</span>
        </h1>
        <p className="tagline">Turn-based artillery. Two tanks. One survivor.</p>
      </header>

      <div className="name-row">
        <label htmlFor="name">Callsign</label>
        <input
          id="name"
          className="input"
          value={settings.name}
          maxLength={NAME_MAX_LENGTH}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => settings.set({ name: e.target.value })}
          placeholder="Your name"
        />
      </div>

      <div className="mode-grid">
        <section className="mode-card panel">
          <div className="mode-icon">🤖</div>
          <h2>Solo vs Bot</h2>
          <p className="muted">Practice against the computer. No waiting.</p>
          <div className="segmented" role="radiogroup" aria-label="Bot difficulty">
            {DIFFICULTIES.map((d) => (
              <button
                key={d.id}
                role="radio"
                aria-checked={difficulty === d.id}
                className={difficulty === d.id ? 'active' : ''}
                onClick={() => {
                  sound.click();
                  setDifficulty(d.id);
                }}
              >
                {d.label}
              </button>
            ))}
          </div>
          <p className="hint">{DIFFICULTIES.find((d) => d.id === difficulty)!.hint}</p>
          <button className="btn primary" disabled={offline} onClick={go(() => net.playBot(difficulty))}>
            Play
          </button>
        </section>

        <section className="mode-card panel">
          <div className="mode-icon">⚡</div>
          <h2>Quick Match</h2>
          <p className="muted">Get paired with the next player looking for a fight.</p>
          <div className="spacer" />
          <p className="hint">{online > 0 ? `${online} player${online === 1 ? '' : 's'} online` : ' '}</p>
          <button className="btn gold" disabled={offline} onClick={go(net.quickMatch)}>
            Find Match
          </button>
        </section>

        <section className={`mode-card panel ${pendingJoinCode ? 'highlight' : ''}`}>
          <div className="mode-icon">🎟️</div>
          <h2>Play a Friend</h2>
          <p className="muted">Create a private room and share the code, or enter one.</p>
          <button className="btn secondary" disabled={offline} onClick={go(net.createRoom)}>
            Create Room
          </button>
          <form
            className="join-row"
            onSubmit={(e) => {
              e.preventDefault();
              if (code.length === 6) go(() => net.joinRoom(code))();
            }}
          >
            <input
              className="input code-input"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              placeholder="Room code"
              aria-label="Room code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            />
            <button className="btn primary" type="submit" disabled={offline || code.length !== 6}>
              Join
            </button>
          </form>
        </section>
      </div>

      <footer className="menu-footer">
        <button className="link-btn" onClick={go(() => setModal('help'))}>How to play</button>
        <span className="sep">•</span>
        <button className="link-btn" onClick={go(() => setModal('settings'))}>Settings</button>
        <span className="sep">•</span>
        <span className={`status-dot ${connection}`} />
        <span className="muted small">{connection === 'online' ? 'Server online' : connection === 'connecting' ? 'Connecting…' : 'Offline'}</span>
      </footer>

      {modal === 'settings' && <SettingsModal onClose={() => setModal(null)} />}
      {modal === 'help' && <HowToPlay onClose={closeHelp} />}
    </div>
  );
}
