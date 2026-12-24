"use client";

import type { EditionConfig } from "@/config/editions/types";
import { useEditionActionAvailability } from "@/hooks/useEditionActionAvailability";
import { trackCfpClick, trackSponsorshipClick, trackTicketClick } from "@/lib/shared/analytics";
import { ArrowDown, Handshake, type LucideIcon, Mic, Ticket } from "lucide-react";
import Link from "next/link";

interface HeroActionsProps {
  config: EditionConfig;
  year: string;
  exploreHref?: string;
  variant?: "legacy" | "2027";
}

type ActionTone = "primary" | "secondary" | "tertiary";

interface HeroActionItem {
  href: string;
  icon?: LucideIcon;
  label: string;
  onClick?: () => void;
  prefetch?: boolean;
  tone: ActionTone;
}

function getActionClassName(variant: "legacy" | "2027", tone: ActionTone): string {
  if (variant === "2027") {
    return tone === "primary" ? "button-2027 button-2027--primary" : "button-2027";
  }
  return `hero-cta hero-cta--${tone}`;
}

function buildActionItems(
  config: EditionConfig,
  year: string,
  variant: "legacy" | "2027",
  availability: { isInitialized: boolean; showTickets: boolean; showCfp: boolean },
  exploreHref?: string
): HeroActionItem[] {
  const { showTickets, showCfp } = availability;
  const items: HeroActionItem[] = [];

  if (showTickets) {
    items.push({
      href: config.tickets.url,
      icon: Ticket,
      label: "Reserve Your Seat",
      onClick: () => trackTicketClick("hero", year),
      tone: "primary",
    });
  }

  if (showCfp) {
    items.push({
      href: config.cfp.link,
      icon: Mic,
      label: "Become a Speaker",
      onClick: () => trackCfpClick("hero", year),
      tone: exploreHref && !showTickets ? "primary" : "secondary",
    });
  }

  if (exploreHref && !showTickets && !showCfp) {
    items.push({
      href: exploreHref,
      icon: variant === "2027" ? ArrowDown : undefined,
      label: "Explore the conference",
      tone: "primary",
    });
  }

  items.push({
    href: `/${year}/sponsorship`,
    icon: Handshake,
    label: "Become a Sponsor",
    onClick: () => trackSponsorshipClick("hero", year),
    prefetch: false,
    tone: "tertiary",
  });

  return items;
}

export default function HeroActions({ config, year, exploreHref, variant = "legacy" }: Readonly<HeroActionsProps>) {
  const availability = useEditionActionAvailability(config);
  const actions = buildActionItems(config, year, variant, availability, exploreHref);
  const containerClass = variant === "2027" ? "hero8-header__primary-actions" : "btn-area1 hero8-header__primary-actions";

  return (
    <div className={containerClass}>
      {actions.map(({ href, icon, label, onClick, prefetch, tone }) => {
        const Icon = icon;
        const link = (
          <Link key={label} href={href} prefetch={prefetch} className={getActionClassName(variant, tone)} onClick={onClick}>
            {Icon && <Icon className={variant === "legacy" ? "hero-cta__icon" : undefined} aria-hidden="true" />}
            <span className={variant === "legacy" ? "hero-cta__text" : undefined}>{label}</span>
          </Link>
        );

        return variant === "2027" ? link : <div key={label}>{link}</div>;
      })}
    </div>
  );
}
