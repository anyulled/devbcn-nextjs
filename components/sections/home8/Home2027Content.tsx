import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import { AGENTIC_THESIS, agenticConcepts, homeExperiences, homeFaqItems } from "@/config/home/home2027";
import { cfpData2027 } from "@/config/cfp/cfpData2027";
import { PARALLAX_PHOTOS } from "@/config/parallax-photos";
import ParallaxPhoto from "@/components/ui/ParallaxPhoto";
import { ArrowDownRight, ArrowRight, Handshake, Ticket } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import HomeDock2027 from "./HomeDock2027";
import PastEditionFigures2027 from "./PastEditionFigures2027";
import PastSponsors2027 from "./PastSponsors2027";
import ScrollHeading2027 from "./ScrollHeading2027";
import Section2027Tickets from "./section2027-tickets";
import { SponsorGroup } from "./SponsorGroup";
import TrackRoute2027 from "./TrackRoute2027";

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

export default function Home2027Content() {
  const { venue, sponsorsData } = edition2027;
  const sponsorTiers = [
    { title: "Top", items: sponsorsData.top },
    { title: "Premium", items: sponsorsData.premium },
    { title: "Regular", items: sponsorsData.regular },
    { title: "Basic", items: sponsorsData.basic },
    { title: "Communities", items: sponsorsData.communities },
    { title: "Media Partners", items: sponsorsData.media_partners },
    { title: "Supporters", items: sponsorsData.supporters },
  ];
  const hasEditionSponsors = sponsorTiers.some(({ items }) => Boolean(items?.length));

  return (
    <>
      <div className="home-2027__progress" aria-hidden="true" />

      <section id="experience" aria-labelledby="experience-title" className="home-2027__section">
        <div className="home-2027__inner">
          <div className="home-2027__intro">
            <div>
              <Eyebrow index="01">Beyond the talks</Eyebrow>
              <ScrollHeading2027 id="experience-title">Meet the people behind the talks</ScrollHeading2027>
            </div>
            <p>
              Spend two days with developers across five tracks. Compare what works in practice, take your questions to a speaker, or get feedback on a talk of
              your own.
            </p>
          </div>
          <div className="home-2027__experiences">
            {homeExperiences.map(({ title, description, path, photo, alt }) => (
              <article key={path} className={`home-2027__experience home-2027__experience--${path}`}>
                <div className={path === "mentoring" ? "home-2027__photo home-2027__photo--mentoring" : "home-2027__photo"}>
                  <ParallaxPhoto photo={photo} alt={alt} sizes="(max-width: 767px) 95vw, (max-width: 1280px) 58vw, 780px" />
                </div>
                <div className="home-2027__experience-copy">
                  <h3>
                    <Link href={`${editionPath}/${path}`}>
                      {title}
                      <ArrowDownRight aria-hidden="true" />
                    </Link>
                  </h3>
                  <p>{description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="figures-title" className="home-2027__section home-2027__figures">
        <div className="home-2027__inner">
          <Eyebrow index="02">Previous editions</Eyebrow>
          <ScrollHeading2027 id="figures-title">DevBcn by the numbers</ScrollHeading2027>
          <PastEditionFigures2027 />
        </div>
      </section>

      <section aria-labelledby="tracks-title" className="home-2027__section home-2027__tracks">
        <div className="home-2027__inner">
          <div className="home-2027__intro">
            <div>
              <Eyebrow index="03">The route</Eyebrow>
              <ScrollHeading2027 id="tracks-title">Conference tracks</ScrollHeading2027>
            </div>
            <div className="home-2027__tracks-intro">
              <p>
                {edition2027.theme} — {AGENTIC_THESIS}, across {cfpData2027.length} tracks converging on the World Trade Center.
              </p>
              <Link href={`${editionPath}/cfp`} className="home-2027__text-link">
                Meet the track committee &amp; CFP dates <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </div>
          <TrackRoute2027 />
          <div className="home-2027__agentic">
            <div className="home-2027__agentic-intro">
              <h3 id="agentic-topics-title">Topics &amp; concepts</h3>
              <p>{AGENTIC_THESIS}</p>
            </div>
            <div>
              <ol className="home-2027__concepts" aria-labelledby="agentic-topics-title">
                {agenticConcepts.map(({ id, title, detail }, index) => (
                  <li key={id} style={{ "--track-color": `var(--track-${(index % 5) + 1})` } as CSSProperties}>
                    <span className="home-2027__concept-index" aria-hidden="true">
                      0{index + 1}
                    </span>
                    <div className="home-2027__concept-body">
                      <span className="home-2027__concept-title">{title}</span>
                      {detail && <span className="home-2027__concept-detail">{detail}</span>}
                    </div>
                  </li>
                ))}
              </ol>
              <p className="home-2027__concepts-more">And many more …</p>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="venue-title" className="home-2027__section home-2027__venue-section">
        <div className="home-2027__venue">
          <div className="home-2027__photo home-2027__venue-photo">
            <ParallaxPhoto
              photo={PARALLAX_PHOTOS.venue}
              alt="Aerial view of World Trade Center Barcelona on the waterfront"
              sizes="(max-width: 767px) 100vw, (max-width: 1280px) 62vw, 900px"
            />
          </div>
          <div className="home-2027__venue-card">
            <Eyebrow index="04">The venue</Eyebrow>
            <ScrollHeading2027 id="venue-title">{venue.name}</ScrollHeading2027>
            <p>Join us at the World Trade Center on Barcelona’s waterfront. The travel guide covers public transport, parking, and directions.</p>
            <Link href={`${editionPath}/travel`} className="home-2027__text-link">
              Plan your visit <ArrowRight aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      <Section2027Tickets />

      <section id="sponsors" aria-labelledby="sponsors-title" className="home-2027__section home-2027__sponsors">
        <div className="home-2027__inner">
          <div className="home-2027__intro">
            <div>
              <Eyebrow index="06">Partners</Eyebrow>
              <ScrollHeading2027 id="sponsors-title">Sponsors</ScrollHeading2027>
            </div>
            <div>
              <p>Meet the developers who build and run the software their teams rely on.</p>
              <Link href={`${editionPath}/sponsorship`} className="home-2027__text-link">
                Explore sponsorship <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </div>
          {hasEditionSponsors ? (
            sponsorTiers.map(({ title, items }) => <SponsorGroup key={title} title={title} items={items} sizeClass="col-lg-3 col-md-4 col-6" />)
          ) : (
            <div className="home-2027__past-sponsors">
              <h3>Past sponsors</h3>
              <PastSponsors2027 />
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="faq-title" className="home-2027__section">
        <div className="home-2027__inner home-2027__faq">
          <div className="home-2027__faq-heading">
            <Eyebrow index="07">Practical</Eyebrow>
            <ScrollHeading2027 id="faq-title">Before you go</ScrollHeading2027>
          </div>
          <div>
            {homeFaqItems.map(({ id, question, prefix, linkLabel, href, suffix, isExternal }) => (
              <details key={id}>
                <summary>{question}</summary>
                <p>
                  {prefix}
                  {isExternal ? <a href={href}>{linkLabel}</a> : <Link href={href}>{linkLabel}</Link>}
                  {suffix}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="closing-title" className="home-2027__closing">
        <div className="home-2027__inner">
          <h2 id="closing-title">See you at the WTC on {eventDates}.</h2>
          <p>Two days of engineering talks, small-group sessions, and conversations on Barcelona’s waterfront.</p>
          <div className="home-2027__closing-actions">
            <Link href={`${editionPath}/pricing-plan`} className="button-2027 button-2027--primary">
              <Ticket aria-hidden="true" />
              See ticket phases
            </Link>
            <Link href={`${editionPath}/sponsorship`} className="button-2027">
              <Handshake aria-hidden="true" />
              Sponsor DevBcn 2027
            </Link>
          </div>
          <Link href={`${editionPath}/convince-your-boss`} className="home-2027__text-link">
            Make the case to your manager <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      </section>

      <HomeDock2027 />
    </>
  );
}
