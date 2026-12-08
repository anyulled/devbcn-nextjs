"use client";

import type { TicketCategory } from "@/config/editions/types";
import { useEffect, useState } from "react";
import { getPhaseBoundaries, getTicketPhaseStatuses } from "./ticketPhases";

const MAX_TIMEOUT = 2_147_483_647;

// The clock only starts after hydration so the server and client render the same markup.
export function useTicketPhaseStatuses(categories: readonly TicketCategory[]) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const boundaries = getPhaseBoundaries(categories);
    const timer: { current?: ReturnType<typeof setTimeout> } = {};
    const update = () => {
      const current = Date.now();
      setNow(current);
      const next = boundaries.filter((boundary) => boundary > current).sort((a, b) => a - b)[0];
      if (next !== undefined) timer.current = setTimeout(update, Math.min(next - current, MAX_TIMEOUT));
    };
    update();
    return () => clearTimeout(timer.current);
  }, [categories]);

  return getTicketPhaseStatuses(categories, now);
}
