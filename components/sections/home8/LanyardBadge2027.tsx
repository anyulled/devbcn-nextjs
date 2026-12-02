import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";

const CODE_SIZE = 9;
const STRAP_TEXT = Array.from({ length: 8 }, () => "DEVBCN 2027").join(" · ");

// A fixed pseudo-random pattern keeps server and client markup identical; the code is decorative, not a scannable QR.
const codeCells = Array.from({ length: CODE_SIZE * CODE_SIZE }, (_, index) => {
  const x = index % CODE_SIZE;
  const y = Math.floor(index / CODE_SIZE);
  const inFinder = (x < 3 && y < 3) || (x > CODE_SIZE - 4 && y < 3) || (x < 3 && y > CODE_SIZE - 4);
  return inFinder || (x * 7 + y * 13 + x * y) % 5 < 2 ? { x, y } : null;
}).filter((cell): cell is { x: number; y: number } => cell !== null);

export default function LanyardBadge2027() {
  const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);

  return (
    <div className="lanyard-2027" aria-hidden="true">
      <div className="lanyard-2027__strap">
        <span>{STRAP_TEXT}</span>
      </div>
      <div className="lanyard-2027__clip" />
      <div className="lanyard-2027__badge">
        <div className="lanyard-2027__band">
          <span className="lanyard-2027__brand">
            DevBcn <strong>2027</strong>
          </span>
          <span className="lanyard-2027__hole" />
        </div>
        <div className="lanyard-2027__body">
          <p className="lanyard-2027__theme">{edition2027.theme}</p>
          <p className="lanyard-2027__name">Your name</p>
          <p className="lanyard-2027__role">Attendee</p>
          <div className="lanyard-2027__footer">
            <dl>
              <div>
                <dt>Dates</dt>
                <dd>{eventDates}</dd>
              </div>
              <div>
                <dt>Venue</dt>
                <dd>WTC Barcelona</dd>
              </div>
            </dl>
            <svg className="lanyard-2027__code" viewBox={`0 0 ${CODE_SIZE} ${CODE_SIZE}`} focusable="false">
              {codeCells.map(({ x, y }) => (
                <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />
              ))}
            </svg>
          </div>
        </div>
        <div className="lanyard-2027__tracks">
          {[1, 2, 3, 4, 5].map((track) => (
            <span key={track} className={`lanyard-2027__track lanyard-2027__track--${track}`} />
          ))}
        </div>
      </div>
    </div>
  );
}
