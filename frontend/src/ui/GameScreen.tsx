// Hosts the Phaser canvas plus the React HUD. The canvas is keyed by matchId so
// a rematch gets a completely fresh scene (no leaked listeners or state).

import { useEffect, useRef, useState } from 'react';
import type Phaser from 'phaser';
import { useSession } from '@/store/session';
import { Hud } from './Hud';
import { EndOverlay } from './EndOverlay';
import { useKeyboardControls } from './useKeyboardControls';
import { PauseMenu } from './PauseMenu';

function PhaserHost() {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let game: Phaser.Game | null = null;
    let disposed = false;
    // Re-fit the canvas whenever the container changes size (rotation,
    // fullscreen, window resize), even if the render loop is throttled.
    const observer = new ResizeObserver(() => game?.scale.refresh());
    if (ref.current) observer.observe(ref.current);
    import('@/game/createGame')
      .then(({ createGame }) => {
        if (!disposed && ref.current) game = createGame(ref.current);
      })
      .catch(() => setFailed(true));
    return () => {
      disposed = true;
      observer.disconnect();
      game?.destroy(true);
    };
  }, []);

  if (failed) {
    return (
      <div className="center-screen">
        <p>Couldn't load the game engine. Check your connection and refresh.</p>
        <button className="btn primary" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
  return <div className="phaser-host" ref={ref} />;
}

export default function GameScreen() {
  const matchId = useSession((s) => s.room?.matchId ?? 0);
  const [menuOpen, setMenuOpen] = useState(false);
  useKeyboardControls(() => setMenuOpen((v) => !v), menuOpen);

  return (
    <div className="game-screen">
      <PhaserHost key={matchId} />
      <Hud onMenu={() => setMenuOpen(true)} />
      <EndOverlay key={`end-${matchId}`} />
      {menuOpen && <PauseMenu onClose={() => setMenuOpen(false)} />}
    </div>
  );
}
