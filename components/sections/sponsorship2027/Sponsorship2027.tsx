import PastEditionFigures2027 from "@/components/sections/home8/PastEditionFigures2027";
import ScrollHeading2027 from "@/components/sections/home8/ScrollHeading2027";
import TrackRoute2027 from "@/components/sections/home8/TrackRoute2027";
import LazyBrandSlider from "@/components/slider/LazyBrandSlider";
import ParallaxPhoto from "@/components/ui/ParallaxPhoto";
import { cfpData2027 } from "@/config/cfp/cfpData2027";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import {
  pastEditionPlaylists,
  SPONSORSHIP_EMAIL,
  SPONSORSHIP_SUMMARY_VIDEO,
  sponsorshipPhotos,
  sponsorshipQuestions,
  sponsorshipReasons,
} from "@/config/sponsorship/sponsorship2027";
import { ArrowRight, FileText, Mail } from "lucide-react";
import Link from "next/link";
import PackageTable2027 from "./PackageTable2027";
import SponsorContactLink from "./SponsorContactLink";
import TrackConvergence2027 from "./TrackConvergence2027";
import VideoFacade2027 from "./VideoFacade2027";

const editionPath = `/${edition2027.edition}`;
const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);
const contactHref = `mailto:${SPONSORSHIP_EMAIL}?subject=${encodeURIComponent("DevBcn 2027 sponsorship")}`;
const brochureRequestHref = `mailto:${SPONSORSHIP_EMAIL}?subject=${encodeURIComponent("DevBcn 2027 sponsorship brochure")}`;

function Eyebrow({ index, children }: Readonly<{ index: string; children: string }>) {
  return (
    <p className="home-2027__eyebrow">
      <span aria-hidden="true">{index}</span>
      {children}
    </p>
  );
}

function BrochureLink({ location }: Readonly<{ location: string }>) {
  const { brochure } = edition2027;

  return (
    <SponsorContactLink
      href={brochure || brochureRequestHref}
      location={`${location}_brochure`}
      className="button-2027 button-2027--primary"
      external={Boolean(brochure)}
    >
      <FileText aria-hidden="true" />
      {brochure ? "Get the brochure" : "Request the 2027 brochure"}
    </SponsorContactLink>
  );
}

function ContactLink({ location, label = "Talk to the team" }: Readonly<{ location: string; label?: string }>) {
  return (
    <SponsorContactLink href={contactHref} location={`${location}_contact`} className="button-2027">
      <Mail aria-hidden="true" />
      {label}
    </SponsorContactLink>
  );
}

export default function Sponsorship2027() {
  return (
    <main className="home-2027 sponsorship-2027">
      <div className="home-2027__progress" aria-hidden="true" />

      <section aria-labelledby="sponsorship-title" className="sponsorship-2027__hero">
        <div className="home-2027__inner sponsorship-2027__hero-inner">
          <div className="sponsorship-2027__hero-copy">
            <p className="sponsorship-2027__kicker">Sponsorship · {edition2027.theme}</p>
            <h1 id="sponsorship-title">
              Put your team in front of <em>800+ developers</em>.
            </h1>
            <p className="sponsorship-2027__lead">
              DevBcn 2027 brings developers, architects and tech leads together for two days and {cfpData2027.length} tracks. Meet them where they learn.
            </p>
            <div className="sponsorship-2027__actions">
              <BrochureLink location="hero" />
              <ContactLink location="hero" />
            </div>
          </div>
          <TrackConvergence2027 />
          <dl className="sponsorship-2027__facts">
            <div>
              <dt>Dates</dt>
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

      <section aria-labelledby="audience-title" className="home-2027__section home-2027__figures">
        <div className="home-2027__inner">
          <Eyebrow index="01">The audience</Eyebrow>
          <ScrollHeading2027 id="audience-title">Who you’ll meet</ScrollHeading2027>
          <PastEditionFigures2027 />
        </div>
      </section>

      <section aria-labelledby="reasons-title" className="home-2027__section">
        <div className="home-2027__inner sponsorship-2027__reasons">
          <div>
            <Eyebrow index="02">Why sponsor</Eyebrow>
            <ScrollHeading2027 id="reasons-title">Why sponsor the Agentic Edition</ScrollHeading2027>
          </div>
          <ol>
            {sponsorshipReasons.map(({ title, description }) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="programme-title" className="home-2027__section home-2027__tracks">
        <div className="home-2027__inner">
          <div className="home-2027__tracks-intro">
            <Eyebrow index="03">The programme</Eyebrow>
            <ScrollHeading2027 id="programme-title">Five tracks, one audience</ScrollHeading2027>
            <p>Reach people across the whole stack, from the JVM to the browser, and the leads who decide what their teams adopt.</p>
          </div>
          <TrackRoute2027 />
        </div>
      </section>

      <section aria-labelledby="floor-title" className="home-2027__section">
        <div className="home-2027__inner">
          <div className="home-2027__intro">
            <div>
              <Eyebrow index="04">On the floor</Eyebrow>
              <ScrollHeading2027 id="floor-title">What a sponsor day looks like</ScrollHeading2027>
            </div>
            <p>Sponsors and attendees at a previous edition, plus the summary video of DevBcn 2026.</p>
          </div>
          <div className="sponsorship-2027__gallery">
            {sponsorshipPhotos.map(({ photo, alt }) => (
              <div key={photo.src} className="home-2027__photo sponsorship-2027__gallery-photo">
                <ParallaxPhoto photo={photo} alt={alt} sizes="(max-width: 767px) 50vw, 25vw" />
              </div>
            ))}
            <div className="sponsorship-2027__gallery-video">
              <VideoFacade2027 videoId={SPONSORSHIP_SUMMARY_VIDEO.id} title={SPONSORSHIP_SUMMARY_VIDEO.title} />
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="packages-title" className="home-2027__section sponsorship-2027__packages">
        <div className="home-2027__inner">
          <div className="home-2027__intro">
            <div>
              <Eyebrow index="05">Packages</Eyebrow>
              <ScrollHeading2027 id="packages-title">Compare packages</ScrollHeading2027>
            </div>
            <div>
              <p>An overview of what each level includes. The brochure has prices and the full details.</p>
              <BrochureLink location="packages" />
            </div>
          </div>
          <PackageTable2027 />
        </div>
      </section>

      <section aria-labelledby="past-sponsors-title" className="home-2027__section home-2027__sponsors">
        <div className="home-2027__inner">
          <Eyebrow index="06">In good company</Eyebrow>
          <ScrollHeading2027 id="past-sponsors-title">Companies that have sponsored DevBcn</ScrollHeading2027>
          <div className="home-2027__past-sponsors">
            <LazyBrandSlider />
          </div>
        </div>
      </section>

      <section aria-labelledby="sponsor-faq-title" className="home-2027__section">
        <div className="home-2027__inner home-2027__faq">
          <div className="home-2027__faq-heading">
            <Eyebrow index="07">Questions</Eyebrow>
            <ScrollHeading2027 id="sponsor-faq-title">Before you decide</ScrollHeading2027>
          </div>
          <div>
            {sponsorshipQuestions.map(({ question, answer }) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
            <details>
              <summary>Can we support diversity at DevBcn?</summary>
              <p>
                Yes. Read about the <Link href={`${editionPath}/diversity`}>diversity programme</Link> and how sponsors help more people attend.
              </p>
            </details>
            <details>
              <summary>Where can we watch talks from previous editions?</summary>
              <p>
                Every edition is on YouTube:{" "}
                {pastEditionPlaylists.map(({ edition, url }, index) => (
                  <span key={edition}>
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      {edition}
                    </a>
                    {index < pastEditionPlaylists.length - 1 ? ", " : "."}
                  </span>
                ))}
              </p>
            </details>
          </div>
        </div>
      </section>

      <section aria-labelledby="closing-title" className="sponsorship-2027__closing">
        <div className="home-2027__inner">
          <h2 id="closing-title">Let’s plan your presence at DevBcn 2027.</h2>
          <p>
            Write to <a href={contactHref}>{SPONSORSHIP_EMAIL}</a> and tell us what you’d like to achieve. We’ll reply with options that fit.
          </p>
          <div className="sponsorship-2027__actions">
            <BrochureLink location="closing" />
            <ContactLink location="closing" />
          </div>
          <Link href={editionPath} className="home-2027__text-link">
            Back to DevBcn 2027 <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      </section>

      <div className="sponsorship-2027__dock">
        <ContactLink location="mobile_dock" label="Contact sponsorship" />
      </div>
    </main>
  );
}
