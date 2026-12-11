// In-game HUD: player cards, turn timer + wind, movement/aim controls, the
// weapon tray, fire button, emotes and status banners.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { EMOTES, MAX_FUEL, MAX_HEALTH, TURN_SECONDS, getWeapon, resolveSkins, type EmoteId, type PlayerId, type TankView } from '@shared';
import { net } from '@/net/client';
import { useAim } from '@/store/aim';
import { serverNow, useDisplay, useSession } from '@/store/session';
import { sound } from '@/audio/sound';
import { WeaponTray } from './WeaponTray';
import { canAct } from './useKeyboardControls';

const EMOTE_LABEL: Record<EmoteId, string> = { gg: '🤝', nice: '👍', oops: '😅', haha: '😂', angry: '😠', wave: '👋' };

function useNow(intervalMs = 100) {
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function PlayerCard({ tank, hp, me, active, side }: { tank: TankView; hp: number; me: boolean; active: boolean; side: 'left' | 'right' }) {
  const frac = Math.max(0, hp / MAX_HEALTH);
  const color = frac > 0.6 ? 'var(--hp-good)' : frac > 0.3 ? 'var(--hp-mid)' : 'var(--hp-low)';
  const [hit, setHit] = useState(false);
  const prev = useRef(hp);
  const room = useSession((s) => s.room);
  const paint = resolveSkins(room?.tanks.p1.skin, room?.tanks.p2.skin)[tank.id];
  const skinVars = { '--skin-light': paint.hullLight, '--skin': paint.hull, '--skin-dark': paint.hullDark } as CSSProperties;
  useEffect(() => {
    if (hp < prev.current) {
      setHit(true);
      const t = setTimeout(() => setHit(false), 350);
      prev.current = hp;
      return () => clearTimeout(t);
    }
    prev.current = hp;
  }, [hp]);

  return (
    <div className={`player-card ${side} ${tank.id} ${active ? 'active' : ''} ${hit ? 'hit' : ''}`} style={skinVars}>
      <div className="pc-avatar">{tank.isBot ? '🤖' : '🛡️'}</div>
      <div className="pc-info">
        <div className="pc-name">
          <span className="truncate">{tank.name}</span>
          {me && <span className="pill">YOU</span>}
          {tank.isBot && <span className="pill bot">BOT</span>}
          {!tank.connected && <span className="pill warn">OFFLINE</span>}
          {tank.frozen && <span className="pill ice">FROZEN</span>}
        </div>
        <div className="hp-track">
          <div className="hp-fill" style={{ width: `${frac * 100}%`, background: color }} />
          <span className="hp-text">{Math.max(0, Math.round(hp))}</span>
        </div>
      </div>
    </div>
  );
}

function WindGauge({ wind }: { wind: number }) {
  const strength = Math.round(Math.abs(wind) * 10);
  return (
    <div className="wind" title="Wind pushes every projectile sideways">
      <span className="wind-label">WIND</span>
      <div className="wind-bar">
        <div
          className="wind-fill"
          style={{ width: `${Math.abs(wind) * 50}%`, left: wind >= 0 ? '50%' : `${50 - Math.abs(wind) * 50}%` }}
        />
        <div className="wind-center" />
      </div>
      <span className="wind-value">{strength === 0 ? 'calm' : `${wind < 0 ? '◀' : ''} ${strength} ${wind > 0 ? '▶' : ''}`}</span>
    </div>
  );
}

function TurnClock({ endsAt, mine, name, phase }: { endsAt: number | null; mine: boolean; name: string; phase: string }) {
  const now = useNow();
  const left = endsAt ? Math.max(0, (endsAt - now) / 1000) : 0;
  const secs = Math.ceil(left);
  const lastTick = useRef(-1);
  useEffect(() => {
    if (mine && phase === 'playing' && secs <= 5 && secs > 0 && secs !== lastTick.current) {
      lastTick.current = secs;
      sound.tick();
    }
  }, [secs, mine, phase]);

  const frac = endsAt ? left / TURN_SECONDS : 0;
  const R = 26;
  const C = 2 * Math.PI * R;
  const label = phase === 'ended' ? 'Game over' : phase === 'resolving' ? 'Incoming…' : mine ? 'Your turn' : `${name}'s turn`;
  return (
    <div className={`turn-clock ${mine ? 'mine' : ''} ${secs <= 5 && phase === 'playing' ? 'danger' : ''}`}>
      <svg viewBox="0 0 64 64" className="clock-ring">
        <circle cx="32" cy="32" r={R} className="ring-bg" />
        <circle cx="32" cy="32" r={R} className="ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
        <text x="32" y="38" textAnchor="middle">{phase === 'playing' ? secs : '•'}</text>
      </svg>
      <div className="turn-label">{label}</div>
    </div>
  );
}

function HoldButton({ dir, disabled, children }: { dir: -1 | 1; disabled: boolean; children: React.ReactNode }) {
  const stop = () => net.stopMove();
  return (
    <button
      className="ctrl-btn"
      disabled={disabled}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        net.startMove(dir);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
      aria-label={dir < 0 ? 'Move left' : 'Move right'}
    >
      {children}
    </button>
  );
}

function Stepper({ label, value, unit, onChange, min, max, disabled }: {
  label: string; value: number; unit: string; onChange: (v: number) => void; min: number; max: number; disabled: boolean;
}) {
  return (
    <div className="stepper">
      <div className="stepper-head">
        <span>{label}</span>
        <b>{value.toFixed(value % 1 ? 1 : 0)}{unit}</b>
      </div>
      <div className="stepper-row">
        <button className="mini-btn" disabled={disabled} onClick={() => onChange(value - 1)} aria-label={`Decrease ${label}`}>−</button>
        <input type="range" min={min} max={max} step={0.5} value={value} disabled={disabled} aria-label={label}
          onChange={(e) => onChange(Number(e.target.value))} />
        <button className="mini-btn" disabled={disabled} onClick={() => onChange(value + 1)} aria-label={`Increase ${label}`}>+</button>
      </div>
    </div>
  );
}

function Emotes() {
  const [open, setOpen] = useState(false);
  return (
    <div className="emotes">
      <button className="icon-btn" onClick={() => setOpen((v) => !v)} aria-label="Emotes" title="Emotes">💬</button>
      {open && (
        <div className="emote-pop pop-in">
          {EMOTES.map((e) => (
            <button key={e} className="emote-btn" onClick={() => { net.emote(e); setOpen(false); }} title={e}>
              {EMOTE_LABEL[e]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function DisconnectBanner({ deadline }: { deadline: number }) {
  const now = useNow(250);
  const secs = Math.max(0, Math.ceil((deadline - now) / 1000));
  return <div className="banner warn">Opponent disconnected. They forfeit in {secs}s if they don't return.</div>;
}

export function Hud({ onMenu }: { onMenu: () => void }) {
  const room = useSession((s) => s.room);
  const me = useSession((s) => s.playerId) ?? 'p1';
  const hp = useDisplay((s) => s.hp);
  const animating = useDisplay((s) => s.animating);
  const aim = useAim();
  if (!room) return null;

  const mine = room.phase === 'playing' && room.currentTurn === me;
  const act = mine && !aim.firing && !animating && canAct();
  const myTank = room.tanks[me];
  const current = room.tanks[room.currentTurn];
  const weapon = getWeapon(aim.weaponId);
  const showBanner = room.disconnectDeadline && room.phase !== 'ended';

  return (
    <div className={`hud ${act ? 'my-turn' : ''}`}>
      <div className="hud-top">
        {(['p1', 'p2'] as PlayerId[]).map((id) => (
          <PlayerCard key={id} tank={room.tanks[id]} hp={hp[id]} me={id === me}
            active={room.phase === 'playing' && room.currentTurn === id} side={id === 'p1' ? 'left' : 'right'} />
        ))}
        <div className="hud-center">
          <TurnClock endsAt={room.turnEndsAt} mine={mine} name={current.name} phase={room.phase} />
          <WindGauge wind={room.wind} />
        </div>
      </div>

      <div className="hud-corner">
        <Emotes />
        <button className="icon-btn" onClick={onMenu} aria-label="Menu" title="Menu (Esc)">☰</button>
      </div>

      {showBanner && <DisconnectBanner deadline={room.disconnectDeadline!} />}

      {room.phase !== 'ended' && (
        <div className={`hud-bottom ${act ? '' : 'idle'}`}>
          {!mine && room.phase === 'playing' && <div className="waiting-chip">{current.name} is aiming…</div>}
          <div className="controls-left panel-glass">
            <div className="move-group">
              <HoldButton dir={-1} disabled={!act || myTank.frozen || myTank.fuel <= 0}>◀</HoldButton>
              <div className="fuel">
                <span>{myTank.frozen ? 'FROZEN' : 'FUEL'}</span>
                <div className="fuel-track"><div className="fuel-fill" style={{ width: `${(myTank.fuel / MAX_FUEL) * 100}%` }} /></div>
              </div>
              <HoldButton dir={1} disabled={!act || myTank.frozen || myTank.fuel <= 0}>▶</HoldButton>
            </div>
            <Stepper label="Angle" unit="°" value={aim.angleDeg} min={0} max={180} disabled={!act}
              onChange={(v) => aim.set({ angleDeg: v })} />
            <Stepper label="Power" unit="%" value={aim.power} min={0} max={100} disabled={!act}
              onChange={(v) => aim.set({ power: v })} />
          </div>

          <WeaponTray cooldowns={myTank.cooldowns} disabled={!act} />

          <button className={`fire-btn ${act ? 'ready' : ''}`} disabled={!act} onClick={() => net.fire()}>
            <span className="fire-icon">{weapon.icon}</span>
            <span className="fire-text">{aim.firing ? '…' : 'FIRE'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
