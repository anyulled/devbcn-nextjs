import EixampleGrid2027 from "./EixampleGrid2027";
import HeroActions from "./HeroActions";
import HeroVideo2027 from "./HeroVideo2027";
import Image from "next/image";
import { CalendarDays, MapPin } from "lucide-react";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";

export default function Section2027() {
  const eventDate = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);

  return (
    <section className="hero8-slider-area hero8-slider-area--2027" aria-labelledby="hero-2027-title">
      <EixampleGrid2027 />

      <div className="home-2027__inner hero8-video__content">
        <div className="hero8-header">
          {edition2027.theme && (
            <p className="hero8-header__theme">
              <span className="hero8-header__theme-mark" aria-hidden="true" />
              {edition2027.theme}
            </p>
          )}
          <h1 id="hero-2027-title" className="hero8-header__title">
            DevBcn <span>2027</span>
          </h1>
          <div className="hero8-header__agentic-art" aria-label="The Agentic Edition">
            <Image
              src="/assets/img/all-images/agentic-edition-2027.png"
              alt="The Agentic Edition"
              width={1706}
              height={335}
              sizes="min(90vw, clamp(17rem, 31vw, 24rem))"
              priority
            />
            <Image
              src="/assets/img/all-images/agentic-robot-2027.png"
              alt="A friendly coding robot surrounded by a blue and purple orbit"
              width={495}
              height={410}
              sizes="(min-width: 992px) min(12vw, 9rem), min(22vw, 9rem)"
              priority
            />
          </div>
          <p className="hero8-header__subtitle">The Barcelona Developers Conference</p>

          <div className="hero8-header__event-info" aria-label="Event details">
            <p className="hero8-header__event-line">
              <CalendarDays className="hero8-header__event-icon" aria-hidden="true" />
              <span>{eventDate}</span>
            </p>
            <p className="hero8-header__event-line">
              <MapPin className="hero8-header__event-icon" aria-hidden="true" />
              <span>{edition2027.venue.name}</span>
            </p>
          </div>

          <HeroActions config={edition2027} year="2027" exploreHref="#tickets" variant="2027" />
        </div>
      </div>

      <HeroVideo2027 />
    </section>
  );
}
