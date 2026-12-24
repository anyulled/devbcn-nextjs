"use client";

import { edition2027 } from "@/config/editions/2027";
import { formatCfpDate, getLastFullCfpDay } from "./cfpWindow";
import { useCfpWindow } from "./useCfpWindow";

const { startDay, endDay } = edition2027.cfp;
const lastFullDay = getLastFullCfpDay(endDay);

const padUnit = (value: number): string => String(value).padStart(2, "0");

export default function CfpCountdown2027() {
  const { state, countdown } = useCfpWindow(startDay, endDay);

  return (
    <aside aria-label="Call for Papers window" className="cfp-2027__window">
      <p className="cfp-2027__window-kicker">CFP Window</p>
      {(state === "before" || state === "open") && countdown && (
        <div className="cfp-2027__countdown">
          <p className="cfp-2027__countdown-label">{state === "before" ? "Opens in" : "Closes in"}</p>
          <dl className="cfp-2027__timer">
            <div>
              <dt>Days</dt>
              <dd>{padUnit(countdown.days)}</dd>
            </div>
            <div>
              <dt>Hours</dt>
              <dd>{padUnit(countdown.hours)}</dd>
            </div>
            <div>
              <dt>Min</dt>
              <dd>{padUnit(countdown.minutes)}</dd>
            </div>
          </dl>
        </div>
      )}
      {state === "closed" && <p className="cfp-2027__window-closed">Submissions closed</p>}
      <dl className="cfp-2027__dates">
        <div>
          <dt>Opens</dt>
          <dd>
            <time dateTime={startDay.toISOString()}>{formatCfpDate(startDay)}, 00:00 CET</time>
          </dd>
        </div>
        <div>
          <dt>Closes</dt>
          <dd>
            <time dateTime={endDay.toISOString()}>{formatCfpDate(endDay)}, 00:00 CET</time>
          </dd>
        </div>
      </dl>
      <p className="cfp-2027__window-note">
        Last full day to submit proposals: <time dateTime={lastFullDay.toISOString()}>{formatCfpDate(lastFullDay)}</time>.
      </p>
    </aside>
  );
}
