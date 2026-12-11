// The Vault: paint jobs (unlocked by wins), the full arsenal with stats,
// and your battle record.

import { useState } from 'react';
import { SKINS, WEAPONS, getSkin, type WeaponDef } from '@shared';
import { isUnlocked, useProfile } from '@/store/profile';
import { sound } from '@/audio/sound';
import { Modal } from './Modal';
import { TankArt } from './TankArt';

type Tab = 'paint' | 'arsenal' | 'record';

/** Best-case damage of one shot, counting every projectile / bomblet. */
const totalDamageOf = (w: WeaponDef) => w.baseDamage * Math.max(1, w.projectiles) + (w.childDamage ?? 0) * (w.childCount ?? 0);
const MAX_DAMAGE = Math.max(...WEAPONS.map(totalDamageOf));
const MAX_RADIUS = Math.max(...WEAPONS.map((w) => w.radius));

export function Vault({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('paint');
  const { skin, wins, losses, setSkin } = useProfile();
  const [preview, setPreview] = useState(skin);
  const shown = getSkin(preview);
  const played = wins + losses;
  const nextUnlock = SKINS.find((s) => s.unlockWins > wins);
  const prevGoal = [...SKINS].reverse().find((s) => s.unlockWins <= wins)?.unlockWins ?? 0;

  const switchTab = (t: Tab) => {
    sound.click();
    setTab(t);
  };

  return (
    <Modal title="Vault" onClose={onClose} wide>
      <div className="vault">
        <div className="segmented vault-tabs" role="tablist">
          {([
            ['paint', '🎨 Paint shop'],
            ['arsenal', '💥 Arsenal'],
            ['record', '🏆 Record'],
          ] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => switchTab(id)}>
              {label}
            </button>
          ))}
        </div>

        {tab === 'paint' && (
          <div className="paint-shop">
            <div className="paint-stage">
              <TankArt skin={shown.id} angle={28} className="paint-stage-tank" title={`${shown.name} tank`} />
              <div className="paint-stage-name">{shown.name}</div>
              {isUnlocked(shown.id, wins) ? (
                <button
                  className="btn gold"
                  disabled={skin === shown.id}
                  onClick={() => {
                    sound.select();
                    setSkin(shown.id);
                  }}
                >
                  {skin === shown.id ? 'Equipped' : 'Equip'}
                </button>
              ) : (
                <div className="paint-locked">🔒 Win {shown.unlockWins} battle{shown.unlockWins === 1 ? '' : 's'} to unlock ({wins}/{shown.unlockWins})</div>
              )}
            </div>
            <div className="paint-grid">
              {SKINS.map((s) => {
                const unlocked = isUnlocked(s.id, wins);
                return (
                  <button
                    key={s.id}
                    className={`paint-card ${preview === s.id ? 'selected' : ''} ${unlocked ? '' : 'locked'} ${skin === s.id ? 'equipped' : ''}`}
                    onClick={() => {
                      sound.click();
                      setPreview(s.id);
                    }}
                    onDoubleClick={() => unlocked && setSkin(s.id)}
                    aria-label={`${s.name}${unlocked ? '' : ' (locked)'}`}
                  >
                    <TankArt skin={s.id} angle={18} className="paint-card-tank" />
                    <span className="paint-card-name">{s.name}</span>
                    {!unlocked && <span className="paint-card-lock">🔒 {s.unlockWins}</span>}
                    {skin === s.id && <span className="paint-card-tag">ON</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'arsenal' && (
          <div className="arsenal">
            {WEAPONS.map((w, i) => {
              const totalDamage = totalDamageOf(w);
              return (
                <div key={w.id} className="arsenal-item">
                  <span className="arsenal-key">{i < 9 ? i + 1 : i === 9 ? 0 : ''}</span>
                  <span className="arsenal-icon">{w.icon}</span>
                  <div className="arsenal-info">
                    <div className="arsenal-title">
                      <b>{w.name}</b>
                      {w.cooldown > 0 && <span className="cd-pill">{w.cooldown}-turn cooldown</span>}
                    </div>
                    <p>{w.description}</p>
                    {w.heal ? (
                      <div className="stat-row"><span>Heal</span><div className="stat-bar heal"><i style={{ width: `${(w.heal / 200) * 100}%` }} /></div><em>+{w.heal}</em></div>
                    ) : (
                      <>
                        <div className="stat-row"><span>Damage</span><div className="stat-bar"><i style={{ width: `${(totalDamage / MAX_DAMAGE) * 100}%` }} /></div><em>{totalDamage || '–'}</em></div>
                        <div className="stat-row"><span>Blast</span><div className="stat-bar blast"><i style={{ width: `${(w.radius / MAX_RADIUS) * 100}%` }} /></div><em>{w.radius}px</em></div>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'record' && (
          <div className="record">
            <div className="record-grid">
              <div className="record-stat"><b>{wins}</b><span>Wins</span></div>
              <div className="record-stat"><b>{losses}</b><span>Losses</span></div>
              <div className="record-stat"><b>{played}</b><span>Battles</span></div>
              <div className="record-stat"><b>{played ? Math.round((wins / played) * 100) : 0}%</b><span>Win rate</span></div>
            </div>
            {nextUnlock ? (
              <div className="record-next">
                <div className="record-next-head">
                  <TankArt skin={nextUnlock.id} angle={20} className="record-next-tank" />
                  <div>
                    <b>Next unlock: {nextUnlock.name}</b>
                    <p className="muted">{nextUnlock.unlockWins - wins} more win{nextUnlock.unlockWins - wins === 1 ? '' : 's'}</p>
                  </div>
                </div>
                <div className="stat-bar big">
                  <i style={{ width: `${((wins - prevGoal) / (nextUnlock.unlockWins - prevGoal)) * 100}%` }} />
                </div>
              </div>
            ) : (
              <p className="record-next">Every paint job unlocked. Legend status. 👑</p>
            )}
            <p className="muted small">Your record is saved in this browser. Wins against any opponent, bots included, count.</p>
          </div>
        )}
      </div>
    </Modal>
  );
}
