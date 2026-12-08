import { cfpData2027 } from "@/config/cfp/cfpData2027";
import type { CSSProperties } from "react";

export default function TrackRoute2027() {
  return (
    <ol className="home-2027__route">
      {cfpData2027.map(({ id, name }, index) => (
        <li key={id} style={{ "--track-color": `var(--track-${(index % 5) + 1})` } as CSSProperties}>
          <span className="home-2027__station" aria-hidden="true" />
          <span className="home-2027__route-index" aria-hidden="true">
            L{index + 1}
          </span>
          {name}
        </li>
      ))}
    </ol>
  );
}
