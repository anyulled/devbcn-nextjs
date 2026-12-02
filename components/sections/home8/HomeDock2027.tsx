"use client";

import BuyTicketButton from "@/components/elements/BuyTicketButton";
import { edition2027 } from "@/config/editions/2027";
import { useEditionActionAvailability } from "@/hooks/useEditionActionAvailability";
import { Mic, Ticket } from "lucide-react";
import Link from "next/link";

export default function HomeDock2027() {
  const { showTickets, showCfp } = useEditionActionAvailability(edition2027);

  return (
    <div className="home-2027__dock">
      {showTickets ? (
        <BuyTicketButton className="button-2027" href={edition2027.tickets.url} year={edition2027.edition} location="home_mobile_dock" text="Buy a ticket">
          <Ticket aria-hidden="true" />
        </BuyTicketButton>
      ) : showCfp ? (
        <a href={edition2027.cfp.link} target="_blank" rel="noopener noreferrer" className="button-2027">
          <Mic aria-hidden="true" />
          Submit a talk
        </a>
      ) : (
        <Link href={`/${edition2027.edition}/pricing-plan`} className="button-2027">
          <Ticket aria-hidden="true" />
          View ticket phases
        </Link>
      )}
    </div>
  );
}
