"use client";

import { edition2027 } from "@/config/editions/2027";
import { Send } from "lucide-react";
import { useCfpWindow } from "./useCfpWindow";

const { startDay, endDay, link } = edition2027.cfp;

export default function CfpDock2027() {
  const { state } = useCfpWindow(startDay, endDay);

  if (state !== "open") {
    return null;
  }

  return (
    <div className="cfp-2027__dock">
      <a href={link} target="_blank" rel="noopener noreferrer" className="button-2027">
        <Send aria-hidden="true" />
        Submit a proposal
      </a>
    </div>
  );
}
