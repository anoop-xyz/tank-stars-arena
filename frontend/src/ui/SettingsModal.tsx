import { useEffect, useState } from 'react';
import { NAME_MAX_LENGTH } from '@shared';
import { useSettings, type AimGuide, type Quality } from '@/store/settings';
import { sound } from '@/audio/sound';
import { Modal } from './Modal';

export function SettingsModal({ onClose, inGame }: { onClose: () => void; inGame?: boolean }) {
  const s = useSettings();
  const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement);

  useEffect(() => {
    const onChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };

  return (
    <Modal title="Settings" onClose={onClose}>
      <div className="settings">
        {!inGame && (
          <label className="field">
            <span>Callsign</span>
            <input className="input" value={s.name} maxLength={NAME_MAX_LENGTH} onChange={(e) => s.set({ name: e.target.value })} />
          </label>
        )}

        <div className="field">
          <span>Volume <b>{s.muted ? 'muted' : `${Math.round(s.volume * 100)}%`}</b></span>
          <div className="row">
            <input
              type="range" min={0} max={1} step={0.01} value={s.volume} aria-label="Volume"
              onChange={(e) => s.set({ volume: Number(e.target.value), muted: false })}
              onPointerUp={() => sound.click()}
            />
            <button className={`chip ${s.muted ? 'active' : ''}`} onClick={() => s.set({ muted: !s.muted })}>
              {s.muted ? '🔇 Muted' : '🔊 On'}
            </button>
          </div>
        </div>

        <Choice<Quality>
          label="Effects quality"
          value={s.quality}
          options={[['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]}
          onChange={(quality) => s.set({ quality })}
        />
        <Choice<AimGuide>
          label="Aim guide"
          value={s.aimGuide}
          options={[['short', 'Short'], ['long', 'Long']]}
          onChange={(aimGuide) => s.set({ aimGuide })}
        />
        <Choice<'on' | 'off'>
          label="Screen shake"
          value={s.screenShake ? 'on' : 'off'}
          options={[['on', 'On'], ['off', 'Off']]}
          onChange={(v) => s.set({ screenShake: v === 'on' })}
        />

        {document.fullscreenEnabled && (
          <button className="btn secondary" onClick={toggleFullscreen}>
            {fullscreen ? 'Exit fullscreen' : 'Go fullscreen'}
          </button>
        )}
        <button className="btn primary" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void;
}) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="segmented">
        {options.map(([v, text]) => (
          <button key={v} className={value === v ? 'active' : ''} onClick={() => { sound.click(); onChange(v); }}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
