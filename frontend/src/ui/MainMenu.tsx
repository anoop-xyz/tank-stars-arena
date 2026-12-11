// Home screen: a living battlefield with your tank front and centre.
// Vault on the left, settings top-right, mode picker + PLAY bottom-right.

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { NAME_MAX_LENGTH, SKINS, type BotDifficulty } from '@shared';
import { net } from '@/net/client';
import { useSession } from '@/store/session';
import { useSettings, type HomeMode } from '@/store/settings';
import { useProfile } from '@/store/profile';
import { sound } from '@/audio/sound';
import { SettingsModal } from './SettingsModal';
import { HowToPlay } from './HowToPlay';
import { Vault } from './Vault';
import { TankArt } from './TankArt';

const MODES: { id: HomeMode; icon: string; label: string; play: string }[] = [
  { id: 'bot', icon: '🤖', label: 'Vs Bot', play: 'PLAY' },
  { id: 'quick', icon: '⚡', label: 'Quick Match', play: 'FIND MATCH' },
  { id: 'friend', icon: '🤝', label: 'Friend', play: 'CREATE ROOM' },
];

const DIFFICULTIES: { id: BotDifficulty; label: string; hint: string }[] = [
  { id: 'easy', label: 'Easy', hint: 'Wobbly aim. Great for learning.' },
  { id: 'normal', label: 'Normal', hint: 'A solid sparring partner.' },
  { id: 'hard', label: 'Hard', hint: 'Deadly accurate. Bring your A-game.' },
];

type ModalId = 'settings' | 'help' | 'vault' | null;

export function MainMenu() {
  const { connection, online, pendingJoinCode } = useSession();
  const settings = useSettings();
  const { skin, wins } = useProfile();
  const [code, setCode] = useState(pendingJoinCode ?? '');
  const [modal, setModal] = useState<ModalId>(settings.seenTutorial ? null : 'help');
  const offline = connection !== 'online';
  const mode = pendingJoinCode ? 'friend' : settings.mode;
  const nextUnlock = SKINS.find((s) => s.unlockWins > wins);

  useEffect(() => {
    if (!settings.name) settings.set({ name: `Tanker${Math.floor(100 + Math.random() * 900)}` });
    // Warm the game bundle while the player is choosing a mode.
    const t = setTimeout(() => import('@/game/createGame'), 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (pendingJoinCode) {
      setCode(pendingJoinCode);
      settings.set({ mode: 'friend' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingJoinCode]);

  // ---- the hero tank aims at the pointer and fires when you press PLAY
  const tankRef = useRef<HTMLDivElement>(null);
  const [angle, setAngle] = useState(24);
  const [firing, setFiring] = useState(false);
  const [aimed, setAimed] = useState(false);
  const onPointerMove = (e: ReactPointerEvent) => {
    const el = tankRef.current;
    if (!el || e.pointerType === 'touch') return;
    const r = el.getBoundingClientRect();
    // Turret pivot sits ~53% across and ~36% down the tank art.
    const px = r.left + r.width * 0.53;
    const py = r.top + r.height * 0.36;
    const deg = (Math.atan2(py - e.clientY, Math.max(8, e.clientX - px)) * 180) / Math.PI;
    setAngle(Math.max(-4, Math.min(70, deg)));
    setAimed(true);
  };
  const fire = () => {
    setFiring(true);
    sound.launch('standard');
    setTimeout(() => setFiring(false), 260);
  };

  const pickMode = (id: HomeMode) => {
    sound.select();
    if (pendingJoinCode && id !== 'friend') useSession.setState({ pendingJoinCode: null });
    settings.set({ mode: id });
  };

  const joining = mode === 'friend' && code.length === 6;

  const play = () => {
    if (offline) return;
    fire();
    if (mode === 'bot') net.playBot(settings.difficulty);
    else if (mode === 'quick') net.quickMatch();
    else if (joining) net.joinRoom(code);
    else net.createRoom();
  };

  const open = (m: ModalId) => () => {
    sound.click();
    setModal(m);
  };

  const closeHelp = () => {
    settings.set({ seenTutorial: true });
    setModal(null);
  };

  const current = MODES.find((m) => m.id === mode)!;

  return (
    <div className="home fade-in" onPointerMove={onPointerMove}>
      {/* ---------- scenery ---------- */}
      <div className="home-sky" aria-hidden>
        <div className="home-sun" />
        <Cloud className="home-cloud c1" />
        <Cloud className="home-cloud c2" />
        <Cloud className="home-cloud c3" />
        <Cloud className="home-cloud c4" />
        <svg className="home-hills far" viewBox="0 0 1600 400" preserveAspectRatio="none">
          <path d="M0 210 C 220 120 420 140 640 190 S 1100 110 1320 160 S 1560 150 1600 140 V400 H0Z" />
        </svg>
        <svg className="home-hills mid" viewBox="0 0 1600 400" preserveAspectRatio="none">
          <path d="M0 250 C 260 190 480 230 700 220 S 1180 170 1400 230 S 1580 220 1600 215 V400 H0Z" />
        </svg>
        <svg className="home-hills near" viewBox="0 0 1600 400" preserveAspectRatio="none">
          <path d="M0 270 C 320 210 560 120 800 120 C 1040 120 1300 220 1600 190 V400 H0Z" />
          <path className="home-hills-crust" d="M0 270 C 320 210 560 120 800 120 C 1040 120 1300 220 1600 190" />
        </svg>
      </div>

      <div className="home-tank" ref={tankRef}>
        <div className={`home-tank-bob ${firing ? 'recoil' : ''}`}>
          <TankArt skin={skin} angle={aimed ? angle : undefined} firing={firing} className={aimed ? '' : 'idle-aim'} />
        </div>
        <div className="home-tank-shadow" />
        <div className="home-tank-name">{settings.name || 'Your tank'}</div>
      </div>

      {/* ---------- top-left: logo + profile ---------- */}
      <header className="home-brand">
        <h1 className="logo small">
          <span>TANK STARS</span>
          <span className="logo-sub">ARENA</span>
        </h1>
        <div className="profile-chip panel">
          <label htmlFor="name" className="sr-only">Callsign</label>
          <input
            id="name"
            className="profile-name"
            value={settings.name}
            maxLength={NAME_MAX_LENGTH}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => settings.set({ name: e.target.value })}
            placeholder="Your callsign"
          />
          <span className="profile-wins" title="Battles won">🏆 {wins}</span>
        </div>
      </header>

      {/* ---------- top-right: settings ---------- */}
      <div className="home-corner">
        <button className="round-btn" onClick={open('help')} aria-label="How to play" title="How to play">?</button>
        <button className="round-btn gear" onClick={open('settings')} aria-label="Settings" title="Settings">⚙</button>
      </div>

      {/* ---------- left: vault ---------- */}
      <button className="vault-btn" onClick={open('vault')}>
        <VaultIcon />
        <span className="vault-label">VAULT</span>
        <span className="vault-sub">{nextUnlock ? `Next paint: ${nextUnlock.unlockWins - wins} win${nextUnlock.unlockWins - wins === 1 ? '' : 's'}` : 'All paints unlocked'}</span>
      </button>

      {/* ---------- bottom-left: status ---------- */}
      <div className="home-status">
        <span className={`status-dot ${connection}`} />
        {connection === 'online' ? (online > 0 ? `${online} online` : 'Server online') : connection === 'connecting' ? 'Connecting…' : 'Offline'}
      </div>

      {/* ---------- bottom-right: modes + play ---------- */}
      <section className={`mode-dock panel ${pendingJoinCode ? 'highlight' : ''}`} aria-label="Game mode">
        <div className="mode-dock-head">MODES</div>
        <div className="mode-tabs" role="radiogroup" aria-label="Game mode">
          {MODES.map((m) => (
            <button
              key={m.id}
              role="radio"
              aria-checked={mode === m.id}
              className={`mode-tab ${mode === m.id ? 'active' : ''}`}
              onClick={() => pickMode(m.id)}
            >
              <span className="mode-tab-icon">{m.icon}</span>
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        <div className="mode-detail">
          {mode === 'bot' && (
            <>
              <div className="segmented" role="radiogroup" aria-label="Bot difficulty">
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d.id}
                    role="radio"
                    aria-checked={settings.difficulty === d.id}
                    className={settings.difficulty === d.id ? 'active' : ''}
                    onClick={() => {
                      sound.click();
                      settings.set({ difficulty: d.id });
                    }}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <p className="hint">{DIFFICULTIES.find((d) => d.id === settings.difficulty)!.hint}</p>
            </>
          )}
          {mode === 'quick' && (
            <p className="hint">Get paired with the next player looking for a fight. {online > 1 ? `${online} players online.` : ''}</p>
          )}
          {mode === 'friend' && (
            <>
            <form
              className="join-row"
              onSubmit={(e) => {
                e.preventDefault();
                if (joining) play();
              }}
            >
              <input
                className="input code-input"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                placeholder="Enter a friend's code to join"
                aria-label="Room code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              {code && (
                <button type="button" className="code-clear" aria-label="Clear code" onClick={() => setCode('')}>✕</button>
              )}
            </form>
            <p className="hint">{joining ? 'Ready to join your friend.' : 'Or create a room and send your friend the code.'}</p>
            </>
          )}
        </div>

        <button className="play-btn" disabled={offline} onClick={play}>
          <span className="play-btn-text">{joining ? 'JOIN ROOM' : current.play}</span>
        </button>
      </section>

      {modal === 'settings' && <SettingsModal onClose={() => setModal(null)} />}
      {modal === 'help' && <HowToPlay onClose={closeHelp} />}
      {modal === 'vault' && <Vault onClose={() => setModal(null)} />}
    </div>
  );
}

function Cloud({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 260 110" aria-hidden>
      <path d="M40 96 C 8 96 4 58 34 54 C 30 22 74 12 92 34 C 104 6 156 4 168 34 C 186 18 226 26 222 56 C 252 58 254 96 222 96 Z" />
    </svg>
  );
}

function VaultIcon() {
  return (
    <svg className="vault-icon" viewBox="0 0 64 64" aria-hidden>
      <rect x="4" y="6" width="56" height="50" rx="8" className="vault-body" />
      <rect x="10" y="12" width="44" height="38" rx="5" className="vault-door" />
      <circle cx="32" cy="31" r="11" className="vault-dial" />
      <g className="vault-spokes">
        <line x1="32" y1="18" x2="32" y2="44" />
        <line x1="19" y1="31" x2="45" y2="31" />
        <line x1="23" y1="22" x2="41" y2="40" />
        <line x1="41" y1="22" x2="23" y2="40" />
      </g>
      <circle cx="32" cy="31" r="3.5" className="vault-hub" />
      <rect x="12" y="56" width="10" height="4" rx="1.5" className="vault-feet" />
      <rect x="42" y="56" width="10" height="4" rx="1.5" className="vault-feet" />
    </svg>
  );
}
