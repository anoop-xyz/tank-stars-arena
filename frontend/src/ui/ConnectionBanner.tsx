import { useEffect, useState } from 'react';
import { useSession } from '@/store/session';

export function ConnectionBanner() {
  const connection = useSession((s) => s.connection);
  const [show, setShow] = useState(false);

  // Only show after a short delay so a fast reconnect doesn't flash a banner.
  useEffect(() => {
    if (connection === 'online') {
      setShow(false);
      return;
    }
    const t = setTimeout(() => setShow(true), 900);
    return () => clearTimeout(t);
  }, [connection]);

  if (!show) return null;
  return (
    <div className="connection-banner">
      <span className="dot-pulse" /> {connection === 'offline' ? 'Connection lost. Reconnecting…' : 'Connecting to server…'}
    </div>
  );
}
