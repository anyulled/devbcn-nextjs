import { edition2027 } from "@/config/editions/2027";
import type { CSSProperties } from "react";

export default function TrackRoute2027() {
  return (
    <ol className="home-2027__route">
      {edition2027.tracks.split(" | ").map((name, index) => (
        <li key={name} style={{ "--track-color": `var(--track-${(index % 6) + 1})` } as CSSProperties}>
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
