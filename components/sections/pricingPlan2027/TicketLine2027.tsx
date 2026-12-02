"use client";

import { edition2027 } from "@/config/editions/2027";
import type { CSSProperties } from "react";
import { formatPhaseDay, type TicketPhaseStatus } from "./ticketPhases";
import { useTicketPhaseStatuses } from "./useTicketPhaseStatuses";

const { categories } = edition2027.tickets;

const statusLabels = new Map<TicketPhaseStatus, string>([
  ["current", "On sale now"],
  ["next", "Next stop"],
  ["past", "Ended"],
]);

export default function TicketLine2027() {
  const statuses = useTicketPhaseStatuses(categories);

  return (
    <ol className="pricing-plan-2027__line">
      {categories.map(({ name, price, startDate, endDate }, index) => {
        const status = statuses.at(index) ?? "upcoming";
        const label = statusLabels.get(status);

        return (
          <li
            key={name}
            className="pricing-plan-2027__stop"
            data-status={status}
            aria-current={status === "current" ? "step" : undefined}
            style={{ "--track-color": `var(--track-${(index % 5) + 1})` } as CSSProperties}
          >
            <span className="pricing-plan-2027__station" aria-hidden="true" />
            <span className="pricing-plan-2027__stop-index" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <h3>{name}</h3>
            <p className="pricing-plan-2027__price">{price}</p>
            <p className="pricing-plan-2027__dates">
              <time dateTime={startDate.toISOString()}>{formatPhaseDay(startDate)}</time>
              {" – "}
              <time dateTime={endDate.toISOString()}>{formatPhaseDay(endDate)}</time>
            </p>
            {label && <p className="pricing-plan-2027__status">{label}</p>}
          </li>
        );
      })}
    </ol>
  );
}
