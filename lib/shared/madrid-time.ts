const madridInputFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const madridSecondFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function readPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((part) => part.type === type)?.value ?? "00";
}

export function isoToMadridLocalInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const parts = madridInputFormatter.formatToParts(date);
  return `${readPart(parts, "year")}-${readPart(parts, "month")}-${readPart(parts, "day")}T${readPart(parts, "hour")}:${readPart(parts, "minute")}`;
}

function formatMadridWallAsUtc(epochMs: number): number {
  const parts = madridSecondFormatter.formatToParts(new Date(epochMs));
  return Date.UTC(
    Number(readPart(parts, "year")),
    Number(readPart(parts, "month")) - 1,
    Number(readPart(parts, "day")),
    Number(readPart(parts, "hour")),
    Number(readPart(parts, "minute")),
    Number(readPart(parts, "second"))
  );
}

export function madridLocalInputToUtcIso(localValue: string): string | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localValue.trim());
  if (!match) {
    return undefined;
  }

  const desiredUtcWall = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]), 0);
  const firstGuess = desiredUtcWall - (formatMadridWallAsUtc(desiredUtcWall) - desiredUtcWall);
  const refined = firstGuess - (formatMadridWallAsUtc(firstGuess) - desiredUtcWall);

  return new Date(refined).toISOString();
}
