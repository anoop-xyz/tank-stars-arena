// Screen router + global overlays. The Phaser bundle is only loaded once a
// match starts (GameScreen), keeping the menu fast.

import { lazy, Suspense, useEffect } from 'react';
import { useSession } from '@/store/session';
import '@/net/client';
import { MainMenu } from '@/ui/MainMenu';
import { Lobby } from '@/ui/Lobby';
import { Searching } from '@/ui/Searching';
import { Toasts } from '@/ui/Toasts';
import { ConnectionBanner } from '@/ui/ConnectionBanner';
import { Backdrop } from '@/ui/Backdrop';
import { RotateHint } from '@/ui/RotateHint';

const GameScreen = lazy(() => import('@/ui/GameScreen'));

export function App() {
  const screen = useSession((s) => s.screen);

  // Invite links look like /?room=123456
  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('room');
    if (code && /^\d{6}$/.test(code)) {
      useSession.setState({ pendingJoinCode: code });
      url.searchParams.delete('room');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  }, []);

  return (
    <>
      {screen !== 'game' && screen !== 'menu' && <Backdrop />}
      {screen === 'menu' && <MainMenu />}
      {screen === 'lobby' && <Lobby />}
      {screen === 'searching' && <Searching />}
      {screen === 'game' && (
        <Suspense fallback={<div className="center-screen"><div className="spinner" /><p className="muted">Loading battlefield…</p></div>}>
          <GameScreen />
        </Suspense>
      )}
      <ConnectionBanner />
      <Toasts />
      <RotateHint />
    </>
  );
}
