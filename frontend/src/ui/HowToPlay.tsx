import { WEAPONS } from '@shared';
import { Modal } from './Modal';

const CONTROLS: [string, string][] = [
  ['Drag on the battlefield', 'Aim. Direction sets the angle, distance sets the power.'],
  ['← → / ↑ ↓', 'Fine-tune angle / power (hold Shift for tiny steps)'],
  ['A / D or ◀ ▶ buttons', 'Drive your tank (uses fuel, resets every turn)'],
  ['Q / E or 1–9', 'Switch weapon'],
  ['Space / Enter', 'Fire!'],
  ['Esc', 'Open the menu'],
];

export function HowToPlay({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="How to play" onClose={onClose} wide>
      <div className="howto">
        <p>
          Take turns firing at your opponent. Each turn you have <b>30 seconds</b> to move, aim and shoot.
          Watch the <b>wind</b>: it bends every shot. Blow away the ground under your enemy to make them fall,
          and destroy their tank to win. Weapons with a cooldown need a few turns before you can use them again.
        </p>
        <h3>Controls</h3>
        <div className="controls-list">
          {CONTROLS.map(([k, v]) => (
            <div key={k} className="control-row">
              <kbd>{k}</kbd>
              <span>{v}</span>
            </div>
          ))}
        </div>
        <h3>Arsenal</h3>
        <div className="weapon-guide">
          {WEAPONS.map((w) => (
            <div key={w.id} className="weapon-guide-item">
              <span className="weapon-guide-icon">{w.icon}</span>
              <div>
                <b>{w.name}</b>
                {w.cooldown > 0 && <span className="cd-pill">{w.cooldown}-turn cooldown</span>}
                <p>{w.description}</p>
              </div>
            </div>
          ))}
        </div>
        <button className="btn primary" onClick={onClose}>Let's battle</button>
      </div>
    </Modal>
  );
}
