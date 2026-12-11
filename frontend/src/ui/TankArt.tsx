// Vector tank used on the home screen and in the Vault. Same shape language
// as the in-game canvas art, painted with a skin from shared/skins.ts.

import { useId } from 'react';
import { getSkin } from '@shared';

interface Props {
  skin: string;
  /** Barrel elevation in degrees (0 = level, 90 = straight up). */
  angle?: number;
  firing?: boolean;
  className?: string;
  title?: string;
}

export function TankArt({ skin, angle = 22, firing = false, className, title }: Props) {
  const p = getSkin(skin);
  const uid = useId().replace(/:/g, '');
  const hullId = `hull-${uid}`;
  const domeId = `dome-${uid}`;
  const barrelId = `barrel-${uid}`;
  return (
    <svg className={className} viewBox="0 0 250 140" role={title ? 'img' : undefined} aria-label={title} aria-hidden={!title}>
      <defs>
        <linearGradient id={hullId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.hullLight} />
          <stop offset="0.38" stopColor={p.hull} />
          <stop offset="1" stopColor={p.hullDark} />
        </linearGradient>
        <radialGradient id={domeId} cx="0.42" cy="0.25" r="0.85">
          <stop offset="0" stopColor={p.hullLight} />
          <stop offset="0.55" stopColor={p.hull} />
          <stop offset="1" stopColor={p.hullDark} />
        </radialGradient>
        <linearGradient id={barrelId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e3eaf6" />
          <stop offset="0.35" stopColor={p.barrel} />
          <stop offset="1" stopColor="#151924" />
        </linearGradient>
      </defs>

      {/* Barrel (behind the dome), pivoting at the turret. */}
      <g className="tank-barrel" style={{ transform: `rotate(${-angle}deg)`, transformOrigin: '132px 50px' }}>
        <rect x="128" y="43" width="92" height="14" rx="6" fill={`url(#${barrelId})`} />
        <rect x="212" y="39" width="22" height="22" rx="4" fill="#2a2f3d" />
        <rect x="214" y="41" width="18" height="5" rx="2" fill="rgba(255,255,255,0.18)" />
        {firing && (
          <g className="tank-flash">
            <circle cx="246" cy="50" r="16" fill="#fff6c2" />
            <circle cx="252" cy="50" r="26" fill="rgba(255,190,60,0.55)" />
          </g>
        )}
      </g>

      {/* Turret dome */}
      <path d="M78 66 A54 40 0 0 1 186 66 Z" fill={`url(#${domeId})`} />
      <path d="M96 52 A40 26 0 0 1 150 36" stroke="rgba(255,255,255,0.45)" strokeWidth="4" fill="none" strokeLinecap="round" />
      <rect x="120" y="28" width="22" height="8" rx="3" fill={p.hullDark} />

      {/* Hull */}
      <path d="M8 102 L34 64 L216 64 L242 102 Z" fill={`url(#${hullId})`} />
      <rect x="40" y="70" width="170" height="4" rx="2" fill="rgba(255,255,255,0.35)" />
      <rect x="22" y="94" width="206" height="4" rx="2" fill="rgba(0,0,0,0.22)" />
      <path d="M196 76 l3.5 7 7.5 1-5.5 5 1.5 7.5-7-3.8-7 3.8 1.5-7.5-5.5-5 7.5-1z" fill="#ffd24a" />
      {[52, 76, 100].map((x) => (
        <circle key={x} cx={x} cy={84} r="2.6" fill="rgba(0,0,0,0.28)" />
      ))}

      {/* Tracks */}
      <rect x="12" y="98" width="226" height="38" rx="19" fill="#1b1f2a" />
      <rect x="18" y="101" width="214" height="5" rx="2.5" fill="#2c3344" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <g key={i} className="tank-wheel">
          <circle cx={36 + i * 35.6} cy={118} r="12" fill="#3a4152" />
          <circle cx={36 + i * 35.6} cy={118} r="4.5" fill="#6b7590" />
        </g>
      ))}
    </svg>
  );
}
