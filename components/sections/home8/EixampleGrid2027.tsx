import type { CSSProperties } from "react";

const GRID_ORIGIN = "translate(800 450) rotate(45)";
const BLOCK_PITCH = 80;
const VENUE = { x: 560, y: -160 };
const VENUE_ON_SCREEN = { x: 1309, y: 733 };

type RouteTone = "pink" | "cyan" | "paper";

interface Route {
  d: string;
  tone: RouteTone;
  duration: number;
  delay: number;
}

const toVenue = `H ${VENUE.x} V ${VENUE.y}`;

export const EIXAMPLE_ROUTES: readonly Route[] = [
  { d: `M -1120 ${VENUE.y} ${toVenue}`, tone: "cyan", duration: 7, delay: 0 },
  { d: `M -400 -880 V ${VENUE.y} ${toVenue}`, tone: "pink", duration: 6.2, delay: 1.4 },
  { d: `M 160 -1120 V -480 ${toVenue}`, tone: "paper", duration: 7.6, delay: 2.6 },
  { d: `M -1040 240 H 80 V ${VENUE.y} ${toVenue}`, tone: "pink", duration: 8.4, delay: 3.8 },
  { d: `M -720 -480 H 240 V ${VENUE.y} ${toVenue}`, tone: "cyan", duration: 6.8, delay: 5.1 },
  { d: `M ${VENUE.x} -1040 V ${VENUE.y}`, tone: "paper", duration: 7.2, delay: 0.8 },
];

const CHAMFER = 14;
const BLOCK_START = 8;
const BLOCK_END = BLOCK_PITCH - BLOCK_START;
const blockOutline = [
  [BLOCK_START + CHAMFER, BLOCK_START],
  [BLOCK_END - CHAMFER, BLOCK_START],
  [BLOCK_END, BLOCK_START + CHAMFER],
  [BLOCK_END, BLOCK_END - CHAMFER],
  [BLOCK_END - CHAMFER, BLOCK_END],
  [BLOCK_START + CHAMFER, BLOCK_END],
  [BLOCK_START, BLOCK_END - CHAMFER],
  [BLOCK_START, BLOCK_START + CHAMFER],
]
  .map(([x, y]) => `${x},${y}`)
  .join(" ");

export default function EixampleGrid2027() {
  return (
    <svg className="eixample-2027" viewBox="0 0 1600 900" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="eixample-2027-block" width={BLOCK_PITCH} height={BLOCK_PITCH} patternUnits="userSpaceOnUse" patternTransform={GRID_ORIGIN}>
          <polygon className="eixample-2027__block" points={blockOutline} />
          <polygon className="eixample-2027__courtyard" points={blockOutline} transform="translate(40 40) scale(0.42) translate(-40 -40)" />
        </pattern>
        <linearGradient id="eixample-2027-sea" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" className="eixample-2027__sea-stop eixample-2027__sea-stop--shore" />
          <stop offset="1" className="eixample-2027__sea-stop" />
        </linearGradient>
      </defs>

      <rect className="eixample-2027__blocks" width="1600" height="900" fill="url(#eixample-2027-block)" />
      <path className="eixample-2027__diagonal" d="M -40 250 L 1640 20" />
      <polygon className="eixample-2027__sea" points="980,900 1600,520 1600,900" fill="url(#eixample-2027-sea)" />
      <path className="eixample-2027__shore" d="M 980 900 L 1600 520" />

      <g transform={GRID_ORIGIN}>
        {EIXAMPLE_ROUTES.map(({ d, tone, duration, delay }) => (
          <g
            key={d}
            className={`eixample-2027__route eixample-2027__route--${tone}`}
            style={{ "--route-duration": `${duration}s`, "--route-delay": `${delay}s` } as CSSProperties}
          >
            <path className="eixample-2027__trace" d={d} pathLength={1} />
            <path className="eixample-2027__packet eixample-2027__packet--glow" d={d} pathLength={1} />
            <path className="eixample-2027__packet" d={d} pathLength={1} />
          </g>
        ))}
      </g>

      <g className="eixample-2027__venue" transform={`translate(${VENUE_ON_SCREEN.x} ${VENUE_ON_SCREEN.y})`}>
        <circle className="eixample-2027__venue-ring" r="18" />
        <circle className="eixample-2027__venue-ring eixample-2027__venue-ring--late" r="18" />
        <rect className="eixample-2027__venue-core" x="-7" y="-7" width="14" height="14" transform="rotate(45)" />
        <text className="eixample-2027__venue-label" x="-26" y="-30" textAnchor="end">
          <tspan x="-26">WTC BARCELONA</tspan>
          <tspan x="-26" dy="20">
            41.371°N 2.180°E
          </tspan>
        </text>
      </g>
    </svg>
  );
}
