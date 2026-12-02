import PastEditionFigures2027 from "@/components/sections/home8/PastEditionFigures2027";
import ScrollHeading2027 from "@/components/sections/home8/ScrollHeading2027";
import TrackRoute2027 from "@/components/sections/home8/TrackRoute2027";
import LazyBrandSlider from "@/components/slider/LazyBrandSlider";
import ParallaxPhoto from "@/components/ui/ParallaxPhoto";
import { ABOUT_HERO_PHOTO, aboutGalleryPhotos, aboutPillars } from "@/config/about/aboutDevbcn2027";
import { cfpData2027 } from "@/config/cfp/cfpData2027";
import { formatEventDateRange, getAvailableEditions } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import { ArrowRight, Ticket } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

const editionPath = `/${edition2027.edition}`;
const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);
const editions = [...getAvailableEditions()].sort((a, b) => Number(b) - Number(a));

function Eyebrow({ index, children }: Readonly<{ index: string; children: string }>) {
  return (
    <p className="home-2027__eyebrow">
      <span aria-hidden="true">{index}</span>
      {children}
    </p>
  );
}

export default function AboutDevbcn2027() {
  return (
    <main className="home-2027 about-2027">
      <div className="home-2027__progress" aria-hidden="true" />

      <section aria-labelledby="about-title" className="about-2027__hero">
        <div className="home-2027__inner about-2027__hero-inner">
          <div>
            <p className="about-2027__kicker">About DevBcn · {edition2027.theme}</p>
            <h1 id="about-title">
              Barcelona’s developer <em>conference</em>.
            </h1>
            <p className="about-2027__lead">
              DevBcn brings engineers, architects, and tech leads together for two days and {cfpData2027.length} tracks at {edition2027.venue.name}, returning{" "}
              {eventDates}.
            </p>
            <div className="about-2027__actions">
              <Link href={`${editionPath}/pricing-plan`} className="button-2027 button-2027--primary">
                <Ticket aria-hidden="true" />
                See ticket prices
              </Link>
              <Link href={editionPath} className="home-2027__text-link">
                Explore DevBcn 2027 <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="home-2027__photo about-2027__hero-photo">
            <ParallaxPhoto photo={ABOUT_HERO_PHOTO.photo} alt={ABOUT_HERO_PHOTO.alt} sizes="(max-width: 767px) 100vw, 44vw" />
          </div>

          <dl className="about-2027__facts">
            <div>
              <dt>Next edition</dt>
              <dd>{eventDates}</dd>
            </div>
            <div>
              <dt>Venue</dt>
              <dd>{edition2027.venue.name}</dd>
            </div>
            <div>
              <dt>Tracks</dt>
              <dd>{cfpData2027.length}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section aria-labelledby="figures-title" className="home-2027__section home-2027__figures">
        <div className="home-2027__inner">
          <Eyebrow index="01">Previous editions</Eyebrow>
          <ScrollHeading2027 id="figures-title">DevBcn by the numbers</ScrollHeading2027>
          <PastEditionFigures2027 />
        </div>
      </section>

      <section aria-labelledby="why-title" className="home-2027__section about-2027__pillars">
        <div className="home-2027__inner about-2027__pillars-grid">
          <div>
            <Eyebrow index="02">Why DevBcn</Eyebrow>
            <ScrollHeading2027 id="why-title">Two days built for engineers</ScrollHeading2027>
            <p className="about-2027__pillars-intro">
              An annual conference designed to share production engineering experience, connect practitioners, and explore what comes next.
            </p>
            <div className="about-2027__gallery">
              {aboutGalleryPhotos.map(({ src, alt }) => (
                <div key={src} className="home-2027__photo about-2027__gallery-photo">
                  <Image src={src} alt={alt} fill sizes="(max-width: 767px) 46vw, 24vw" />
                </div>
              ))}
            </div>
          </div>

          <ol className="about-2027__pillar-list">
            {aboutPillars.map(({ title, description, href, linkLabel }) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{description}</p>
                <Link href={href} className="home-2027__text-link">
                  {linkLabel} <ArrowRight aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="tracks-title" className="home-2027__section home-2027__tracks">
        <div className="home-2027__inner">
          <div className="home-2027__tracks-intro">
            <Eyebrow index="03">The programme</Eyebrow>
            <ScrollHeading2027 id="tracks-title">Five tracks across the stack</ScrollHeading2027>
            <p>Five lines that meet at the World Trade Center on Barcelona’s waterfront.</p>
          </div>
          <TrackRoute2027 />
        </div>
      </section>

      <section aria-labelledby="editions-title" className="home-2027__section about-2027__editions">
        <div className="home-2027__inner">
          <div className="home-2027__intro">
            <div>
              <Eyebrow index="04">Editions</Eyebrow>
              <ScrollHeading2027 id="editions-title">Every edition of DevBcn</ScrollHeading2027>
            </div>
            <p>Browse talks, speakers, and schedules from past years, or jump straight to the upcoming 2027 edition.</p>
          </div>
          <ul className="about-2027__edition-list">
            {editions.map((year) => {
              const isCurrent = year === edition2027.edition;
              return (
                <li key={year}>
                  <Link href={`/${year}`} className={isCurrent ? "about-2027__edition-card about-2027__edition-card--current" : "about-2027__edition-card"}>
                    <span className="about-2027__edition-year">DevBcn {year}</span>
                    {isCurrent && <span className="about-2027__edition-badge">Current</span>}
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section aria-labelledby="sponsors-title" className="home-2027__section home-2027__sponsors">
        <div className="home-2027__inner">
          <div className="home-2027__intro">
            <div>
              <Eyebrow index="05">Partners</Eyebrow>
              <ScrollHeading2027 id="sponsors-title">Companies that have supported DevBcn</ScrollHeading2027>
            </div>
            <div>
              <p>Meet the developers who build and run the software their teams rely on.</p>
              <Link href={`${editionPath}/sponsorship`} className="home-2027__text-link">
                Explore sponsorship <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="home-2027__past-sponsors">
            <LazyBrandSlider />
          </div>
        </div>
      </section>

      <section aria-labelledby="closing-title" className="about-2027__closing">
        <div className="home-2027__inner">
          <h2 id="closing-title">Join us in Barcelona on {eventDates}.</h2>
          <p>Check current ticket phases or meet the volunteer team behind DevBcn.</p>
          <div className="about-2027__actions">
            <Link href={`${editionPath}/pricing-plan`} className="button-2027 button-2027--primary">
              <Ticket aria-hidden="true" />
              See ticket prices
            </Link>
            <Link href="/about-us" className="button-2027">
              Meet the team
            </Link>
          </div>
          <Link href={editionPath} className="home-2027__text-link">
            Explore DevBcn 2027 <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      </section>
    </main>
  );
}
