"use client";

import BuyTicketButton from "@/components/elements/BuyTicketButton";
import { getTicketSaleWindow } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import { useEditionActionAvailability } from "@/hooks/useEditionActionAvailability";
import { Ticket } from "lucide-react";
import { formatPhaseDate } from "./ticketPhases";

const { startDate } = getTicketSaleWindow(edition2027);

export default function TicketStatus2027({ location }: Readonly<{ location: string }>) {
  const { isInitialized, isBeforeTicketSale, showTickets } = useEditionActionAvailability(edition2027);

  return (
    <div className="pricing-plan-2027__status-block">
      {isBeforeTicketSale && (
        <p className="pricing-plan-2027__note">
          Tickets go on sale <time dateTime={startDate.toISOString()}>{formatPhaseDate(startDate)}</time>.
        </p>
      )}
      {isInitialized && !isBeforeTicketSale && !showTickets && <p className="pricing-plan-2027__note">Online ticket sales have closed.</p>}
      {showTickets && (
        <BuyTicketButton
          className="button-2027 button-2027--primary"
          href={edition2027.tickets.url}
          location={location}
          text="Buy a ticket"
          year={edition2027.edition}
        >
          <Ticket aria-hidden="true" />
        </BuyTicketButton>
      )}
    </div>
  );
}
