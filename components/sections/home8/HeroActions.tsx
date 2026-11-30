"use client";

import type { EditionConfig } from "@/config/editions/types";
import { trackTicketClick } from "@/lib/shared/analytics";
import { Handshake, Mic, Ticket } from "lucide-react";
import Link from "next/link";
import { useEditionActionAvailability } from "@/hooks/useEditionActionAvailability";

interface HeroActionsProps {
  config: EditionConfig;
  year: string;
  exploreHref?: string;
}

export default function HeroActions({ config, year, exploreHref }: Readonly<HeroActionsProps>) {
  const { isInitialized, showTickets, showCfp } = useEditionActionAvailability(config);

  return (
    <div className="btn-area1 hero8-header__primary-actions">
      {showTickets && (
        <div>
          <Link href={config.tickets.url} className="hero-cta hero-cta--primary" onClick={() => trackTicketClick("hero", year)}>
            <Ticket className="hero-cta__icon" aria-hidden="true" />
            <span className="hero-cta__text">Reserve Your Seat</span>
          </Link>
        </div>
      )}
      {showCfp && (
        <div>
          <Link href={config.cfp.link} className={exploreHref && !showTickets ? "hero-cta hero-cta--primary" : "hero-cta hero-cta--secondary"}>
            <Mic className="hero-cta__icon" aria-hidden="true" />
            <span className="hero-cta__text">Become a Speaker</span>
          </Link>
        </div>
      )}
      {exploreHref && isInitialized && !showTickets && !showCfp && (
        <div>
          <Link href={exploreHref} className="hero-cta hero-cta--primary">
            <span className="hero-cta__text">Explore the conference</span>
          </Link>
        </div>
      )}
      <div>
        <Link href={`/${year}/sponsorship`} prefetch={false} className="hero-cta hero-cta--tertiary">
          <Handshake className="hero-cta__icon" aria-hidden="true" />
          <span className="hero-cta__text">Become a Sponsor</span>
        </Link>
      </div>
    </div>
  );
}
