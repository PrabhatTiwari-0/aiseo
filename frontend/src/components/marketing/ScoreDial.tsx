/** An SVG instrument with one tick per point. Tick positions are deterministic for SSR. */
export function ScoreDial({ score, estimate }: { score: number; estimate: number }) {
  return (
    <div className="score-dial">
      <svg viewBox="0 0 240 212" aria-hidden="true">
        <path d="M 64 186 A 86 86 0 1 1 176 186" fill="none" stroke="#bdcfc4" strokeWidth="1" />
        {Array.from({ length: 100 }, (_, i) => (
          <path key={i} transform={`rotate(${-138.6 + i * 2.8} 120 120)`}
            d={i % 5 === 0 ? "M120 10 V30" : "M120 13 V28"}
            stroke={i < score ? "#076348" : i < estimate ? "#bb641a" : "#c8d2c8"}
            strokeWidth={i % 5 === 0 ? 3.2 : 2.5} />
        ))}
        <g className="dial-pointer" style={{transform: `rotate(${-140 + 2.8 * estimate}deg)`}}>
          <path d="M120 32 L115 42 H125 Z" fill={estimate === score ? "#076348" : "#a95308"} />
        </g>
        <text x="35" y="209" fill="#486056" fontSize="12">0</text>
        <text x="188" y="209" fill="#486056" fontSize="12">100</text>
      </svg>
      <div aria-hidden="true">
        <svg viewBox="0 0 72 72" className="optic-mark">
          <circle cx="36" cy="36" r="32" stroke="currentColor" fill="none" strokeWidth="1.5"/>
          {Array.from({length: 8}, (_, i) => (
            <path key={i} d="M 36 4 Q 18 17 29 31 L 46 19 Q 40 9 36 4" fill="currentColor" transform={`rotate(${45*i} 36 36)`} />
          ))}
          <circle cx="36" cy="36" r="8" fill="currentColor"/>
        </svg>
        <span>AI readiness</span>
      </div>
    </div>
  );
}
