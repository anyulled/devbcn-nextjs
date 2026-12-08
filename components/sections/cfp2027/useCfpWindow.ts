"use client";

import { useEffect, useState } from "react";
import { getCfpCountdown, getCfpWindowState } from "./cfpWindow";

const TICK_INTERVAL_MS = 60_000;

// Start the clock after hydration so the server and client render the same markup.
export function useCfpWindow(startDay: Date, endDay: Date) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const boundaries = [startDay.getTime(), endDay.getTime() + 1];
    const timer: { current?: ReturnType<typeof setTimeout> } = {};
    const update = () => {
      const current = Date.now();
      setNow(current);
      const nextBoundary = boundaries.find((boundary) => boundary > current);
      const delay = nextBoundary === undefined ? TICK_INTERVAL_MS : Math.min(TICK_INTERVAL_MS, nextBoundary - current);
      timer.current = setTimeout(update, delay);
    };
    update();
    return () => clearTimeout(timer.current);
  }, [startDay, endDay]);

  const state = getCfpWindowState(startDay, endDay, now);
  const targetDate = state === "before" ? startDay : state === "open" ? endDay : null;
  const countdown = now !== null && targetDate !== null ? getCfpCountdown(targetDate, now) : null;

  return { state, now, targetDate, countdown };
}
