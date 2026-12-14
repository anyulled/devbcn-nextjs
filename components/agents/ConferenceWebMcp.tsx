"use client";

import { useWebMCP } from "use-webmcp-tool";

interface ConferenceQuery {
  section: string;
  year?: string;
}

export default function ConferenceWebMcp() {
  useWebMCP<ConferenceQuery>({
    name: "conference_information",
    description: "Look up public DevBcn event details, tickets, speakers, talks or sponsors by edition.",
    inputSchema: {
      type: "object",
      properties: {
        section: { type: "string", enum: ["event", "tickets", "speakers", "talks", "sponsors"] },
        year: { type: "string", enum: ["2023", "2024", "2025", "2026", "2027"] },
      },
      required: ["section"],
    },
    annotations: { readOnlyHint: true },
    async execute({ section, year }, { signal }) {
      const params = new URLSearchParams({ section });
      if (year) params.set("year", year);
      const response = await fetch(`/api/conference?${params}`, { signal });
      if (!response.ok) throw new Error(`Conference lookup failed (${response.status})`);
      return response.json() as Promise<unknown>;
    },
  });
  return null;
}
