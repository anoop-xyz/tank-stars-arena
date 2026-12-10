// Animated menu background: parallax hills and drifting tracer shells (pure CSS).
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden>
      <div className="backdrop-glow" />
      <svg className="backdrop-hills far" viewBox="0 0 1600 300" preserveAspectRatio="none">
        <path d="M0 220 Q200 120 400 190 T800 170 T1200 200 T1600 150 V300 H0Z" />
      </svg>
      <svg className="backdrop-hills near" viewBox="0 0 1600 300" preserveAspectRatio="none">
        <path d="M0 250 Q250 170 520 230 T1000 210 T1600 230 V300 H0Z" />
      </svg>
      <div className="tracer t1" />
      <div className="tracer t2" />
      <div className="tracer t3" />
    </div>
  );
}
