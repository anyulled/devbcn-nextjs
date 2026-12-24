"use client";

import { edition2027 } from "@/config/editions/2027";
import { trackCfpClick } from "@/lib/shared/analytics";
import { Send } from "lucide-react";
import { formatCfpDate } from "./cfpWindow";
import { useCfpWindow } from "./useCfpWindow";

const { startDay, endDay, link } = edition2027.cfp;

export default function CfpStatus2027() {
  const { state } = useCfpWindow(startDay, endDay);

  if (state === "open") {
    return (
      <a
        href={link}
        target="_blank"
        rel="noopener noreferrer"
        className="button-2027 button-2027--primary"
        onClick={() => trackCfpClick("cfp_hero", edition2027.edition)}
      >
        <Send aria-hidden="true" />
        Submit a proposal
      </a>
    );
  }

  if (state === "before") {
    return (
      <p className="cfp-2027__note">
        Call for Papers opens <time dateTime={startDay.toISOString()}>{formatCfpDate(startDay)}</time>.
      </p>
    );
  }

  if (state === "closed") {
    return <p className="cfp-2027__note">The 2027 Call for Papers has closed.</p>;
  }

  return null;
}
