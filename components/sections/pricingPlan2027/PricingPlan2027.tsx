import LanyardBadge2027 from "@/components/sections/home8/LanyardBadge2027";
import ScrollHeading2027 from "@/components/sections/home8/ScrollHeading2027";
import TrackRoute2027 from "@/components/sections/home8/TrackRoute2027";
import { cfpData2027 } from "@/config/cfp/cfpData2027";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import TicketDock2027 from "./TicketDock2027";
import TicketLine2027 from "./TicketLine2027";
import TicketStatus2027 from "./TicketStatus2027";

const editionPath = `/${edition2027.edition}`;
const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);
const { categories } = edition2027.tickets;
const firstPhase = categories.at(0);
const lastPhase = categories.at(-1);

function Eyebrow({ index, children }: Readonly<{ index: string; children: string }>) {
  return (
    <p className="home-2027__eyebrow">
      <span aria-hidden="true">{index}</span>
      {children}
    </p>
  );
}

export default function PricingPlan2027() {
  return (
    <main className="home-2027 pricing-plan-2027">
      <div className="home-2027__progress" aria-hidden="true" />

      <section aria-labelledby="pricing-title" className="pricing-plan-2027__hero">
        <div className="home-2027__inner pricing-plan-2027__hero-inner">
          <div>
            <p className="pricing-plan-2027__kicker">Tickets · {edition2027.theme}</p>
            <h1 id="pricing-title">
              Board early, <em>pay less</em>.
            </h1>
            {firstPhase && lastPhase && (
              <p className="pricing-plan-2027__lead">
                DevBcn 2027 tickets are sold in {categories.length} phases. The price rises at every stop, from {firstPhase.price} in the {firstPhase.name}{" "}
                phase to {lastPhase.price} at {lastPhase.name}.
              </p>
            )}
            <div className="pricing-plan-2027__actions">
              <TicketStatus2027 location="pricing_plan_hero" />
              <a href="#ticket-line-title" className="home-2027__text-link">
                See every phase <ArrowRight aria-hidden="true" />
              </a>
            </div>
            <dl className="pricing-plan-2027__facts">
              <div>
                <dt>Dates</dt>
                <dd>{eventDates}</dd>
              </div>
              <div>
                <dt>Venue</dt>
                <dd>{edition2027.venue.name}</dd>
              </div>
              <div>
                <dt>Phases</dt>
                <dd>{categories.length}</dd>
              </div>
            </dl>
          </div>
          <div className="pricing-plan-2027__badge">
            <LanyardBadge2027 />
          </div>
        </div>
      </section>

      <section aria-labelledby="ticket-line-title" className="home-2027__section pricing-plan-2027__phases">
        <div className="home-2027__inner">
          <div className="home-2027__intro">
            <div>
              <Eyebrow index="01">The ticket line</Eyebrow>
              <ScrollHeading2027 id="ticket-line-title">Every stop on the way to the WTC</ScrollHeading2027>
            </div>
            <p>Each phase has a single ticket price. When a phase ends, the next stop opens at a higher price.</p>
          </div>
          <TicketLine2027 />
        </div>
      </section>

      <section aria-labelledby="programme-title" className="home-2027__section home-2027__tracks">
        <div className="home-2027__inner">
          <div className="home-2027__intro">
            <div className="home-2027__tracks-intro">
              <Eyebrow index="02">The programme</Eyebrow>
              <ScrollHeading2027 id="programme-title">Two days, five tracks</ScrollHeading2027>
            </div>
            <p>
              DevBcn 2027 runs on {eventDates} at {edition2027.venue.name}, with {cfpData2027.length} tracks across the stack.
            </p>
          </div>
          <TrackRoute2027 />
        </div>
      </section>

      <section aria-labelledby="closing-title" className="pricing-plan-2027__closing">
        <div className="home-2027__inner">
          <h2 id="closing-title">See you at the WTC on {eventDates}.</h2>
          <p>Need approval from your manager first? Our guide helps you make the case.</p>
          <div className="pricing-plan-2027__actions">
            <TicketStatus2027 location="pricing_plan_closing" />
            <Link href={`${editionPath}/convince-your-boss`} className="button-2027">
              Convince your boss
            </Link>
          </div>
          <Link href={editionPath} className="home-2027__text-link">
            Back to DevBcn 2027 <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      </section>

      <TicketDock2027 />
    </main>
  );
}
