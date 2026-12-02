"use client";

import BuyTicketButton from "@/components/elements/BuyTicketButton";
import { edition2027 } from "@/config/editions/2027";
import { useEditionActionAvailability } from "@/hooks/useEditionActionAvailability";
import { Ticket } from "lucide-react";

export default function TicketDock2027() {
  const { showTickets } = useEditionActionAvailability(edition2027);

  if (!showTickets) return null;

  return (
    <div className="pricing-plan-2027__dock">
      <BuyTicketButton
        className="button-2027"
        href={edition2027.tickets.url}
        location="pricing_plan_mobile_dock"
        text="Buy a ticket"
        year={edition2027.edition}
      >
        <Ticket aria-hidden="true" />
      </BuyTicketButton>
    </div>
  );
}
