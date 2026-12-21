import type { CSSProperties } from "react";

const VENUE = { x: 330, y: 200 };
const LANE_STARTS = [20, 92, 164, 236, 308, 380];

function lanePath(startY: number) {
  const turnX = VENUE.x - Math.abs(startY - VENUE.y);
  return `M0 ${startY} H${turnX} L${VENUE.x} ${VENUE.y}`;
}

export default function TrackConvergence2027() {
  return (
    <svg className="sponsorship-2027__convergence" viewBox="0 0 400 400" aria-hidden="true" focusable="false">
      {LANE_STARTS.map((startY, index) => (
        <path
          key={startY}
          d={lanePath(startY)}
          pathLength={1}
          className="sponsorship-2027__lane"
          style={{ "--lane-color": `var(--track-${index + 1})`, "--lane-index": index } as CSSProperties}
        />
      ))}
      <path d={`M${VENUE.x} ${VENUE.y} H400`} className="sponsorship-2027__lane sponsorship-2027__lane--out" pathLength={1} />
      <circle cx={VENUE.x} cy={VENUE.y} r="14" className="sponsorship-2027__venue-dot" />
      <text x={VENUE.x} y={VENUE.y + 40} textAnchor="middle" className="sponsorship-2027__venue-label">
        WTC
      </text>
    </svg>
  );
}
