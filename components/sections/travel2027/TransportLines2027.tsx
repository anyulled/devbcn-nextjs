import { travelTransportLines } from "@/config/travel/travel2027";
import { ArrowUpRight } from "lucide-react";
import type { CSSProperties } from "react";

export default function TransportLines2027() {
  return (
    <ol className="travel-2027__lines">
      {travelTransportLines.map(({ id, code, mode, title, detail, link }, index) => (
        <li key={id} style={{ "--track-color": `var(--track-${(index % 5) + 1})` } as CSSProperties}>
          <span className="travel-2027__station" aria-hidden="true" />
          <span className="travel-2027__line-code">{code}</span>
          <span className="travel-2027__mode">{mode}</span>
          <h3>{title}</h3>
          <p>{detail}</p>
          {link && (
            <a href={link.href} target="_blank" rel="noopener noreferrer" className="home-2027__text-link">
              {link.label} <ArrowUpRight aria-hidden="true" />
            </a>
          )}
        </li>
      ))}
    </ol>
  );
}
