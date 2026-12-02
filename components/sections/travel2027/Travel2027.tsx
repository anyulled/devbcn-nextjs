import ScrollHeading2027 from "@/components/sections/home8/ScrollHeading2027";
import ParallaxPhoto from "@/components/ui/ParallaxPhoto";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import {
  TRAVEL_AUDITORIUM_PHOTO,
  TRAVEL_GOOGLE_MAPS_URL,
  TRAVEL_VENUE_ADDRESS,
  TRAVEL_VENUE_PHOTO,
  TRAVEL_VENUE_SHORT_ADDRESS,
  TRAVEL_VENUE_WEBSITE,
  travelNeighbourhoods,
} from "@/config/travel/travel2027";
import { ArrowRight, ArrowUpRight, MapPin, Ticket } from "lucide-react";
import Link from "next/link";
import MapFacade2027 from "./MapFacade2027";
import TransportLines2027 from "./TransportLines2027";

const editionPath = `/${edition2027.edition}`;
const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);

function Eyebrow({ index, children }: Readonly<{ index: string; children: string }>) {
  return (
    <p className="home-2027__eyebrow">
      <span aria-hidden="true">{index}</span>
      {children}
    </p>
  );
}

export default function Travel2027() {
  const { venue } = edition2027;

  return (
    <main className="home-2027 travel-2027">
      <div className="home-2027__progress" aria-hidden="true" />

      <section aria-labelledby="travel-title" className="travel-2027__hero">
        <div className="home-2027__inner travel-2027__hero-inner">
          <div>
            <p className="travel-2027__kicker">Travel · {edition2027.theme}</p>
            <h1 id="travel-title">
              Find your way to the <em>waterfront</em>.
            </h1>
            <p className="travel-2027__lead">
              DevBcn 2027 takes place at {venue.name} on {eventDates}. Reach the seafront by metro, bus, or car via the Ronda Litoral.
            </p>
            <div className="travel-2027__actions">
              <a href={TRAVEL_GOOGLE_MAPS_URL} target="_blank" rel="noopener noreferrer" className="button-2027 button-2027--primary">
                <MapPin aria-hidden="true" />
                Open in Google Maps
              </a>
              <a href="#getting-there-title" className="home-2027__text-link">
                See transport lines <ArrowRight aria-hidden="true" />
              </a>
            </div>
          </div>

          <aside aria-label="Venue address" className="travel-2027__placard">
            <p className="travel-2027__placard-code">WTC · BCN</p>
            <p className="travel-2027__placard-name">{venue.name}</p>
            <address>{TRAVEL_VENUE_ADDRESS}</address>
          </aside>

          <dl className="travel-2027__facts">
            <div>
              <dt>Dates</dt>
              <dd>{eventDates}</dd>
            </div>
            <div>
              <dt>Venue</dt>
              <dd>{venue.name}</dd>
            </div>
            <div>
              <dt>Address</dt>
              <dd>{TRAVEL_VENUE_SHORT_ADDRESS}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section aria-labelledby="venue-title" className="home-2027__section home-2027__venue-section">
        <div className="home-2027__venue">
          <div className="home-2027__photo home-2027__venue-photo">
            <ParallaxPhoto photo={TRAVEL_VENUE_PHOTO.photo} alt={TRAVEL_VENUE_PHOTO.alt} sizes="(max-width: 767px) 100vw, (max-width: 1280px) 62vw, 900px" />
          </div>
          <div className="home-2027__venue-card">
            <Eyebrow index="01">The venue</Eyebrow>
            <ScrollHeading2027 id="venue-title">{venue.name}</ScrollHeading2027>
            <p>Located on the seafront, World Trade Center Barcelona is a cutting-edge business park featuring panoramic views of the Mediterranean.</p>
            <address className="travel-2027__address">{TRAVEL_VENUE_ADDRESS}</address>
            <a href={TRAVEL_VENUE_WEBSITE} target="_blank" rel="noopener noreferrer" className="home-2027__text-link">
              Visit WTC Barcelona <ArrowUpRight aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <section aria-labelledby="getting-there-title" className="home-2027__section travel-2027__transport">
        <div className="home-2027__inner">
          <div className="home-2027__intro">
            <div>
              <Eyebrow index="02">Getting there</Eyebrow>
              <ScrollHeading2027 id="getting-there-title">Four ways to the waterfront</ScrollHeading2027>
            </div>
            <p>Metro stations and waterfront bus stops sit a short walk from the venue entrance, with on-site parking if you arrive by car.</p>
          </div>
          <TransportLines2027 />
        </div>
      </section>

      <section aria-labelledby="stay-title" className="home-2027__section travel-2027__stay">
        <div className="home-2027__inner travel-2027__stay-grid">
          <div className="travel-2027__stay-media">
            <Eyebrow index="03">Space &amp; stay</Eyebrow>
            <ScrollHeading2027 id="stay-title">Inside the venue and nearby</ScrollHeading2027>
            <div className="home-2027__photo travel-2027__auditorium">
              <ParallaxPhoto photo={TRAVEL_AUDITORIUM_PHOTO.photo} alt={TRAVEL_AUDITORIUM_PHOTO.alt} sizes="(max-width: 767px) 100vw, 58vw" />
            </div>
          </div>
          <div className="travel-2027__neighbourhoods">
            <h3>Coming from abroad?</h3>
            <p>
              We recommend looking for accommodation in the Poble Sec or Paral·lel neighbourhoods, which offer a great mix of local culture and are within
              walking distance of the venue.
            </p>
            <ul className="travel-2027__areas">
              {travelNeighbourhoods.map(({ name, note, description }) => (
                <li key={name}>
                  <div className="travel-2027__area-head">
                    <h4>{name}</h4>
                    <span>{note}</span>
                  </div>
                  <p>{description}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="map-title" className="home-2027__section travel-2027__map-section">
        <div className="home-2027__inner">
          <div className="home-2027__intro">
            <div>
              <Eyebrow index="04">Location map</Eyebrow>
              <ScrollHeading2027 id="map-title">Find World Trade Center Barcelona</ScrollHeading2027>
            </div>
            <div>
              <p>Load the interactive map below when you need it, or open the venue directly in Google Maps.</p>
              <a href={TRAVEL_GOOGLE_MAPS_URL} target="_blank" rel="noopener noreferrer" className="home-2027__text-link">
                Open in Google Maps <ArrowUpRight aria-hidden="true" />
              </a>
            </div>
          </div>
          <MapFacade2027 mapUrl={venue.mapUrl} venueName={venue.name} address={TRAVEL_VENUE_ADDRESS} />
        </div>
      </section>

      <section aria-labelledby="closing-title" className="travel-2027__closing">
        <div className="home-2027__inner">
          <h2 id="closing-title">See you on the waterfront, {eventDates}.</h2>
          <p>Check current ticket phases or grab our guide to get approval from your manager.</p>
          <div className="travel-2027__actions">
            <Link href={`${editionPath}/pricing-plan`} className="button-2027 button-2027--primary">
              <Ticket aria-hidden="true" />
              See ticket prices
            </Link>
            <Link href={`${editionPath}/convince-your-boss`} className="button-2027">
              Convince your boss
            </Link>
          </div>
          <Link href={editionPath} className="home-2027__text-link">
            Back to DevBcn 2027 <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      </section>

      <div className="travel-2027__dock">
        <a href={TRAVEL_GOOGLE_MAPS_URL} target="_blank" rel="noopener noreferrer" className="button-2027">
          <MapPin aria-hidden="true" />
          Open in Google Maps
        </a>
      </div>
    </main>
  );
}
